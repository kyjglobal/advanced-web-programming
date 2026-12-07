import { randomBytes, randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { checkPassword, hashPassword } from "../auth/password.js";
import { cookieName, digestSession, sessionHash } from "../auth/session.js";

const sessionSeconds = 60 * 60 * 24 * 7;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function credentials(body) {
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  return email.length <= 254 && emailPattern.test(email) && password.length > 0 && password.length <= 128
    ? {email, password} : undefined;
}

export function createAuthRouter(store, {secureCookies = false} = {}) {
  const router = Router();
  const cookieOptions = {httpOnly: true, sameSite: "lax", secure: secureCookies, path: "/"};
  const limitAttempts = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {message: "시도가 너무 많아요. 잠시 뒤 다시 시도해 주세요."},
  });

  router.post("/register", limitAttempts, async (req, res) => {
    const input = credentials(req.body);
    const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "";
    if (!input || input.password.length < 15 || !displayName || displayName.length > 60) {
      return res.status(400).json({message: "이름과 이메일을 확인하고 비밀번호를 15~128자로 입력해 주세요."});
    }
    const {email, password} = input;
    try {
      const inserted = await store.createUser({id: randomUUID(), displayName, email, passwordHash: await hashPassword(password)});
      if (inserted === false) return res.status(409).json({message: "이미 가입된 이메일이에요."});
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY") throw error;
      return res.status(409).json({message: "이미 가입된 이메일이에요."});
    }
    res.status(201).json({registered: true});
  });

  router.post("/login", limitAttempts, async (req, res) => {
    const input = credentials(req.body);
    const invalid = {message: "이메일 또는 비밀번호를 확인해 주세요."};
    if (!input) return res.status(401).json(invalid);
    const user = await store.findUserByEmail(input.email);
    const matches = await checkPassword(input.password, user?.passwordHash);
    if (!user || !matches) return res.status(401).json(invalid);

    const token = randomBytes(32).toString("base64url");
    const expiresAt = Math.floor(Date.now() / 1000) + sessionSeconds;
    await store.createSession(digestSession(token), user.id, expiresAt, sessionHash(req));
    res.cookie(cookieName, token, {...cookieOptions, maxAge: sessionSeconds * 1000});
    res.json({user: {id: user.id, displayName: user.displayName, email: user.email}});
  });

  router.get("/me", async (req, res) => {
    const hash = sessionHash(req);
    const user = hash && await store.findSessionUser(hash);
    if (hash && !user) res.clearCookie(cookieName, cookieOptions);
    res.json({user: user ?? null});
  });

  router.post("/logout", async (req, res) => {
    const hash = sessionHash(req);
    const expected = req.get("x-planner-account");
    if (hash && expected) {
      const user = await store.findSessionUser(hash);
      if (user && user.id !== expected) {
        return res.status(409).json({code: "account_changed", message: "로그인한 계정이 바뀌었어요. 화면을 새로고침해 주세요."});
      }
    }
    if (hash) await store.deleteSession(hash);
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  });

  return router;
}

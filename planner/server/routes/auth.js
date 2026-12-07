import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { checkPassword, hashPassword } from "../auth/password.js";

const cookieName = "planner_session";
const sessionSeconds = 60 * 60 * 24 * 7;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function digest(token) {
  return createHash("sha256").update(token).digest();
}

function sessionHash(req) {
  const token = req.cookies[cookieName];
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token) ? digest(token) : undefined;
}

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

  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method === "POST") {
      const origin = req.get("origin");
      if (origin && origin !== `${req.protocol}://${req.get("host")}`) {
        return res.status(403).json({message: "이 페이지에서 요청을 다시 시도해 주세요."});
      }
      if (!req.is("application/json")) {
        return res.status(415).json({message: "지원하지 않는 요청 형식이에요."});
      }
    }
    next();
  });

  router.post("/register", limitAttempts, async (req, res) => {
    const input = credentials(req.body);
    const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "";
    if (!input || input.password.length < 15 || !displayName || displayName.length > 60) {
      return res.status(400).json({message: "이름과 이메일을 확인하고 비밀번호를 15~128자로 입력해 주세요."});
    }
    const {email, password} = input;
    try {
      await store.createUser({id: randomUUID(), displayName, email, passwordHash: await hashPassword(password)});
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
    await store.createSession(digest(token), user.id, expiresAt, sessionHash(req));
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
    if (hash) await store.deleteSession(hash);
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  });

  return router;
}

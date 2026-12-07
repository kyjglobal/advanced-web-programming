import { createHash } from "node:crypto";

export const cookieName = "planner_session";

export function digestSession(token) {
  return createHash("sha256").update(token).digest();
}

export function sessionHash(req) {
  const token = req.cookies[cookieName];
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token) ? digestSession(token) : undefined;
}

export function requireAccount(accounts) {
  return async (req, res, next) => {
    const hash = sessionHash(req);
    const user = hash && await accounts.findSessionUser(hash);
    if (!user) return res.status(401).json({message: "로그인 후 사용할 수 있어요."});
    const expected = req.get("x-planner-account");
    if ((expected || req.method !== "GET") && expected !== user.id) {
      return res.status(409).json({code: "account_changed", message: "로그인한 계정이 바뀌었어요. 화면을 새로고침해 주세요."});
    }
    req.account = user;
    next();
  };
}

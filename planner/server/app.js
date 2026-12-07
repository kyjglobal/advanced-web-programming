import cookieParser from "cookie-parser";
import express from "express";
import { createAuthRouter } from "./routes/auth.js";

export function createApp(store, options) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api/auth", express.json({limit: "8kb"}), cookieParser(), createAuthRouter(store, options));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
      return res.status(error.status).json({message: "입력 정보를 다시 확인해 주세요."});
    }
    console.error("인증 요청 처리 오류", error.code ?? error.name);
    res.status(503).json({message: "계정 서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요."});
  });
  return app;
}

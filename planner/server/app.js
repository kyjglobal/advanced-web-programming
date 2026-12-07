import { join } from "node:path";
import cookieParser from "cookie-parser";
import express from "express";
import { requireAccount } from "./auth/session.js";
import { checkJsonRequest } from "./http/json-request.js";
import { createAuthRouter } from "./routes/auth.js";
import { createPlanRouter } from "./routes/plan.js";
import { createProjectRouter } from "./routes/projects.js";

export function createApp({accounts, plans, members}, {secureCookies, publicDir} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api", checkJsonRequest, cookieParser());
  app.use("/api/auth", express.json({limit: "8kb"}), createAuthRouter(accounts, {secureCookies}));
  app.use("/api/plan", requireAccount(accounts), express.json({limit: "2mb"}), createPlanRouter(plans));
  app.use("/api/projects", requireAccount(accounts), express.json({limit: "8kb"}), createProjectRouter(plans, members));
  app.use("/api", (_req, res) => res.status(404).json({message: "요청한 API를 찾을 수 없어요."}));
  if (publicDir) {
    app.use(express.static(publicDir));
    app.get(["/", "/login", "/signup"], (_req, res, next) => {
      res.sendFile(join(publicDir, "index.html"), (error) => {
        if (error) next(error);
      });
    });
  }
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

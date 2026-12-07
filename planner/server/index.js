import { createApp } from "./app.js";
import { createAccountStore } from "./db/accounts.js";
import { createPlanStore } from "./db/plans.js";
import { createProjectMemberStore } from "./db/project-members.js";
import { createPool } from "./db/pool.js";

const port = Number(process.env.API_PORT || 3001);
const pool = createPool();
const app = createApp({accounts: createAccountStore(pool), plans: createPlanStore(pool), members: createProjectMemberStore(pool)},
  {secureCookies: process.env.NODE_ENV === "production"});
const server = app.listen(port, "127.0.0.1", () => console.log(`플래너 API가 127.0.0.1:${port}에서 실행 중입니다.`));

function stop() {
  server.close(() => void pool.end());
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

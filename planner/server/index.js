import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { openPlannerDatabase } from "./db/index.js";

const port = Number(process.env.API_PORT || 3001);
const database = await openPlannerDatabase();
const app = createApp(database.stores, {secureCookies: process.env.NODE_ENV === "production",
  publicDir: fileURLToPath(new URL("../dist/", import.meta.url))});
const server = app.listen(port, "127.0.0.1", () => console.log(`계획해요가 http://127.0.0.1:${port}에서 실행 중입니다 (${database.driver}).`));

function stop() {
  server.close(() => void database.close());
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

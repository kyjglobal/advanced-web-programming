import { readFile } from "node:fs/promises";
import { createPool } from "./pool.js";

const pool = createPool();
try {
  const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  for (const statement of schema.split(";").map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  console.log("플래너 인증 테이블을 준비했어요.");
} finally {
  await pool.end();
}

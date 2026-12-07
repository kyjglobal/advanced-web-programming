import { readFile } from "node:fs/promises";
import { createPool } from "./pool.js";

const driver = process.env.DB_DRIVER || "sqlite";
if (driver === "sqlite") {
  const {openSqlite} = await import("./sqlite.js");
  openSqlite().close();
} else if (driver === "mysql") {
  const pool = createPool();
  try {
    const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
    for (const statement of schema.split(";").map((part) => part.trim()).filter(Boolean)) {
      await pool.query(statement);
    }
  } finally {
    await pool.end();
  }
} else {
  throw new Error("DB_DRIVER는 sqlite 또는 mysql로 설정해 주세요.");
}
console.log(`플래너 테이블을 준비했어요 (${driver}).`);

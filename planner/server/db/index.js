import { createAccountStore } from "./accounts.js";
import { createPlanStore } from "./plans.js";
import { createPool } from "./pool.js";
import { createProjectMemberStore } from "./project-members.js";

export async function openPlannerDatabase(env = process.env) {
  const driver = env.DB_DRIVER || "sqlite";
  if (driver === "sqlite") {
    const {openSqlite, createSqliteStores} = await import("./sqlite.js");
    const db = openSqlite(env.SQLITE_PATH);
    return {driver, stores: createSqliteStores(db), close: () => db.close()};
  }
  if (driver === "mysql") {
    const pool = createPool(env);
    return {driver, stores: {accounts: createAccountStore(pool), plans: createPlanStore(pool), members: createProjectMemberStore(pool)},
      close: () => pool.end()};
  }
  throw new Error("DB_DRIVER는 sqlite 또는 mysql로 설정해 주세요.");
}

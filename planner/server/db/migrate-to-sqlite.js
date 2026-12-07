import { createPool } from "./pool.js";
import { inSqliteTransaction, openSqlite } from "./sqlite.js";

const pool = createPool();
let db;
let source;
try {
  source = await pool.getConnection();
  await source.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
  const [users] = await source.query(`SELECT id, display_name, email, password_hash,
    DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at FROM users`);
  const [plans] = await source.query("SELECT user_id, plan, revision FROM user_plans");
  const [members] = await source.query("SELECT owner_id, project_id, member_id FROM project_members");
  await source.commit();
  db = openSqlite();
  inSqliteTransaction(db, () => {
    if (db.prepare("SELECT 1 FROM users LIMIT 1").get()) {
      throw new Error("SQLite에 이미 계정이 있어요. 데이터를 보존하려면 SQLITE_PATH로 새 파일을 지정해 주세요.");
    }
    const insertUser = db.prepare("INSERT INTO users (id, display_name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)");
    const insertPlan = db.prepare("INSERT INTO user_plans (user_id, plan, revision) VALUES (?, ?, ?)");
    const insertMember = db.prepare("INSERT INTO project_members (owner_id, project_id, member_id) VALUES (?, ?, ?)");
    for (const {id, display_name, email, password_hash, created_at} of users) {
      insertUser.run(id, display_name, email, password_hash, created_at);
    }
    for (const {user_id, plan, revision} of plans) insertPlan.run(user_id, JSON.stringify(plan), revision);
    for (const {owner_id, project_id, member_id} of members) insertMember.run(owner_id, project_id, member_id);
  });
  console.log(`SQLite로 계정 ${users.length}개, 플래너 ${plans.length}개, 공유 권한 ${members.length}개를 옮겼어요.`);
} finally {
  db?.close();
  source?.release();
  await pool.end();
}

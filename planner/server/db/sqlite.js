import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const defaultFile = fileURLToPath(new URL("../.local/planner.sqlite", import.meta.url));
const schema = readFileSync(new URL("./sqlite-schema.sql", import.meta.url), "utf8");

export function openSqlite(filename = process.env.SQLITE_PATH || defaultFile) {
  const file = filename === ":memory:" ? filename : resolve(filename);
  if (file !== ":memory:") mkdirSync(dirname(file), {recursive: true});
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");
    db.exec(schema);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function inSqliteTransaction(db, operation) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function createSqliteStores(db) {
  const readPlan = db.prepare("SELECT plan, revision FROM user_plans WHERE user_id = ?");
  const forgetSession = db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?");
  const findMember = db.prepare("SELECT id FROM users WHERE email = ?");
  const sharedQuery = `SELECT members.project_id AS projectId, members.owner_id AS ownerId,
    owner.display_name AS ownerName, snapshots.plan FROM project_members AS members
    JOIN users AS owner ON owner.id = members.owner_id JOIN user_plans AS snapshots ON snapshots.user_id = members.owner_id
    WHERE members.member_id = ?`;
  const parsePlan = (row) => row ? {...row, plan: JSON.parse(row.plan)} : undefined;

  return {
    accounts: {
      createUser({id, displayName, email, passwordHash}) {
        const result = db.prepare(`INSERT INTO users (id, display_name, email, password_hash) VALUES (?, ?, ?, ?)
          ON CONFLICT(email) DO NOTHING`).run(id, displayName, email, passwordHash);
        return Boolean(result.changes);
      },
      findUserByEmail(email) {
        return db.prepare("SELECT id, display_name AS displayName, email, password_hash AS passwordHash FROM users WHERE email = ?").get(email);
      },
      createSession(tokenHash, userId, expiresAt, previousTokenHash) {
        inSqliteTransaction(db, () => {
          db.prepare("DELETE FROM auth_sessions WHERE expires_at <= unixepoch()").run();
          if (previousTokenHash) forgetSession.run(previousTokenHash);
          db.prepare("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(tokenHash, userId, expiresAt);
        });
      },
      findSessionUser(tokenHash) {
        return db.prepare(`SELECT users.id, users.display_name AS displayName, users.email FROM auth_sessions
          JOIN users ON users.id = auth_sessions.user_id WHERE token_hash = ? AND expires_at > unixepoch()`).get(tokenHash);
      },
      deleteSession(tokenHash) { forgetSession.run(tokenHash); },
    },
    plans: {
      read(userId) { return parsePlan(readPlan.get(userId)) ?? {plan: null, revision: 0}; },
      write(userId, plan, revision) {
        const json = JSON.stringify(plan);
        if (revision === 0) {
          const result = db.prepare(`INSERT INTO user_plans (user_id, plan, revision) VALUES (?, ?, 1)
            ON CONFLICT(user_id) DO NOTHING`).run(userId, json);
          return result.changes ? 1 : null;
        }
        return inSqliteTransaction(db, () => {
          const result = db.prepare("UPDATE user_plans SET plan = ?, revision = revision + 1 WHERE user_id = ? AND revision = ?")
            .run(json, userId, revision);
          if (!result.changes) return null;
          db.prepare(`DELETE FROM project_members WHERE owner_id = ? AND NOT EXISTS (
            SELECT 1 FROM json_each(?) WHERE value = project_members.project_id
          )`).run(userId, JSON.stringify(plan.projects.map((item) => item.id)));
          return revision + 1;
        });
      },
    },
    members: {
      listMembers(ownerId, projectId) {
        return db.prepare(`SELECT users.id, users.display_name AS displayName, users.email
          FROM project_members JOIN users ON users.id = project_members.member_id
          WHERE owner_id = ? AND project_id = ? ORDER BY users.display_name, users.email`).all(ownerId, projectId);
      },
      invite(ownerId, projectId, email) {
        return inSqliteTransaction(db, () => {
          const snapshot = parsePlan(readPlan.get(ownerId));
          if (!snapshot?.plan.projects.some((project) => project.id === projectId)) return "no_project";
          const member = findMember.get(email);
          if (!member || member.id === ownerId) return member ? "owner" : "no_member";
          db.prepare(`INSERT INTO project_members (owner_id, project_id, member_id) VALUES (?, ?, ?)
            ON CONFLICT(owner_id, project_id, member_id) DO NOTHING`).run(ownerId, projectId, member.id);
          return "invited";
        });
      },
      revoke(ownerId, projectId, memberId) {
        db.prepare("DELETE FROM project_members WHERE owner_id = ? AND project_id = ? AND member_id = ?").run(ownerId, projectId, memberId);
      },
      listShared(memberId) { return db.prepare(sharedQuery).all(memberId).map(parsePlan); },
      readShared(memberId, ownerId, projectId) {
        return parsePlan(db.prepare(`${sharedQuery} AND members.owner_id = ? AND members.project_id = ?`).get(memberId, ownerId, projectId));
      },
    },
  };
}

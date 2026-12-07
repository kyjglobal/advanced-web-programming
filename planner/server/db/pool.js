import mysql from "mysql2/promise";

export function createPool(env = process.env) {
  if (!env.DB_USER || !env.DB_PASSWORD) {
    throw new Error(".env에 DB_USER와 DB_PASSWORD를 입력해 주세요.");
  }
  const host = env.DB_HOST || "127.0.0.1";
  return mysql.createPool({
    host,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME || "planner",
    charset: "utf8mb4",
    connectionLimit: 8,
    connectTimeout: 5000,
    // MySQL's first password exchange can retrieve the server key on the loopback interface.
    allowPublicKeyRetrieval: host === "127.0.0.1" || host === "::1",
  });
}

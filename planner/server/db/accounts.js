export function createAccountStore(pool) {
  return {
    async createUser({id, displayName, email, passwordHash}) {
      await pool.execute("INSERT INTO users (id, display_name, email, password_hash) VALUES (?, ?, ?, ?)",
        [id, displayName, email, passwordHash]);
    },
    async findUserByEmail(email) {
      const [rows] = await pool.execute(
        "SELECT id, display_name AS displayName, email, password_hash AS passwordHash FROM users WHERE email = ?",
        [email]);
      return rows[0];
    },
    async createSession(tokenHash, userId, expiresAt, previousTokenHash) {
      await pool.execute("DELETE FROM auth_sessions WHERE expires_at <= UNIX_TIMESTAMP()");
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        if (previousTokenHash) {
          await connection.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [previousTokenHash]);
        }
        await connection.execute("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
          [tokenHash, userId, expiresAt]);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
    async findSessionUser(tokenHash) {
      const [rows] = await pool.execute(
        `SELECT users.id, users.display_name AS displayName, users.email
         FROM auth_sessions JOIN users ON users.id = auth_sessions.user_id
         WHERE auth_sessions.token_hash = ? AND auth_sessions.expires_at > UNIX_TIMESTAMP()`, [tokenHash]);
      return rows[0];
    },
    async deleteSession(tokenHash) {
      await pool.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [tokenHash]);
    },
  };
}

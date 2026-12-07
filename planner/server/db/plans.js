export function createPlanStore(pool) {
  return {
    async read(userId) {
      const [rows] = await pool.execute("SELECT plan, revision FROM user_plans WHERE user_id = ?", [userId]);
      return rows[0] ?? {plan: null, revision: 0};
    },
    async write(userId, plan, revision) {
      const json = JSON.stringify(plan);
      if (revision === 0) {
        try {
          await pool.execute("INSERT INTO user_plans (user_id, plan, revision) VALUES (?, ?, 1)", [userId, json]);
          return 1;
        } catch (error) {
          if (error.code !== "ER_DUP_ENTRY") throw error;
          return null;
        }
      }
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [result] = await connection.execute(
          "UPDATE user_plans SET plan = ?, revision = revision + 1 WHERE user_id = ? AND revision = ?",
          [json, userId, revision]);
        if (!result.affectedRows) {
          await connection.rollback();
          return null;
        }
        await connection.execute(
          `DELETE FROM project_members WHERE owner_id = ? AND NOT EXISTS (
             SELECT 1 FROM JSON_TABLE(?, '$[*]' COLUMNS (id VARCHAR(128) PATH '$')) AS projects
             WHERE BINARY projects.id = BINARY project_members.project_id
           )`, [userId, JSON.stringify(plan.projects.map((project) => project.id))]);
        await connection.commit();
        return revision + 1;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
  };
}

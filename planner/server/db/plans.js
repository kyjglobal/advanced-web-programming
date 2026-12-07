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
      const [result] = await pool.execute(
        "UPDATE user_plans SET plan = ?, revision = revision + 1 WHERE user_id = ? AND revision = ?",
        [json, userId, revision]);
      return result.affectedRows === 1 ? revision + 1 : null;
    },
  };
}

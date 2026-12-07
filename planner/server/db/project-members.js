export function createProjectMemberStore(pool) {
  return {
    async listMembers(ownerId, projectId) {
      const [rows] = await pool.execute(
        `SELECT users.id, users.display_name AS displayName, users.email
         FROM project_members JOIN users ON users.id = project_members.member_id
         WHERE owner_id = ? AND project_id = ? ORDER BY users.display_name, users.email`, [ownerId, projectId]);
      return rows;
    },
    async invite(ownerId, projectId, email) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [[snapshot]] = await connection.execute("SELECT plan FROM user_plans WHERE user_id = ? FOR UPDATE", [ownerId]);
        if (!snapshot?.plan.projects.some((project) => project.id === projectId)) {
          await connection.rollback();
          return "no_project";
        }
        const [[member]] = await connection.execute("SELECT id FROM users WHERE email = ?", [email]);
        if (!member || member.id === ownerId) {
          await connection.rollback();
          return member ? "owner" : "no_member";
        }
        await connection.execute(
          `INSERT INTO project_members (owner_id, project_id, member_id) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE member_id = member_id`, [ownerId, projectId, member.id]);
        await connection.commit();
        return "invited";
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
    async revoke(ownerId, projectId, memberId) {
      await pool.execute("DELETE FROM project_members WHERE owner_id = ? AND project_id = ? AND member_id = ?",
        [ownerId, projectId, memberId]);
    },
    async listShared(memberId) {
      const [rows] = await pool.execute(
        `SELECT members.project_id AS projectId, members.owner_id AS ownerId, owner.display_name AS ownerName, snapshots.plan
         FROM project_members AS members JOIN users AS owner ON owner.id = members.owner_id
         JOIN user_plans AS snapshots ON snapshots.user_id = members.owner_id
         WHERE members.member_id = ?`, [memberId]);
      return rows;
    },
    async readShared(memberId, ownerId, projectId) {
      const [[row]] = await pool.execute(
        `SELECT members.project_id AS projectId, members.owner_id AS ownerId, owner.display_name AS ownerName, snapshots.plan
         FROM project_members AS members JOIN users AS owner ON owner.id = members.owner_id
         JOIN user_plans AS snapshots ON snapshots.user_id = members.owner_id
         WHERE members.member_id = ? AND members.owner_id = ? AND members.project_id = ?`, [memberId, ownerId, projectId]);
      return row;
    },
  };
}

import { Router } from "express";

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const notFound = {message: "이 프로젝트를 볼 수 없어요."};

function text(value) {
  return typeof value === "string" ? value : "";
}

// Expose only fields that are visible in the shared workspace.
function sharedProject(row) {
  const project = row?.plan.projects.find((item) => item.id === row.projectId);
  if (!project) return null;
  const tasks = row.plan.tasks.filter((task) => task.projectId === row.projectId && !task.canceled).map((task) => ({
    id: task.id, title: task.title, day: text(task.day), due: text(task.due), done: task.done,
    subtasks: task.subtasks.map((item) => ({id: item.id, title: item.title, done: item.done === true, day: text(item.day)})),
  }));
  return {id: project.id, title: project.title, description: text(project.description),
    ownerId: row.ownerId, ownerName: row.ownerName, tasks};
}

export function createProjectRouter(plans, members) {
  const router = Router();

  router.get("/shared", async (req, res) => {
    const rows = await members.listShared(req.account.id);
    const projects = rows.map(sharedProject).filter(Boolean).map(({tasks, ...project}) => ({
      ...project, total: tasks.length, completed: tasks.filter((task) => task.done).length,
    })).sort((first, second) => first.title.localeCompare(second.title));
    res.json({projects});
  });

  router.get("/shared/:ownerId/:projectId", async (req, res) => {
    const {ownerId, projectId} = req.params;
    if (!idPattern.test(ownerId) || !idPattern.test(projectId)) return res.status(404).json(notFound);
    const project = sharedProject(await members.readShared(req.account.id, ownerId, projectId));
    if (!project) return res.status(404).json(notFound);
    res.json({project});
  });

  async function requireOwnedProject(req, res, next) {
    const {projectId} = req.params;
    if (!idPattern.test(projectId)) return res.status(404).json(notFound);
    const {plan} = await plans.read(req.account.id);
    if (!plan?.projects.some((project) => project.id === projectId)) return res.status(404).json(notFound);
    next();
  }

  router.get("/:projectId/members", requireOwnedProject, async (req, res) => {
    res.json({members: await members.listMembers(req.account.id, req.params.projectId)});
  });

  router.post("/:projectId/members", async (req, res) => {
    const {projectId} = req.params;
    if (!idPattern.test(projectId)) return res.status(404).json(notFound);
    const email = text(req.body?.email).trim().toLowerCase();
    if (email.length > 254 || !emailPattern.test(email)) return res.status(400).json({message: "이메일을 확인해 주세요."});
    const result = await members.invite(req.account.id, projectId, email);
    if (result === "no_project") return res.status(404).json(notFound);
    if (result === "no_member") return res.status(404).json({message: "이 이메일로 가입한 계정이 없어요."});
    if (result === "owner") return res.status(400).json({message: "프로젝트 소유자는 이미 프로젝트를 볼 수 있어요."});
    res.status(201).json({members: await members.listMembers(req.account.id, projectId)});
  });

  router.delete("/:projectId/members/:memberId", requireOwnedProject, async (req, res) => {
    if (!idPattern.test(req.params.memberId)) return res.status(404).json(notFound);
    await members.revoke(req.account.id, req.params.projectId, req.params.memberId);
    res.status(204).end();
  });

  return router;
}

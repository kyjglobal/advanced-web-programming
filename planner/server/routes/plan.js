import { Router } from "express";

const periods = ["daily", "weekly", "monthly", "yearly"];

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function entry(value, fields) {
  return record(value) && fields.every((field) => typeof value[field] === "string");
}

function list(items, fields, validate = () => true) {
  return Array.isArray(items) && items.every((item) => entry(item, fields) && validate(item));
}

function validPlan(plan) {
  return record(plan)
    && list(plan.tasks, ["id", "title"], (task) => typeof task.done === "boolean" && list(task.subtasks, ["id", "title"]))
    && list(plan.goals, ["id", "title", "date"])
    && list(plan.blocks, ["id", "task", "day", "start", "end"])
    && list(plan.categories, ["id", "name"])
    && list(plan.routines, ["id"], (routine) => record(routine.template))
    && list(plan.projects, ["id", "title"], (project) => project.reviews === undefined
      || list(project.reviews, ["id", "day", "title", "body"]))
    && record(plan.journal)
    && periods.every((period) => record(plan.journal[period]) && Object.values(plan.journal[period]).every((text) => typeof text === "string"));
}

export function createPlanRouter(plans) {
  const router = Router();
  router.get("/", async (req, res) => res.json(await plans.read(req.account.id)));
  router.put("/", async (req, res) => {
    const {plan, revision} = req.body ?? {};
    if (!Number.isInteger(revision) || revision < 0 || revision >= 4_294_967_295 || !validPlan(plan)) {
      return res.status(400).json({message: "저장할 플래너 데이터의 형식을 확인해 주세요."});
    }
    const saved = await plans.write(req.account.id, plan, revision);
    if (saved === null) {
      return res.status(409).json({code: "plan_changed", message: "다른 화면에서 먼저 저장했어요. 최신 계획을 불러와 주세요."});
    }
    res.json({revision: saved});
  });
  return router;
}

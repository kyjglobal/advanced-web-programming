import type { Task } from "./task-types";

interface TrashPlan {
  tasks: Task[];
  blocks: { task: string }[];
  routines?: { id: string; skipped?: string[] }[];
}

export function isOnPersonalSchedule(task: Task): boolean {
  return task.projectId ? task.showOnSchedule === true : task.hiddenFromSchedule !== true;
}

export function upsertTask(tasks: Task[], task: Task): Task[] {
  return tasks.some((item) => item.id === task.id)
    ? tasks.map((item) => item.id === task.id ? task : item)
    : [...tasks, task];
}

export function recordPostponement(task: Task, date: string): Task {
  const previous = Array.isArray(task.postponedOn) ? task.postponedOn : [];
  return {...task, postponedOn: [...previous, date]};
}

export function deleteTrashedTasks<Plan extends TrashPlan>(plan: Plan, ids: Iterable<string>): Plan {
  const selectedIds = new Set(ids);
  const removedIds = new Set<string>();
  const skippedByRoutine = new Map<string, string[]>();
  const tasks = plan.tasks.filter((task) => {
    if (!task.canceled || !selectedIds.has(task.id)) return true;
    removedIds.add(task.id);
    if (task.routineId && task.routineDate) {
      const dates = skippedByRoutine.get(task.routineId) ?? [];
      dates.push(task.routineDate);
      skippedByRoutine.set(task.routineId, dates);
    }
    return false;
  });
  if (!removedIds.size) return plan;

  return {
    ...plan,
    tasks,
    blocks: plan.blocks.filter((block) => !removedIds.has(block.task)),
    routines: (plan.routines ?? []).map((routine) => {
      const dates = skippedByRoutine.get(routine.id);
      return dates ? {...routine, skipped: [...new Set([...(routine.skipped ?? []), ...dates])]} : routine;
    }),
  };
}

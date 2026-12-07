export function isOnPersonalSchedule(task) {
  return task.projectId ? task.showOnSchedule === true : task.hiddenFromSchedule !== true;
}

export function deleteTrashedTasks(plan, ids) {
  const selectedIds = new Set(ids);
  const removedIds = new Set();
  const skippedByRoutine = new Map();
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

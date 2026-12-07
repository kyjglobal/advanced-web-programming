export function deleteProject(plan, projectId) {
  if (!projectId || !plan.projects?.some((project) => project?.id === projectId)) return plan;

  function unlinkTask(task) {
    if (task.projectId !== projectId) return task;
    const {showOnSchedule, ...fields} = task;
    return {...fields, projectId: "", hiddenFromSchedule: showOnSchedule !== true};
  }

  return {
    ...plan,
    projects: plan.projects.filter((project) => project?.id !== projectId),
    tasks: plan.tasks.map(unlinkTask),
    routines: (plan.routines ?? []).map((routine) => routine?.template?.projectId === projectId
      ? {...routine, template: unlinkTask(routine.template)} : routine),
  };
}

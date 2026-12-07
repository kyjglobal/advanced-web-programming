import { dateKey, fromKey, minutesAt, shiftDate, weekStart } from "../../shared/lib/date.js";

const PLAN_HISTORY_DAYS = 365;
const COMPLETION_HISTORY_WEEKS = 12;
const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function weeklyRates(weeks) {
  return weeks.slice(-COMPLETION_HISTORY_WEEKS).map((week) => {
    const dates = week.filter(Boolean);
    const scheduled = new Map();
    for (const day of dates) {
      for (const task of day.tasks) scheduled.set(task.id, task);
    }
    const planned = scheduled.size;
    const completed = [...scheduled.values()].filter((task) => task.done).length;
    return {
      startKey: dates[0].key,
      endKey: dates.at(-1).key,
      planned,
      completed,
      rate: planned === 0 ? null : Math.round(completed / planned * 100),
    };
  });
}

function postponementRanking(tasks, days, routines) {
  const seriesByRoutine = new Map(routines.filter((routine) => routine?.id)
    .map((routine) => [routine.id, routine.seriesId ?? routine.id]));
  const groups = new Map();
  for (const task of tasks) {
    if (!Array.isArray(task.postponedOn)) continue;
    let count = 0;
    let lastPostponedOn = "";
    for (const key of task.postponedOn) {
      if (!days.has(key)) continue;
      count += 1;
      if (key > lastPostponedOn) lastPostponedOn = key;
    }
    if (!count) continue;

    const seriesId = seriesByRoutine.get(task.routineId) ?? task.routineId;
    const key = seriesId ? "routine:" + seriesId : "task:" + task.id;
    const group = groups.get(key);
    if (!group || lastPostponedOn >= group.lastPostponedOn) {
      groups.set(key, {key, task, count: (group?.count ?? 0) + count, lastPostponedOn});
    } else {
      group.count += count;
    }
  }
  return [...groups.values()].sort((first, second) =>
    second.count - first.count || second.lastPostponedOn.localeCompare(first.lastPostponedOn));
}

export function buildPlanStatistics(tasks, blocks, today, routines = []) {
  const last = fromKey(today);
  const first = shiftDate(last, 1 - PLAN_HISTORY_DAYS);
  const days = new Map();
  const weeks = [];

  for (let monday = weekStart(first); monday <= last; monday = shiftDate(monday, 7)) {
    const week = Array.from({length: 7}, (_, index) => {
      const date = shiftDate(monday, index);
      if (date < first || date > last) return null;
      const day = {key: dateKey(date), tasks: [], completedCount: 0};
      days.set(day.key, day);
      return day;
    });
    weeks.push(week);
  }

  const tasksById = new Map(tasks.filter((task) => task?.id && !task.canceled).map((task) => [task.id, task]));
  const blockDaysByTask = new Map();
  const minutesByCategory = new Map();
  for (const block of blocks) {
    if (!block || !days.has(block.day)) continue;
    const task = tasksById.get(block.task);
    if (!task) continue;
    const assigned = blockDaysByTask.get(block.task) ?? new Set();
    assigned.add(block.day);
    blockDaysByTask.set(block.task, assigned);

    if (!CLOCK_TIME.test(block.start) || !CLOCK_TIME.test(block.end)) continue;
    const minutes = minutesAt(block.end) - minutesAt(block.start);
    if (minutes <= 0) continue;
    const categoryId = typeof task.category === "string" ? task.category : "";
    minutesByCategory.set(categoryId, (minutesByCategory.get(categoryId) ?? 0) + minutes);
  }

  let plannedTasks = 0;
  let completedTasks = 0;
  for (const task of tasksById.values()) {
    const assigned = blockDaysByTask.get(task.id) ?? new Set();
    if (days.has(task.day)) assigned.add(task.day);
    if (assigned.size === 0) continue;
    plannedTasks += 1;
    if (task.done) completedTasks += 1;
    for (const key of assigned) {
      const day = days.get(key);
      day.tasks.push(task);
      if (task.done) day.completedCount += 1;
    }
  }

  return {
    firstKey: dateKey(first),
    lastKey: today,
    weeks,
    days,
    plannedDays: [...days.values()].filter((day) => day.tasks.length > 0).length,
    plannedTasks,
    completedTasks,
    weeklyCompletion: weeklyRates(weeks),
    categoryTime: [...minutesByCategory].map(([categoryId, minutes]) => ({categoryId, minutes}))
      .sort((first, second) => second.minutes - first.minutes),
    postponedTasks: postponementRanking(tasksById.values(), days, routines),
  };
}

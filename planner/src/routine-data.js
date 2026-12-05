import { dateKey, fromKey, shiftDate } from "./planner-data.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const ROUTINE_FREQUENCIES = {
  daily: "매일",
  weekly: "매주",
  monthly: "매월",
};

export function isRoutineFrequency(value) {
  return typeof value === "string" && Object.hasOwn(ROUTINE_FREQUENCIES, value);
}

export function isPlannerDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(fromKey(value)) === value;
}

function daysBetween(first, last) {
  return (Date.parse(last + "T00:00:00Z") - Date.parse(first + "T00:00:00Z")) / DAY_MS;
}

function shiftKey(key, days) {
  return dateKey(shiftDate(fromKey(key), days));
}

function monthlyOccurrence(start, key, offset = 0) {
  const month = fromKey(key);
  const last = new Date(month.getFullYear(), month.getMonth() + offset + 1, 0, 12);
  const day = Math.min(fromKey(start).getDate(), last.getDate());
  return dateKey(new Date(last.getFullYear(), last.getMonth(), day, 12));
}

function firstOnOrAfter(routine, key) {
  if (key <= routine.start) return routine.start;
  if (routine.frequency === "daily") return key;
  if (routine.frequency === "weekly") {
    return shiftKey(key, (7 - daysBetween(routine.start, key) % 7) % 7);
  }
  const monthly = monthlyOccurrence(routine.start, key);
  return monthly < key ? monthlyOccurrence(routine.start, key, 1) : monthly;
}

function isUsableRoutine(routine) {
  return typeof routine?.id === "string" && routine.id.length > 0 &&
    isRoutineFrequency(routine.frequency) && isPlannerDate(routine.start) &&
    (!routine.end || isPlannerDate(routine.end)) && typeof routine.template?.title === "string";
}

function isInRange(routine, key) {
  return isPlannerDate(key) && key >= routine.start && (!routine.end || key < routine.end);
}

export function routineOccursOn(routine, key) {
  return isInRange(routine, key) && firstOnOrAfter(routine, key) === key;
}

function isSkipped(routine, key) {
  return Array.isArray(routine.skipped) && routine.skipped.includes(key);
}

function deadlineOffset(routine) {
  return isPlannerDate(routine.template.due) ? daysBetween(routine.start, routine.template.due) : null;
}

function virtualTask(routine, key, offset) {
  const due = offset === null ? "" : shiftKey(key, offset);
  const subtasks = Array.isArray(routine.template.subtasks) ? routine.template.subtasks : [];
  return {
    ...routine.template,
    id: routine.id + ":" + key,
    day: key,
    due: isPlannerDate(due) ? due : "",
    routineId: routine.id,
    routineDate: key,
    done: false,
    canceled: false,
    subtasks: subtasks.map((subtask) => ({...subtask, done: false})),
  };
}

function actualSlots(tasks) {
  return new Map(tasks.filter((task) => task.routineId && task.routineDate)
    .map((task) => [task.routineId + ":" + task.routineDate, task]));
}

export function resolveTask(tasks, routines, id) {
  const actual = tasks.find((task) => task.id === id);
  if (actual) return actual;
  if (typeof id !== "string" || !id.includes(":")) return undefined;

  const split = id.lastIndexOf(":");
  const key = id.slice(split + 1);
  const routine = routines.find((entry) => entry?.id === id.slice(0, split));
  if (!isUsableRoutine(routine) || !routineOccursOn(routine, key) || isSkipped(routine, key) ||
      tasks.some((task) => task.routineId === routine.id && task.routineDate === key)) return undefined;
  return virtualTask(routine, key, deadlineOffset(routine));
}

export function routineTasksOn(routines, tasks, key) {
  if (!isPlannerDate(key) || !routines.length) return [];
  const overrides = actualSlots(tasks);
  const matches = [];
  for (const routine of routines) {
    if (!isUsableRoutine(routine)) continue;
    const offset = deadlineOffset(routine);
    const keys = offset ? [key, shiftKey(key, -offset)] : [key];
    for (const nominal of keys) {
      if (routineOccursOn(routine, nominal) && !isSkipped(routine, nominal) &&
          !overrides.has(routine.id + ":" + nominal)) {
        matches.push(virtualTask(routine, nominal, offset));
      }
    }
  }
  return matches;
}

export function nextRoutineTasks(routines, tasks, today) {
  if (!isPlannerDate(today) || !routines.length) return [];
  const overrides = actualSlots(tasks);
  const upcoming = [];
  for (const routine of routines) {
    if (!isUsableRoutine(routine)) continue;
    let nominal = firstOnOrAfter(routine, today);
    while (isInRange(routine, nominal)) {
      const actual = overrides.get(routine.id + ":" + nominal);
      if (!isSkipped(routine, nominal) && !actual) {
        upcoming.push(virtualTask(routine, nominal, deadlineOffset(routine)));
        break;
      }
      if (actual && !actual.done && !actual.canceled) break;
      const next = shiftKey(nominal, 1);
      if (!isPlannerDate(next)) break;
      nominal = firstOnOrAfter(routine, next);
    }
  }
  return upcoming;
}

import { dateKey, daysBetween, fromKey, isPlannerDate, shiftDate } from "../../shared/lib/date.js";

export const ROUTINE_FREQUENCIES = {
  daily: "매일",
  weekly: "매주",
  monthly: "매월",
};

export function isRoutineFrequency(value) {
  return typeof value === "string" && Object.hasOwn(ROUTINE_FREQUENCIES, value);
}

function shiftKey(key, days) {
  return dateKey(shiftDate(fromKey(key), days));
}

function monthlyAnchor(routine) {
  return Number.isInteger(routine.anchor) && routine.anchor >= 1 && routine.anchor <= 31
    ? routine.anchor : fromKey(routine.start).getDate();
}

function monthlyOccurrence(anchor, key, offset = 0) {
  const month = fromKey(key);
  const last = new Date(month.getFullYear(), month.getMonth() + offset + 1, 0, 12);
  const day = Math.min(anchor, last.getDate());
  return dateKey(new Date(last.getFullYear(), last.getMonth(), day, 12));
}

function firstOnOrAfter(routine, key) {
  if (key <= routine.start) return routine.start;
  if (routine.frequency === "daily") return key;
  if (routine.frequency === "weekly") {
    return shiftKey(key, (7 - daysBetween(routine.start, key) % 7) % 7);
  }
  const anchor = monthlyAnchor(routine);
  const monthly = monthlyOccurrence(anchor, key);
  return monthly < key ? monthlyOccurrence(anchor, key, 1) : monthly;
}

function lastOnOrBefore(routine, key) {
  if (!isPlannerDate(key) || key < routine.start) return "";
  if (routine.frequency === "daily") return key;
  if (routine.frequency === "weekly") return shiftKey(key, -(daysBetween(routine.start, key) % 7));
  const anchor = monthlyAnchor(routine);
  const monthly = monthlyOccurrence(anchor, key);
  return monthly > key ? monthlyOccurrence(anchor, key, -1) : monthly;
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

function shiftSubtaskDates(subtasks, from, to) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks.map((subtask) => {
    if (!isPlannerDate(subtask.day)) return subtask;
    const day = shiftKey(to, daysBetween(from, subtask.day));
    return {...subtask, day: isPlannerDate(day) ? day : ""};
  });
}

function virtualTask(routine, key, offset) {
  const due = offset === null ? "" : shiftKey(key, offset);
  const subtasks = shiftSubtaskDates(routine.template.subtasks, routine.start, key);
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

function seriesId(routine) {
  return routine?.seriesId ?? routine?.id;
}

function closeRule(routine, cutoff) {
  return !routine.end || routine.end > cutoff ? {...routine, end: cutoff} : routine;
}

function isContinuing(rule, today) {
  return !rule.end || (rule.end > today && rule.end > rule.start);
}

function findEndedRule(routines, ruleId, today) {
  const source = routines.find((rule) => rule?.id === ruleId);
  if (!isPlannerDate(today) || !isUsableRoutine(source)) return undefined;
  const hasContinuingRule = routines.some((rule) => seriesId(rule) === seriesId(source)
    && isUsableRoutine(rule) && isContinuing(rule, today));
  return hasContinuingRule ? undefined : source;
}

function nextSlot(routine, nominal) {
  const next = shiftKey(nominal, 1);
  return isPlannerDate(next) ? firstOnOrAfter(routine, next) : "";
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

export function stopRoutine(routines, tasks, selected) {
  const task = resolveTask(tasks, routines, selected?.id);
  const routine = routines.find((entry) => entry?.id === task?.routineId);
  if (!isUsableRoutine(routine) || !routineOccursOn(routine, task.routineDate)) return undefined;

  const cutoff = task.routineDate;
  const seriesRoutines = new Set(routines.filter((entry) => seriesId(entry) === seriesId(routine))
    .map((entry) => entry.id));
  const stoppedTasks = tasks.map((entry) =>
    seriesRoutines.has(entry.routineId) && entry.routineDate >= cutoff && !entry.done && !entry.canceled
      ? {...entry, canceled: true} : entry);
  if (!task.done && !task.canceled && !tasks.some((entry) => entry.id === task.id)) {
    stoppedTasks.push({...task, canceled: true});
  }

  return {
    routines: routines.map((entry) => seriesRoutines.has(entry?.id) ? closeRule(entry, cutoff) : entry),
    tasks: stoppedTasks,
  };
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

export function latestVirtualRoutineDeadline(routine, tasks, firstDue, lastDue) {
  if (!isUsableRoutine(routine)) return undefined;
  const offset = deadlineOffset(routine);
  if (offset === null) return undefined;

  const lastDate = shiftDate(fromKey(lastDue), -offset);
  const previousEnd = routine.end && shiftDate(fromKey(routine.end), -1);
  const upper = dateKey(previousEnd && previousEnd < lastDate ? previousEnd : lastDate);
  if (!isPlannerDate(upper) || upper < routine.start) return undefined;

  const overrides = new Set(tasks.filter((task) => task.routineId === routine.id).map((task) => task.routineDate));
  let nominal = lastOnOrBefore(routine, upper);
  while (isInRange(routine, nominal)) {
    const due = shiftKey(nominal, offset);
    if (!isPlannerDate(due) || due < firstDue) return undefined;
    if (!isSkipped(routine, nominal) && !overrides.has(nominal)) return virtualTask(routine, nominal, offset);
    nominal = lastOnOrBefore(routine, shiftKey(nominal, -1));
  }
  return undefined;
}

export function routineSubtaskParentsOn(routines, tasks, key) {
  if (!isPlannerDate(key)) return [];
  const datedRules = routines.filter((routine) => isUsableRoutine(routine) &&
    Array.isArray(routine.template.subtasks) && routine.template.subtasks.some((subtask) => isPlannerDate(subtask.day)));
  if (!datedRules.length) return [];

  const overrides = actualSlots(tasks);
  const matches = [];
  for (const routine of datedRules) {
    const nominalDates = new Set(routine.template.subtasks.filter((subtask) => isPlannerDate(subtask.day)).map((subtask) =>
      shiftKey(key, -daysBetween(routine.start, subtask.day))));
    for (const nominal of nominalDates) {
      if (routineOccursOn(routine, nominal) && !isSkipped(routine, nominal) &&
          !overrides.has(routine.id + ":" + nominal)) {
        matches.push(virtualTask(routine, nominal, deadlineOffset(routine)));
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
      nominal = nextSlot(routine, nominal);
    }
  }
  return upcoming;
}

function nextVirtualDate(routine, overrides, today) {
  let nominal = firstOnOrAfter(routine, today);
  while (isInRange(routine, nominal)) {
    if (!isSkipped(routine, nominal) && !overrides.has(routine.id + ":" + nominal)) return nominal;
    nominal = nextSlot(routine, nominal);
  }
  return "";
}

export function listRoutineSeries(routines, tasks, today) {
  const active = [];
  const ended = [];
  if (!isPlannerDate(today)) return {active, ended};

  const byId = new Map();
  const bySeries = new Map();
  for (const routine of routines) {
    if (!isUsableRoutine(routine)) continue;
    byId.set(routine.id, routine);
    const id = seriesId(routine);
    if (!bySeries.has(id)) bySeries.set(id, []);
    bySeries.get(id).push(routine);
  }

  const savedNext = new Map();
  for (const task of tasks) {
    const rule = byId.get(task.routineId);
    if (!rule || task.done || task.canceled || !isPlannerDate(task.day) || task.day < today ||
        !routineOccursOn(rule, task.routineDate)) continue;
    const id = seriesId(rule);
    const existing = savedNext.get(id);
    if (!existing || task.day < existing.date) savedNext.set(id, {date: task.day, rule});
  }

  const overrides = actualSlots(tasks);
  for (const [id, rules] of bySeries) {
    rules.reverse().sort((a, b) => b.start.localeCompare(a.start));
    const continuing = rules.filter((rule) => isContinuing(rule, today));
    if (!continuing.length) {
      const rule = rules.find((entry) => entry.end > entry.start) ?? rules[0];
      const endedOn = rules.reduce((latest, entry) => entry.end > latest ? entry.end : latest, "");
      ended.push({id, rule, endedOn, nextDate: "", editDate: ""});
      continue;
    }

    let next = savedNext.get(id);
    for (const rule of continuing) {
      const date = nextVirtualDate(rule, overrides, today);
      if (date && (!next || date < next.date)) next = {date, rule};
    }
    const rule = continuing.includes(next?.rule) ? next.rule
      : continuing.find((entry) => entry.start <= today) ?? continuing.at(-1);
    const nominal = firstOnOrAfter(rule, today);
    active.push({id, rule, nextDate: next?.date ?? "", editDate: isInRange(rule, nominal) ? nominal : today, endedOn: ""});
  }

  const compareTitles = (a, b) => a.rule.template.title.localeCompare(b.rule.template.title, "ko");
  active.sort((a, b) => (a.nextDate || "9999-99-99").localeCompare(b.nextDate || "9999-99-99") || compareTitles(a, b));
  ended.sort((a, b) => b.endedOn.localeCompare(a.endedOn) || compareTitles(a, b));
  return {active, ended};
}

export function saveRoutineSettings(routines, tasks, {id, sourceId, title, category, frequency, start, preserveAnchor}) {
  if (typeof id !== "string" || !id || typeof title !== "string" || !title.trim() ||
      !isRoutineFrequency(frequency) || !isPlannerDate(start) || routines.some((entry) => entry?.id === id)) return undefined;

  const source = routines.find((entry) => entry?.id === sourceId);
  if (sourceId && !isUsableRoutine(source)) return undefined;

  const template = {
    due: "", goal: "", minutes: 0, subtasks: [], ...source?.template,
    title: title.trim(), category: typeof category === "string" ? category : "", day: start,
  };
  const offset = source ? deadlineOffset(source) : null;
  const due = offset === null ? "" : shiftKey(start, offset);
  template.due = isPlannerDate(due) ? due : "";
  if (source) template.subtasks = shiftSubtaskDates(template.subtasks, source.start, start);
  const rule = {id, seriesId: seriesId(source) ?? id, frequency, start, template};
  if (!sourceId) {
    const task = virtualTask(rule, start, null);
    if (tasks.some((entry) => entry.id === task.id)) return undefined;
    return {routines: [...routines, rule], tasks: [...tasks, task]};
  }

  if (preserveAnchor && source.frequency === "monthly" && frequency === "monthly") {
    rule.anchor = monthlyAnchor(source);
  }

  const series = routines.filter((entry) => seriesId(entry) === rule.seriesId);
  const versions = new Set(series.map((entry) => entry.id));
  const skipped = new Set(series.flatMap((entry) => Array.isArray(entry.skipped) ? entry.skipped : []));
  rule.skipped = [...skipped].filter((key) => routineOccursOn(rule, key));

  const carried = tasks.map((task) => {
    if (!versions.has(task.routineId) || !isPlannerDate(task.routineDate) || task.routineDate < start) return task;
    const pending = !task.done && !task.canceled;
    if (!routineOccursOn(rule, task.routineDate)) return pending ? {...task, canceled: true} : task;
    return pending ? {...task, routineId: id, title: template.title, category: template.category}
      : {...task, routineId: id};
  });

  return {
    routines: [...routines.map((entry) => versions.has(entry?.id) ? closeRule(entry, start) : entry), rule],
    tasks: carried,
  };
}

export function endRoutineSeries(routines, tasks, ruleId, cutoff) {
  const rule = routines.find((entry) => entry?.id === ruleId);
  if (!isUsableRoutine(rule) || !isPlannerDate(cutoff)) return undefined;
  const versions = new Set(routines.filter((entry) => seriesId(entry) === seriesId(rule)).map((entry) => entry.id));
  return {
    routines: routines.map((entry) => versions.has(entry?.id) ? closeRule(entry, cutoff) : entry),
    tasks: tasks.map((task) => versions.has(task.routineId) && !task.done && !task.canceled &&
      (task.routineDate >= cutoff || task.day >= cutoff) ? {...task, canceled: true} : task),
  };
}

export function restoreEndedRoutine(routines, tasks, ruleId, newRuleId, today) {
  const source = findEndedRule(routines, ruleId, today);
  if (!source) return undefined;
  return saveRoutineSettings(routines, tasks, {
    id: newRuleId, sourceId: source.id, title: source.template.title, category: source.template.category,
    frequency: source.frequency, start: firstOnOrAfter(source, today), preserveAnchor: true,
  });
}

export function deleteEndedRoutine(routines, ruleId, today) {
  const source = findEndedRule(routines, ruleId, today);
  if (!source) return routines;
  return routines.filter((rule) => seriesId(rule) !== seriesId(source));
}

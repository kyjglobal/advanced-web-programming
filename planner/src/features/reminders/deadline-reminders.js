import { dateKey, daysBetween, fromKey, isPlannerDate, shiftDate } from "../../shared/lib/date.js";
import { latestVirtualRoutineDeadline } from "../routines/routine-data.js";

export function normalizeReminderDays(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value) => typeof value === "number" || typeof value === "string")
    .map(Number).filter((days) => Number.isSafeInteger(days) && days > 0))].sort((first, second) => first - second);
}

export function deadlineReminders(tasks, routines, today) {
  if (!isPlannerDate(today)) return [];

  const candidates = new Map(tasks.map((task) => [task.id, task]));
  const lastSupportedDue = daysBetween(today, "9999-12-31");
  for (const routine of routines) {
    for (const days of normalizeReminderDays(routine?.template?.reminderDays)) {
      const lastDue = dateKey(shiftDate(fromKey(today), Math.min(days, lastSupportedDue)));
      const occurrence = latestVirtualRoutineDeadline(routine, tasks, today, lastDue);
      if (occurrence) candidates.set(occurrence.id, occurrence);
    }
  }

  return [...candidates.values()].flatMap((task) => {
    if (task.done || task.canceled || !isPlannerDate(task.due) || task.due < today) return [];
    const remainingDays = daysBetween(today, task.due);
    const days = normalizeReminderDays(task.reminderDays).find((offset) => offset >= remainingDays);
    if (days === undefined) return [];
    return [{id: JSON.stringify([task.id, task.due, days]), task, days}];
  }).sort((first, second) => first.task.due.localeCompare(second.task.due) || first.task.title.localeCompare(second.task.title));
}

export function reminderLeadLabel(days) {
  return (days === 1 ? "하루" : days === 7 ? "일주일" : `${days}일`) + " 전";
}

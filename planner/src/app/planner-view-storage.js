import { isPlannerDate } from "../shared/lib/date.js";

const modes = new Set(["day", "week", "month", "year", "calendar", "all", "categories", "projects", "routines", "review", "statistics", "completed", "trash"]);
const goalPeriods = new Set(["day", "week", "month", "year"]);
const journalScopes = new Set(["daily", "weekly", "monthly", "yearly"]);
const key = (userId) => `gyeol-view:${userId ?? "guest"}`;

export function readPlannerView(userId, today) {
  let view;
  try { view = JSON.parse(sessionStorage.getItem(key(userId))); } catch { /* Use the defaults. */ }
  const shared = view?.sharedProject;
  const journal = view?.journalView;
  return {
    mode: modes.has(view?.mode) ? view.mode : "day",
    selected: isPlannerDate(view?.selected) ? view.selected : today,
    goalPeriod: goalPeriods.has(view?.goalPeriod) ? view.goalPeriod : "year",
    filter: typeof view?.filter === "string" ? view.filter : "",
    projectId: typeof view?.projectId === "string" ? view.projectId : "",
    projectSection: view?.projectSection === "reviews" ? "reviews" : "tasks",
    journalView: journalScopes.has(journal?.scope) && isPlannerDate(journal.anchor) && isPlannerDate(journal.page)
      ? {scope: journal.scope, anchor: journal.anchor, page: journal.page, showArchive: journal.showArchive === true} : null,
    sharedProject: userId && typeof shared?.id === "string" && typeof shared.ownerId === "string"
      ? {id: shared.id, ownerId: shared.ownerId} : null,
  };
}

export function savePlannerView(userId, view) {
  const sharedProject = view.sharedProject && {id: view.sharedProject.id, ownerId: view.sharedProject.ownerId};
  try { sessionStorage.setItem(key(userId), JSON.stringify({...view, sharedProject})); } catch { /* Navigation remains available. */ }
}

import { readPlan, STORAGE_KEY } from "./planner-data.js";

const collections = ["categories", "goals", "tasks", "blocks", "routines", "projects"];
const periods = ["daily", "weekly", "monthly", "yearly"];
const nestedFields = {tasks: "subtasks", projects: "reviews"};

export function readBrowserPlanForImport(today) {
  try {
    const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(snapshot?.tasks) || !Array.isArray(snapshot.goals) || !Array.isArray(snapshot.blocks)) return null;
    return readPlan(JSON.stringify({...snapshot, sampleProjectInitialized: true}), today);
  } catch {
    return null;
  }
}

function appendRecords(current, incoming, nestedField) {
  const records = new Map(current.map((record) => [record.id, record]));
  let changed = false;
  for (const record of incoming) {
    if (!record?.id) continue;
    const existing = records.get(record.id);
    if (!existing) {
      records.set(record.id, record);
      changed = true;
    } else if (nestedField && Array.isArray(record[nestedField])) {
      const children = existing[nestedField] ?? [];
      const combined = appendRecords(children, record[nestedField]);
      if (combined !== children) {
        records.set(record.id, {...existing, [nestedField]: combined});
        changed = true;
      }
    }
  }
  return changed ? [...records.values()] : current;
}

export function mergeBrowserPlan(current, incoming) {
  const mergedLists = Object.fromEntries(collections.map((name) => [name,
    appendRecords(current[name], incoming[name], nestedFields[name]),
  ]));
  const journal = Object.fromEntries(periods.map((period) => {
    const entries = current.journal[period];
    const newEntries = Object.entries(incoming.journal[period]).filter(([key]) => !Object.hasOwn(entries, key));
    return [period, newEntries.length ? {...entries, ...Object.fromEntries(newEntries)} : entries];
  }));
  const changed = collections.some((name) => mergedLists[name] !== current[name])
    || periods.some((period) => journal[period] !== current.journal[period]);
  return changed ? {...current, ...mergedLists, journal} : current;
}

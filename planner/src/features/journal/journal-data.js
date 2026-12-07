import { WEEKDAYS, compactDate, dateKey, fromKey, shiftDate, weekRange, weekStart } from "../../shared/lib/date.js";

const YEARS_PER_PAGE = 12;

export function journalKey(scope, anchorKey) {
  const date = fromKey(anchorKey);
  if (scope === "weekly") return dateKey(weekStart(date));
  if (scope === "monthly") return anchorKey.slice(0, 7) + "-01";
  if (scope === "yearly") return anchorKey.slice(0, 4) + "-01-01";
  return anchorKey;
}

export function journalPeriodLabel(scope, key) {
  const date = fromKey(key);
  const year = date.getFullYear();
  if (scope === "weekly") return weekRange(date);
  if (scope === "monthly") return `${year}년 ${date.getMonth() + 1}월`;
  if (scope === "yearly") return `${year}년`;
  return `${year}년 ${compactDate(date)} (${WEEKDAYS[date.getDay()]})`;
}

export function journalPageKey(scope, anchorKey) {
  if (scope === "monthly") return journalKey("yearly", anchorKey);
  if (scope === "yearly") {
    const year = fromKey(anchorKey).getFullYear();
    const firstYear = Math.floor(year / YEARS_PER_PAGE) * YEARS_PER_PAGE;
    return dateKey(new Date(firstYear, 0, 1, 12));
  }
  return journalKey("monthly", anchorKey);
}

export function shiftJournalPage(scope, pageKey, direction) {
  const date = fromKey(pageKey);
  const year = date.getFullYear();
  const month = date.getMonth();
  if (scope === "yearly") return dateKey(new Date(year + direction * YEARS_PER_PAGE, 0, 1, 12));
  if (scope === "monthly") return dateKey(new Date(year + direction, 0, 1, 12));
  return dateKey(new Date(year, month + direction, 1, 12));
}

export function journalPageLabel(scope, pageKey) {
  if (scope === "yearly") {
    const startYear = fromKey(pageKey).getFullYear();
    return `${startYear}년 – ${startYear + YEARS_PER_PAGE - 1}년`;
  }
  return journalPeriodLabel(scope === "monthly" ? "yearly" : "monthly", pageKey);
}

export function journalCalendarRows(pageKey) {
  const first = fromKey(pageKey);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
  const rows = [];
  for (let monday = weekStart(first); monday <= last; monday = shiftDate(monday, 7)) {
    rows.push(Array.from({length: 7}, (_, offset) => shiftDate(monday, offset)));
  }
  return rows;
}

export function journalPageEntries(scope, pageKey) {
  const startYear = fromKey(pageKey).getFullYear();
  const length = scope === "yearly" ? YEARS_PER_PAGE : 12;
  return Array.from({length}, (_, index) => {
    if (scope === "yearly") {
      const year = startYear + index;
      return {key: dateKey(new Date(year, 0, 1, 12)), label: `${year}년`};
    }
    return {key: dateKey(new Date(startYear, index, 1, 12)), label: `${index + 1}월`};
  });
}

export function hasJournalEntry(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function journalTextParts(value) {
  const parts = [];
  let start = 0;
  for (const match of value.matchAll(/(?:\bhttps?:\/\/|(?<![\w@./])www\.)[^\s<>"']+/gi)) {
    let text = match[0].replace(/[.,;:!?、。！？）】」]+$/u, "");
    while (text.endsWith(")") && text.split(")").length > text.split("(").length) {
      text = text.slice(0, -1);
    }
    let url;
    try {
      url = new URL(/^www\./i.test(text) ? "https://" + text : text);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;

    parts.push({text: value.slice(start, match.index), offset: start});
    parts.push({text, href: url.href, offset: match.index});
    start = match.index + text.length;
  }
  parts.push({text: value.slice(start), offset: start});
  return parts;
}

function journalEntry(scope, key, value) {
  return {
    key,
    scope,
    label: journalPeriodLabel(scope, key),
    preview: value.trim().split(/\r?\n/, 1)[0].trim(),
  };
}

export function journalEntries(journal, scope) {
  return Object.entries(journal[scope] ?? {}).flatMap(([key, value]) => {
    if (!hasJournalEntry(value) || dateKey(fromKey(key)) !== key || journalKey(scope, key) !== key) return [];
    return [journalEntry(scope, key, value)];
  }).sort((a, b) => b.key.localeCompare(a.key));
}

export function journalReferences(journal, scope, key) {
  const first = fromKey(key);
  let referenceScope;
  let keys;
  if (scope === "weekly") {
    referenceScope = "daily";
    keys = Array.from({length: 7}, (_, offset) => dateKey(shiftDate(first, offset)));
  } else if (scope === "monthly") {
    referenceScope = "weekly";
    // Thursday places a boundary week in the month that contains most of its days.
    keys = journalCalendarRows(key)
      .filter((days) => days[3].getMonth() === first.getMonth())
      .map((days) => dateKey(days[0]));
  } else if (scope === "yearly") {
    referenceScope = "monthly";
    keys = journalPageEntries(referenceScope, key).map((entry) => entry.key);
  } else {
    return [];
  }

  return keys.flatMap((referenceKey) => {
    const value = journal[referenceScope]?.[referenceKey];
    return hasJournalEntry(value) ? [journalEntry(referenceScope, referenceKey, value)] : [];
  });
}

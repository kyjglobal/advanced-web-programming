export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export const pad = (number) => String(number).padStart(2, "0");
export const fromKey = (key) => new Date(key + "T12:00:00");
export const dateKey = (date) => [date.getFullYear(),pad(date.getMonth() + 1),pad(date.getDate())].join("-");
export const shiftDate = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
export const weekStart = (date) => shiftDate(date, -((date.getDay() + 6) % 7));
export const minutesAt = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const compactDate = (date) => (date.getMonth() + 1) + "월 " + date.getDate() + "일";

export function shortDate(key, showYear = false) {
  const [year, month, day] = key.split("-");
  return (showYear ? year + "/" : "") + Number(month) + "/" + Number(day);
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysBetween(first, last) {
  return (Date.parse(last + "T00:00:00Z") - Date.parse(first + "T00:00:00Z")) / DAY_MS;
}

export function weekRange(start) {
  const end = shiftDate(start, 6);
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  const endPrefix = startYear === endYear ? "" : endYear + "년 ";
  return `${startYear}년 ${compactDate(start)} – ${endPrefix}${compactDate(end)}`;
}

export function duration(minutes) {
  if (minutes < 60) return minutes + "분";
  const remaining = minutes % 60;
  return Math.floor(minutes / 60) + "시간" + (remaining ? " " + remaining + "분" : "");
}

export function isPlannerDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(fromKey(value)) === value;
}

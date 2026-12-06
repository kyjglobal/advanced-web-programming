export const STORAGE_KEY = "gyeol-planner-v1";
export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
export const CATEGORY_TONES = ["blue", "green", "orange", "violet", "gray"];
export const CATEGORY_ICONS = {
  tag: "태그",
  briefcase: "가방",
  activity: "활동",
  home: "집",
  journal: "노트",
  calendar: "달력",
  target: "목표",
  clock: "시계",
};
export const categoryIcon = (icon) => Object.hasOwn(CATEGORY_ICONS, icon) ? icon : "tag";

export const DEFAULT_CATEGORIES = [
  { id: "work", name: "업무", tone: "blue", icon: "briefcase" },
  { id: "fitness", name: "운동", tone: "green", icon: "activity" },
  { id: "life", name: "생활", tone: "orange", icon: "home" },
];

export const pad = (number) => String(number).padStart(2, "0");
export const fromKey = (key) => new Date(key + "T12:00:00");
export const dateKey = (date) => [date.getFullYear(),pad(date.getMonth() + 1),pad(date.getDate())].join("-");
export const shiftDate = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
export const weekStart = (date) => shiftDate(date, -((date.getDay() + 6) % 7));
export const minutesAt = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const compactDate = (date) => (date.getMonth() + 1) + "월 " + date.getDate() + "일";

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

export function examplePlan(key) {
  const date = fromKey(key);
  const next = dateKey(shiftDate(date, 1));
  const year = date.getFullYear();
  const monthEnd = dateKey(new Date(year, date.getMonth() + 1, 0, 12));
  return {
    categories: DEFAULT_CATEGORIES,
    routines: [],
    goals: [
      { id: "g1", title: "10km 완주하기", date: year + "-12-31", parent: "", tone: "green" },
      { id: "g2", title: "5km 연속 달리기", date: monthEnd, parent: "g1", tone: "green" },
      { id: "g3", title: "나만의 플래너 만들기", date: year + "-12-31", parent: "", tone: "blue" },
      { id: "g4", title: "첫 화면 설계하기", date: monthEnd, parent: "g3", tone: "blue" },
    ],
    tasks: [
      { id: "t2", title: "플래너 화면 스케치", day: key, due: monthEnd, goal: "g4", done: false, category: "work", minutes: 90, subtasks: [
        { id: "s1", title: "화면 구성 정리", done: true },
        { id: "s2", title: "와이어프레임 그리기", done: false },
      ] },
      { id: "t4", title: "가볍게 3km 달리기", day: key, due: "", goal: "g2", done: false, category: "fitness", minutes: 30, subtasks: [] },
      { id: "t5", title: "장보기", day: key, due: "", goal: "", done: false, category: "life", minutes: 45, subtasks: [] },
      { id: "t1", title: "오늘 우선순위 정리", day: key, due: "", goal: "", done: true, category: "work", minutes: 15, subtasks: [] },
      { id: "t3", title: "자료 읽고 메모 정리", day: next, due: "", goal: "", done: false, category: "work", minutes: 60, subtasks: [] },
      { id: "t6", title: "주간 장보기 목록 작성", day: next, due: "", goal: "", done: false, category: "life", minutes: 30, subtasks: [] },
    ],
    blocks: [
      { id: "b2", task: "t2", day: key, start: "09:30", end: "11:00" },
      { id: "b3", task: "t5", day: key, start: "12:30", end: "13:15" },
      { id: "b4", task: "t4", day: key, start: "15:00", end: "15:30" },
    ],
    journal: {daily: {}, weekly: {}, monthly: {}, yearly: {}},
  };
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

function readJournalEntries(entries, fallback = {}) {
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) return fallback;
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => typeof value === "string"));
}

export function readPlan(raw, today) {
  if (!raw) return examplePlan(today);
  const saved = JSON.parse(raw);
  if (!Array.isArray(saved?.tasks) || !Array.isArray(saved.goals) || !Array.isArray(saved.blocks)) {
    return examplePlan(today);
  }

  const {journal, reviews, ...plan} = saved;
  const taskCategories = {
    "오늘 우선순위 정리": "work",
    "플래너 화면 스케치": "work",
    "자료 읽고 메모 정리": "work",
    "가볍게 3km 달리기": "fitness",
    "장보기 목록 작성": "life",
  };
  return {
    ...plan,
    categories: Array.isArray(saved.categories) ? saved.categories : DEFAULT_CATEGORIES,
    routines: Array.isArray(saved.routines) ? saved.routines : [],
    journal: {
      daily: readJournalEntries(journal?.daily),
      weekly: readJournalEntries(journal?.weekly, readJournalEntries(reviews)),
      monthly: readJournalEntries(journal?.monthly),
      yearly: readJournalEntries(journal?.yearly),
    },
    tasks: saved.tasks.map((task) => ({
      category: taskCategories[task.title] ?? "",
      minutes: 0,
      subtasks: [],
      ...task,
    })),
  };
}

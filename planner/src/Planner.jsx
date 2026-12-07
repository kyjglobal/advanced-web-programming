import { useEffect, useRef, useState } from "react";
import ActionMenu from "./action-menu";
import CategoryWorkspace from "./category-workspace";
import { normalizeReminderDays } from "./deadline-reminders";
import Editor from "./editor";
import Icon from "./icons";
import Journal from "./journal";
import ProjectWorkspace, { ProjectList } from "./projects";
import QuickAdd from "./quick-add";
import ReminderCenter from "./reminder-center";
import RoutineManager from "./routine-manager";
import SidebarNav from "./sidebar-nav";
import Statistics from "./statistics";
import { AllTasks, CompletedPlans, DayBoard, MonthGrid, ScheduledSubtaskRow, TaskRow, Timeline, Trash } from "./planner-views";
import {
  CATEGORY_TONES, STORAGE_KEY, WEEKDAYS, categoryIcon, compactDate, dateKey, deleteCategory, deleteProject, deleteTrashedTasks, duration,
  examplePlan, fromKey, isOnPersonalSchedule, minutesAt, readPlan, shiftDate, weekRange, weekStart,
} from "./planner-data";
import {
  endRoutineSeries, isPlannerDate, isRoutineFrequency, listRoutineSeries, nextRoutineTasks,
  resolveTask, routineOccursOn, routineSubtaskParentsOn, routineTasksOn, saveRoutineSettings, stopRoutine,
} from "./routine-data";

const scheduleConflictMessage = "저장된 시간 배정이 내 일정과 겹쳐요. 겹치는 시간 배정을 옮긴 뒤 다시 표시해 주세요.";

const planPeriods = [["day", "일간"], ["week", "주간"], ["month", "월간"]];
const goalPeriods = [...planPeriods, ["year", "연간"]];

function PeriodSwitch({label, options, value, onSelect}) {
  return <div className="period-switch" role="group" aria-label={label}>
    {options.map(([key, name]) => <button type="button" key={key} className="small-btn"
      aria-pressed={key === value} onClick={() => onSelect(key)}>{name}</button>)}
  </div>;
}

function blocksOverlap(first, second) {
  return first.day === second.day && first.start < second.end && first.end > second.start;
}

function movedBlocksOverlap(moved, active) {
  const movingIds = new Set(moved.map((block) => block.id));
  return moved.some((block, index) =>
    active.some((other) => !movingIds.has(other.id) && blocksOverlap(block, other)) ||
    moved.slice(0, index).some((other) => blocksOverlap(block, other)));
}

function moveTimeError(moved, active, today) {
  if (moved.some(({start, end}) => !start || !end || start >= end)) {
    return "종료 시각은 시작 시각보다 늦어야 해요.";
  }
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (moved.some(({day, start}) => day === today && minutesAt(start) < nowMinutes)) {
    return "이미 지난 시간이 있어요. 오늘 가능한 시간을 골라 주세요.";
  }
  if (movedBlocksOverlap(moved, active)) {
    const day = moved[0].day === today ? "오늘" : "내일";
    return `${day} 다른 시간 배정과 겹쳐요. 겹치지 않는 시간을 골라 주세요.`;
  }
  return "";
}

function categoryNameTaken(categories, name, exceptId) {
  const normalized = name.toLocaleLowerCase();
  return categories.some((category) => category.id !== exceptId && category.name.toLocaleLowerCase() === normalized);
}

function upsertTask(tasks, task) {
  return tasks.some((item) => item.id === task.id)
    ? tasks.map((item) => item.id === task.id ? task : item)
    : [...tasks, task];
}

function recordPostponement(task, date) {
  const previous = Array.isArray(task.postponedOn) ? task.postponedOn : [];
  return {...task, postponedOn: [...previous, date]};
}

function activeRoutineFor(routines, task) {
  return task?.routineId ? routines.find((routine) =>
    routine.id === task.routineId && task.routineDate >= routine.start &&
    (!routine.end || task.routineDate < routine.end)) : undefined;
}

function scheduledSubtaskKey(task, subtask) {
  return `subtask:${task.id}:${subtask.id}`;
}

export default function Planner() {
  const [today, setToday] = useState(() => dateKey(new Date()));
  const [selected, setSelected] = useState(today);
  const [data, setData] = useState(() => {
    try {
      return readPlan(localStorage.getItem(STORAGE_KEY), today);
    } catch {
      return examplePlan(today);
    }
  });
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("gyeol-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [mode, setMode] = useState("day");
  const [goalPeriod, setGoalPeriod] = useState("year");
  const [focusInbox, setFocusInbox] = useState(0);
  const [journalDrafts, setJournalDrafts] = useState(() => new Map());
  const [filter, setFilter] = useState("");
  const [projectId, setProjectId] = useState("");
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const workspaceHeading = useRef(null);
  const { tasks, goals, blocks, categories, journal, routines, projects } = data;

  useEffect(() => {
    let timer;
    function syncToday() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(dateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(syncToday, midnight - now);
    }
    syncToday();
    window.addEventListener("focus", syncToday);
    document.addEventListener("visibilitychange", syncToday);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", syncToday);
      document.removeEventListener("visibilitychange", syncToday);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      localStorage.setItem("gyeol-theme", theme);
    } catch {
      // Storage may be unavailable in a restricted browser.
    }
  }, [data, theme]);

  useEffect(() => {
    if (mode === "categories" || mode === "projects") workspaceHeading.current?.focus();
  }, [mode, projectId]);

  const day = fromKey(selected);
  const year = day.getFullYear();
  const month = day.getMonth();
  const monthStart = new Date(year, month, 1, 12);
  const monthLast = new Date(year, month + 1, 0, 12);
  const week = Array.from({length: 7}, (_, index) => shiftDate(weekStart(day), index));
  const monthCells = Array.from({length: Math.ceil((monthStart.getDay() + monthLast.getDate()) / 7) * 7},
    (_, index) => shiftDate(monthStart, index - monthStart.getDay()));
  const previousDay = shiftDate(day, -1);
  const nextDay = shiftDate(day, 1);
  const yesterday = dateKey(shiftDate(fromKey(today), -1));
  const tomorrow = dateKey(shiftDate(fromKey(today), 1));
  const activeTasks = tasks.filter((task) => !task.canceled);
  const upcomingRoutines = ["all", "year", "categories", "projects"].includes(mode) ? nextRoutineTasks(routines, tasks, today) : [];
  const workspaceTasks = upcomingRoutines.length ? [...activeTasks, ...upcomingRoutines] : activeTasks;
  const trashedTasks = tasks.filter((task) => task.canceled);
  const visibleTasks = filter ? activeTasks.filter((task) => task.category === filter) : activeTasks;
  const scheduleTasks = visibleTasks.filter((task) => task.inbox !== true && isOnPersonalSchedule(task));
  const unscheduledIds = new Set(tasks.filter((task) => task.canceled || !isOnPersonalSchedule(task)).map((task) => task.id));
  const activeBlocks = blocks.filter((block) => !unscheduledIds.has(block.task));
  const filteredBlocks = filter ? activeBlocks.filter((block) => visibleTasks.some((task) => task.id === block.task)) : activeBlocks;
  const dayBlocks = filteredBlocks.filter((block) => block.day === selected)
    .sort((a, b) => a.start.localeCompare(b.start));
  const monthGoals = goals.filter((goal) => goal.date.startsWith(selected.slice(0, 7)));
  const goalStart = {day: selected, week: dateKey(week[0]), month: dateKey(monthStart), year: year + "-01-01"}[goalPeriod];
  const goalEnd = {day: selected, week: dateKey(week[6]), month: dateKey(monthLast), year: year + "-12-31"}[goalPeriod];
  const periodGoals = mode === "year" ? goals.filter((goal) => goal.date >= goalStart && goal.date <= goalEnd) : [];
  const project = mode === "projects" ? projects.find((item) => item.id === projectId) : undefined;

  function categoryFor(task) {
    return categories.find((category) => category.id === task?.category);
  }

  function itemsFor(key, includeUnscheduled = false) {
    const scheduledIds = new Set(filteredBlocks.filter((block) => block.day === key).map((block) => block.task));
    const saved = scheduleTasks.filter((task) => task.day === key || task.due === key || scheduledIds.has(task.id) ||
      (includeUnscheduled && key === today && (
        (!task.day && !task.due && !activeBlocks.some((block) => block.task === task.id)) ||
        (!task.done && task.due && task.due < today)
      )));
    return [...saved, ...routineTasksOn(routines, tasks, key).filter((task) =>
      isOnPersonalSchedule(task) && (!filter || task.category === filter))];
  }

  function subtasksFor(key) {
    const virtualParents = routineSubtaskParentsOn(routines, tasks, key).filter((task) =>
      isOnPersonalSchedule(task) && (!filter || task.category === filter));
    return [...scheduleTasks, ...virtualParents].flatMap((task) =>
      task.subtasks.filter((subtask) => subtask.day === key).map((subtask) => ({task, subtask})));
  }

  function scheduleMoveCandidates(items, subtasks, destination) {
    return [
      ...items.filter((task) => !task.done && (!task.day || task.day < destination)).map((task) => ({
        key: "task:" + task.id, taskId: task.id, title: task.title,
      })),
      ...subtasks.filter(({subtask}) => !subtask.done).map(({task, subtask}) => ({
        key: scheduledSubtaskKey(task, subtask), taskId: task.id, subtaskId: subtask.id, title: subtask.title,
        parentTitle: task.title,
      })),
    ];
  }

  function monthItemsFor(key) {
    return [...itemsFor(key), ...subtasksFor(key).map(({task, subtask}) => ({
      id: scheduledSubtaskKey(task, subtask), title: subtask.title, category: task.category,
    }))];
  }

  function minutesFor(items, key) {
    return items.reduce((total, task) => {
      const assigned = activeBlocks.filter((block) => block.task === task.id);
      if (!assigned.length) return total + (task.day === key ? task.minutes || 0 : 0);
      return total + assigned.filter((block) => block.day === key)
        .reduce((minutes, block) => minutes + minutesAt(block.end) - minutesAt(block.start), 0);
    }, 0);
  }

  const dayItems = itemsFor(selected, true);
  const daySubtasks = mode === "day" ? subtasksFor(selected) : [];
  const preferredTask = dayItems.find((task) => task.goal && !task.done) ?? dayItems.find((task) => task.goal);
  const linkedGoal = goals.find((goal) => goal.id === preferredTask?.goal);
  const parentGoal = goals.find((goal) => goal.id === linkedGoal?.parent);
  const dayItemCount = dayItems.length + daySubtasks.length;
  const completedToday = dayItems.filter((task) => task.done).length + daySubtasks.filter(({subtask}) => subtask.done).length;
  const plannedMinutes = minutesFor(dayItems, selected);

  function open(kind, fields = {}) {
    setError("");
    setNotice("");
    setForm({kind, ...fields});
  }

  function closeEditor() {
    setForm(null);
    setError("");
  }

  function selectDay(key) {
    setError("");
    setNotice("");
    setSelected(key);
    setMode("day");
  }

  function selectView(view, nextProjectId = "") {
    setError("");
    setNotice("");
    setFocusInbox(0);
    if (view === "day" || (view === "review" && mode !== "review")) setSelected(today);
    if (view === "projects") setProjectId(nextProjectId);
    setMode(view);
  }

  function openTaskInbox() {
    setError("");
    setNotice("");
    setFilter("");
    setMode("all");
    setFocusInbox((request) => request + 1);
  }

  function addInboxTask(title) {
    const task = {id: crypto.randomUUID(), title, inbox: true, day: "", due: "", category: "",
      goal: "", done: false, minutes: 0, subtasks: []};
    setData((current) => ({...current, tasks: [...current.tasks, task]}));
  }

  function selectProject(id) {
    selectView("projects", id);
  }

  function saveJournalEntry(scope, key, value) {
    setData((current) => {
      const entries = {...current.journal[scope]};
      if (value === "") delete entries[key];
      else entries[key] = value;
      return {...current, journal: {...current.journal, [scope]: entries}};
    });
  }

  function changeJournalDraft(id, value) {
    setJournalDrafts((current) => {
      const drafts = new Map(current);
      if (value === undefined) drafts.delete(id);
      else drafts.set(id, value);
      return drafts;
    });
  }

  function selectCategory(id) {
    setFilter(id);
    setError("");
    setNotice("");
  }

  function move(step) {
    setError("");
    setNotice("");
    const period = mode === "year" ? goalPeriod : mode === "calendar" ? "month" : mode;
    if (period === "year") {
      setSelected(dateKey(new Date(year + step, month, 1, 12)));
    } else if (period === "month") {
      setSelected(dateKey(new Date(year, month + step, 1, 12)));
    } else {
      setSelected(dateKey(shiftDate(day, period === "day" ? step : step * 7)));
    }
  }

  function changeTask(id, update) {
    setData((current) => {
      const task = resolveTask(current.tasks, current.routines, id);
      if (!task || task.canceled) return current;
      const updatedTask = update(task);
      return updatedTask === task ? current : {...current, tasks: upsertTask(current.tasks, updatedTask)};
    });
  }

  function toggleTask(id) {
    changeTask(id, (task) => ({...task, done: !task.done}));
  }

  function toggleSubtask(taskId, subtaskId) {
    changeTask(taskId, (task) => ({...task, subtasks: task.subtasks.map((subtask) =>
      subtask.id === subtaskId ? {...subtask, done: !subtask.done} : subtask)}));
  }

  function reorderSubtask(taskId, subtaskId, position) {
    changeTask(taskId, (task) => {
      const previous = task.subtasks.findIndex((subtask) => subtask.id === subtaskId);
      if (previous === -1 || previous === position || !Number.isInteger(position) || position < 0 ||
          position >= task.subtasks.length) return task;
      const subtasks = [...task.subtasks];
      const [item] = subtasks.splice(previous, 1);
      subtasks.splice(position, 0, item);
      return {...task, subtasks};
    });
  }

  function hasScheduleConflict(taskId) {
    return movedBlocksOverlap(blocks.filter((block) => block.task === taskId), activeBlocks);
  }

  function toggleProjectSchedule(task) {
    const showOnSchedule = !task.showOnSchedule;
    setNotice("");
    if (showOnSchedule && hasScheduleConflict(task.id)) {
      setError(scheduleConflictMessage);
      return;
    }
    changeTask(task.id, (item) => ({...item, showOnSchedule}));
    setError("");
    setNotice(showOnSchedule
      ? `‘${task.title}’ 항목을 내 일정에 표시했어요.`
      : `‘${task.title}’ 항목을 내 일정에서 숨겼어요.`);
  }

  function blocksForTaskMove(id, source, destination) {
    if (source === destination) return [];
    return activeBlocks.filter((block) => block.task === id && block.day === source)
      .map((block) => ({...block, day: destination}));
  }

  function moveScheduleItems(entries, destination, movedBlocks, postponedOn) {
    const movedById = new Map(movedBlocks.map((block) => [block.id, block]));
    setData((current) => {
      const updates = new Map();
      for (const {taskId, subtaskId} of entries) {
        const task = updates.get(taskId) ?? resolveTask(current.tasks, current.routines, taskId);
        if (!task || task.canceled) return current;
        if (subtaskId) {
          const subtask = task.subtasks.find((item) => item.id === subtaskId);
          if (!subtask || subtask.done || subtask.day === destination) return current;
          updates.set(taskId, {...task, subtasks: task.subtasks.map((item) =>
            item.id === subtaskId ? {...item, day: destination} : item)});
        } else {
          if (task.done || task.day === destination) return current;
          const movedTask = {...task, day: destination, inbox: undefined};
          updates.set(taskId, postponedOn ? recordPostponement(movedTask, postponedOn) : movedTask);
        }
      }
      return {
        ...current,
        tasks: [...updates.values()].reduce(upsertTask, current.tasks),
        blocks: current.blocks.map((block) => movedById.get(block.id) ?? block),
      };
    });
  }

  function finishMoveToToday(task, movedBlocks) {
    moveScheduleItems([{taskId: task.id}], today, movedBlocks);
    closeEditor();
    selectDay(today);
    setNotice(`‘${task.title}’의 실행을 오늘로 옮겼어요.`);
  }

  function moveToday(task, rowDay) {
    let source = task.day;
    if (!source) {
      const blockDays = activeBlocks.filter((block) => block.task === task.id).map((block) => block.day).sort();
      source = blockDays.includes(today) ? today
        : blockDays.includes(rowDay) ? rowDay : blockDays.find((day) => day > today) ?? blockDays.at(-1);
    }
    const movedBlocks = blocksForTaskMove(task.id, source, today);
    const message = moveTimeError(movedBlocks, activeBlocks, today);
    if (message) {
      open("moveToday", {id: task.id, title: task.title, blocks: movedBlocks, message});
      return;
    }
    finishMoveToToday(task, movedBlocks);
  }

  function postponeTask(task, rowDay) {
    const sourceDay = task.day || (rowDay && rowDay < tomorrow ? rowDay : today);
    const movedBlocks = blocksForTaskMove(task.id, sourceDay, tomorrow);
    if (movedBlocksOverlap(movedBlocks, activeBlocks)) {
      setNotice("");
      setError("내일 같은 시간에 다른 배정이 있어요. 시간 배정을 조정한 뒤 다시 시도해 주세요.");
      return;
    }
    moveScheduleItems([{taskId: task.id}], tomorrow, movedBlocks, today);
    setError("");
    setNotice(`‘${task.title}’의 실행을 내일(${compactDate(fromKey(tomorrow))})로 미뤘어요.`);
  }

  function createCategory(value, tone, icon) {
    const name = value.trim();
    if (!name || !CATEGORY_TONES.includes(tone) || categoryNameTaken(categories, name)) return "";
    const id = crypto.randomUUID();
    setData((current) => ({...current, categories: [...current.categories, { id, name, tone, icon: categoryIcon(icon) }]}));
    return id;
  }

  function submit(event) {
    event.preventDefault();
    if (form.kind === "stopRoutineSeries") {
      const rule = routines.find((item) => item.id === form.id);
      const stopped = endRoutineSeries(routines, tasks, form.id, form.cutoff);
      if (!rule || !stopped) return setError("종료할 루틴을 찾을 수 없어요.");
      setData((current) => ({...current, ...stopped}));
      closeEditor();
      setNotice(`‘${rule.template.title}’의 반복을 종료했어요.`);
      return;
    }
    if (form.kind === "stopRoutine") {
      const task = resolveTask(tasks, routines, form.id);
      if (!activeRoutineFor(routines, task)) return setError("종료할 반복 할 일을 찾을 수 없어요.");
      setData((current) => {
        const selectedTask = resolveTask(current.tasks, current.routines, form.id);
        const stopped = stopRoutine(current.routines, current.tasks, selectedTask);
        return stopped ? {...current, ...stopped} : current;
      });
      closeEditor();
      setNotice(`‘${task.title}’의 반복을 종료했어요.`);
      return;
    }
    if (form.kind === "moveToday") {
      const task = resolveTask(tasks, routines, form.id);
      if (!task || task.canceled || task.done || task.day === today) return setError("이 할 일을 오늘로 옮길 수 없어요.");
      const fields = new FormData(event.currentTarget);
      const movedBlocks = form.blocks.map((block) => ({
        ...block, day: today, start: fields.get("start:" + block.id), end: fields.get("end:" + block.id),
      }));
      const message = moveTimeError(movedBlocks, activeBlocks, today);
      if (message) return setError(message);
      finishMoveToToday(task, movedBlocks);
      return;
    }
    if (form.kind === "moveItems" || form.kind === "moveItemsTimes") {
      const toTomorrow = form.destination === "tomorrow";
      const sourceDay = toTomorrow ? today : yesterday;
      const destination = toTomorrow ? tomorrow : today;
      const sourceLabel = toTomorrow ? "오늘" : "어제";
      if (form.sourceDay !== sourceDay) return setError(`날짜가 바뀌었어요. ${sourceLabel} 카드에서 다시 선택해 주세요.`);
      const fields = new FormData(event.currentTarget);
      const adjustingTimes = form.kind === "moveItemsTimes";
      const selectedKeys = new Set(adjustingTimes ? form.entries.map((entry) => entry.key) : fields.getAll("move-item"));
      if (!selectedKeys.size) return setError(toTomorrow ? "내일로 미룰 할 일을 선택해 주세요." : "오늘로 옮길 할 일을 선택해 주세요.");
      const entries = scheduleMoveCandidates(itemsFor(sourceDay, toTomorrow), subtasksFor(sourceDay), destination)
        .filter((entry) => selectedKeys.has(entry.key));
      if (entries.length !== selectedKeys.size) return setError(`일부 할 일이 변경됐어요. ${sourceLabel} 카드에서 다시 선택해 주세요.`);

      const moved = entries.filter((entry) => !entry.subtaskId).flatMap((entry) =>
        blocksForTaskMove(entry.taskId, sourceDay, destination).map((block) => ({...block, title: entry.title})));
      const movedBlocks = moved.map(({title, ...block}) => adjustingTimes
        ? {...block, start: fields.get("start:" + block.id), end: fields.get("end:" + block.id)} : block);
      const message = moveTimeError(movedBlocks, activeBlocks, today);
      if (message) {
        if (adjustingTimes) return setError(message);
        open("moveItemsTimes", {sourceDay, destination: form.destination, entries, blocks: moved, message});
        return;
      }

      moveScheduleItems(entries, destination, movedBlocks, toTomorrow ? today : undefined);
      closeEditor();
      selectDay(today);
      setNotice(toTomorrow ? `할 일 ${entries.length}개를 내일로 미뤘어요.` : `어제 할 일 ${entries.length}개를 오늘로 옮겼어요.`);
      return;
    }
    if (form.kind === "deleteTask" || form.kind === "deleteTasks") {
      const ids = form.kind === "deleteTask" ? [form.id] : form.ids;
      setData((current) => deleteTrashedTasks(current, ids));
      closeEditor();
      return;
    }
    if (form.kind === "deleteProject") {
      const target = projects.find((item) => item.id === form.id);
      if (!target) return setError("삭제할 프로젝트를 찾을 수 없어요.");
      setData((current) => deleteProject(current, target.id));
      selectView("projects");
      closeEditor();
      setNotice(`‘${target.title}’ 프로젝트를 삭제했어요.`);
      return;
    }
    if (form.kind === "deleteCategory") {
      const id = form.id;
      setData((current) => deleteCategory(current, id));
      setFilter((current) => current === id ? "" : current);
      closeEditor();
      return;
    }
    if (form.kind === "deleteGoal") {
      const id = form.id;
      setData((current) => ({
        ...current,
        goals: current.goals.filter((goal) => goal.id !== id)
          .map((goal) => goal.parent === id ? {...goal, parent: ""} : goal),
        tasks: current.tasks.map((task) => task.goal === id ? {...task, goal: ""} : task),
        routines: current.routines.map((routine) => routine.template.goal === id
          ? {...routine, template: {...routine.template, goal: ""}} : routine),
      }));
      closeEditor();
      return;
    }
    if (form.kind === "deleteBlock") {
      const id = form.id;
      setData((current) => ({...current, blocks: current.blocks.filter((block) => block.id !== id)}));
      closeEditor();
      return;
    }
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    if (form.kind === "project") {
      if (!title) return setError("프로젝트 이름을 입력해 주세요.");
      const currentProject = projects.find((item) => item.id === form.id);
      if (form.id && !currentProject) return setError("수정할 프로젝트를 찾을 수 없어요.");
      const id = form.id ?? crypto.randomUUID();
      const description = String(fields.get("description") ?? "").trim();
      setData((current) => ({...current, projects: form.id
        ? current.projects.map((item) => item.id === id ? {...item, title, description} : item)
        : [...current.projects, {id, title, description, reviews: []}],
      }));
      selectProject(id);
      closeEditor();
      return;
    }
    if (form.kind === "projectReview" || form.kind === "deleteProjectReview") {
      const currentProject = projects.find((item) => item.id === form.projectId);
      if (!currentProject) return setError("회고를 저장할 프로젝트를 찾을 수 없어요.");
      const removing = form.kind === "deleteProjectReview";
      const day = fields.get("day");
      const body = String(fields.get("body") ?? "").trim();
      if (!removing && (!title || !body || !isPlannerDate(day))) {
        return setError("회고 제목과 날짜, 내용을 입력해 주세요.");
      }
      const id = form.id ?? crypto.randomUUID();
      const entry = {id, title, body, day};
      setData((current) => ({...current, projects: current.projects.map((item) => {
        if (item.id !== currentProject.id) return item;
        const reviews = item.reviews ?? [];
        if (removing) return {...item, reviews: reviews.filter((review) => review.id !== id)};
        if (!form.id) return {...item, reviews: [...reviews, entry]};
        return {...item, reviews: reviews.map((review) => review.id === id ? entry : review)};
      })}));
      closeEditor();
      setNotice(removing ? "프로젝트 회고를 삭제했어요." : "프로젝트 회고를 저장했어요.");
      return;
    }
    if (form.kind === "linkProjectTask") {
      const task = activeTasks.find((item) => item.id === fields.get("task") && !item.projectId);
      if (!task || !projects.some((item) => item.id === form.projectId)) {
        return setError("연결할 할 일과 프로젝트를 선택해 주세요.");
      }
      const showOnSchedule = fields.has("showOnSchedule");
      if (showOnSchedule && !isOnPersonalSchedule(task) && hasScheduleConflict(task.id)) {
        return setError(scheduleConflictMessage);
      }
      changeTask(task.id, (item) => ({...item, projectId: form.projectId, showOnSchedule, hiddenFromSchedule: undefined,
        inbox: undefined}));
      if (filter && filter !== task.category) setFilter("");
      closeEditor();
      setNotice(`‘${task.title}’ 항목을 프로젝트에 연결했어요.`);
      return;
    }
    if (form.kind === "routine") {
      const frequency = fields.get("repeat");
      const start = fields.get("day");
      const category = fields.get("category") ?? "";
      if (!title) return setError("루틴 이름을 입력해 주세요.");
      if (!isRoutineFrequency(frequency)) return setError("반복 주기를 선택해 주세요.");
      if (!isPlannerDate(start)) return setError("시작일을 선택해 주세요.");
      if (form.id && start < today) return setError("적용 시작일을 오늘이나 그 이후로 선택해 주세요.");
      const saved = saveRoutineSettings(routines, tasks, {
        id: crypto.randomUUID(), sourceId: form.id, title, category, frequency, start,
        preserveAnchor: Boolean(form.id && start === form.day && frequency === form.frequency),
      });
      if (!saved) return setError("수정할 루틴을 찾을 수 없어요.");
      setData((current) => ({...current, ...saved}));
      if (filter && filter !== category) setFilter("");
      closeEditor();
      setNotice(form.id ? `‘${title}’ 루틴 설정을 저장했어요.` : `‘${title}’ 루틴을 추가했어요.`);
      return;
    }
    if (form.kind === "category") {
      const tone = fields.get("tone");
      const icon = categoryIcon(fields.get("icon"));
      if (!title) return setError("카테고리 이름을 입력해 주세요.");
      if (!CATEGORY_TONES.includes(tone)) return setError("카테고리 색상을 선택해 주세요.");
      if (form.id) {
        if (categoryNameTaken(categories, title, form.id)) return setError("이미 사용 중인 이름입니다.");
        setData((current) => ({...current, categories: current.categories.map((category) =>
          category.id === form.id ? {...category, name: title, tone, icon} : category)}));
      } else if (!createCategory(title, tone, icon)) {
        return setError("이미 사용 중인 이름입니다.");
      }
      closeEditor();
      return;
    }
    if (form.kind !== "block" && !title) return setError("이름을 입력해 주세요.");

    const id = form.id ?? crypto.randomUUID();
    if (form.kind === "task") {
      const existing = resolveTask(tasks, routines, form.id);
      if (form.id && (!existing || existing.canceled)) return setError("수정할 할 일을 찾을 수 없어요.");
      const taskProjectId = String(fields.get("projectId") ?? "");
      const scheduleChecked = fields.has("showOnSchedule");
      const showOnSchedule = Boolean(taskProjectId && scheduleChecked);
      const keepHidden = existing?.hiddenFromSchedule === true && !taskProjectId && !scheduleChecked;
      if (taskProjectId && !projects.some((item) => item.id === taskProjectId)) {
        return setError("연결할 프로젝트를 찾을 수 없어요.");
      }
      const onSchedule = taskProjectId ? showOnSchedule : !keepHidden;
      if (onSchedule && existing && !isOnPersonalSchedule(existing) && hasScheduleConflict(id)) {
        return setError(scheduleConflictMessage);
      }
      const frequency = String(fields.get("repeat") ?? "");
      const taskDay = fields.get("day");
      const due = fields.get("due");
      if (due && !isPlannerDate(due)) return setError("마감일을 확인해 주세요.");
      const reminderDays = due ? normalizeReminderDays(fields.getAll("reminderDays")) : [];
      if (frequency && !isRoutineFrequency(frequency)) return setError("반복 주기를 선택해 주세요.");
      if (frequency && !isPlannerDate(taskDay)) return setError("반복 할 일의 실행 예정일을 입력해 주세요.");
      const routine = activeRoutineFor(routines, existing);
      const changesRepeat = (routine?.frequency ?? "") !== frequency;
      const newRoutineId = changesRepeat && frequency ? crypto.randomUUID() : "";
      const previousSubtasks = new Map((existing?.subtasks ?? []).map((subtask) => [subtask.id, subtask]));
      const subtaskIds = fields.getAll("subtask-id");
      const subtaskDays = fields.getAll("subtask-day");
      const subtasks = [];
      for (const [index, value] of fields.getAll("subtask-title").entries()) {
        const subtaskTitle = String(value).trim();
        const subtaskDay = subtaskDays[index] ?? "";
        if (!subtaskTitle && subtaskDay) return setError("실행일을 지정한 하위 할 일의 이름을 입력해 주세요.");
        if (!subtaskTitle) continue;
        if (subtaskDay && !isPlannerDate(subtaskDay)) return setError("하위 할 일의 실행일을 확인해 주세요.");
        const prior = previousSubtasks.get(subtaskIds[index]);
        previousSubtasks.delete(subtaskIds[index]);
        subtasks.push({...prior, id: prior?.id ?? crypto.randomUUID(), title: subtaskTitle, day: subtaskDay,
          done: prior?.done ?? false});
      }
      const editedTask = {
        ...existing, id, title, subtasks, done: existing?.done ?? false,
        day: taskDay, due, reminderDays, goal: fields.get("goal"),
        inbox: existing?.inbox === true && !taskDay && !due && !taskProjectId && !subtasks.some((item) => item.day)
          ? true : undefined,
        category: fields.get("category"), minutes: Number(fields.get("minutes")) || 0, projectId: taskProjectId, showOnSchedule,
        hiddenFromSchedule: keepHidden || undefined,
      };
      const wasPostponed = isPlannerDate(existing?.day) && !existing.done &&
        isPlannerDate(taskDay) && taskDay > existing.day;
      const task = wasPostponed ? recordPostponement(editedTask, today) : editedTask;
      setData((current) => {
        let updatedRoutines = current.routines;
        if (changesRepeat && routine) {
          const end = newRoutineId && taskDay < existing.routineDate ? taskDay : existing.routineDate;
          updatedRoutines = updatedRoutines.map((item) => item.id === routine.id ? {...item, end} : item);
        }
        if (!newRoutineId) return {...current, tasks: upsertTask(current.tasks, task), routines: updatedRoutines};
        const {title, day, due, goal, category, minutes, projectId, showOnSchedule, hiddenFromSchedule, reminderDays} = task;
        const template = {title, day, due, goal, category, minutes, projectId, showOnSchedule, hiddenFromSchedule, reminderDays,
          subtasks: task.subtasks.map((subtask) => ({...subtask, done: false}))};
        const newRoutine = {id: newRoutineId, seriesId: routine?.seriesId ?? routine?.id ?? newRoutineId,
          frequency, start: taskDay, template};
        // Saved changes belong to the same occurrence when its date still matches the new rule.
        const matchesNextRule = (key) => key !== taskDay && routineOccursOn(newRoutine, key);
        const carried = routine ? current.tasks.map((item) =>
          item.id !== task.id && item.routineId === routine.id && matchesNextRule(item.routineDate)
            ? {...item, routineId: newRoutineId} : item) : current.tasks;
        const skipped = (routine?.skipped ?? []).filter(matchesNextRule);
        return {
          ...current,
          tasks: upsertTask(carried, {...task, routineId: newRoutineId, routineDate: taskDay}),
          routines: [...updatedRoutines, {...newRoutine, skipped}],
        };
      });
      if (filter && filter !== task.category) setFilter("");
    } else if (form.kind === "goal") {
      const date = fields.get("date");
      if (form.id) {
        setData((current) => ({...current, goals: current.goals.map((goal) => goal.id === id ? {...goal, title, date} : goal)}));
      } else {
        const parent = fields.get("parent");
        const record = {id, title, parent, date, tone: goals.find((goal) => goal.id === parent)?.tone ?? "blue"};
        setData((current) => ({...current, goals: [...current.goals, record]}));
      }
    } else {
      const start = fields.get("start"), end = fields.get("end"), blockDay = fields.get("day");
      if (start >= end) return setError("종료 시각은 시작 시각보다 늦어야 합니다.");
      const block = {id, task: fields.get("task"), day: blockDay, start, end};
      const task = resolveTask(tasks, routines, block.task);
      if (task?.canceled) return setError("휴지통에서 복원한 뒤 시간을 배정할 수 있습니다.");
      if (!task) return setError("시간을 배정할 할 일을 찾을 수 없어요.");
      const onSchedule = isOnPersonalSchedule(task);
      const savedBlocks = onSchedule ? [] : blocks.filter((item) => item.task === task.id && item.id !== form.id);
      if (movedBlocksOverlap([...savedBlocks, block], activeBlocks)) {
        return setError("이 시간에 이미 배정된 일정이 있습니다.");
      }
      const scheduledTask = onSchedule ? task : {...task, showOnSchedule: Boolean(task.projectId), hiddenFromSchedule: undefined};
      setData((current) => ({
        ...current,
        tasks: upsertTask(current.tasks, scheduledTask.inbox ? {...scheduledTask, inbox: undefined} : scheduledTask),
        blocks: form.id ? current.blocks.map((item) => item.id === id ? block : item) : [...current.blocks, block],
      }));
      if (filter && task.category !== filter) setFilter("");
      selectDay(blockDay);
    }

    setForm(null);
  }

  function setTaskCanceled(id, canceled) {
    const task = tasks.find((item) => item.id === id);
    if (!canceled && task && isOnPersonalSchedule(task) && hasScheduleConflict(id)) {
      return setError("기존 시간 배정이 다른 일정과 겹칩니다. 겹치는 일정을 옮기거나 시간 배정을 삭제한 뒤 복원해 주세요.");
    }
    setData((current) => {
      const task = resolveTask(current.tasks, current.routines, id);
      return task ? {...current, tasks: upsertTask(current.tasks, {...task, canceled})} : current;
    });
    setError("");
    setNotice("");
    setForm(null);
  }

  function goalCard(goal, child = false) {
    const related = [...activeTasks, ...upcomingRoutines].filter((task) =>
      task.goal === goal.id || goals.some((item) => item.parent === goal.id && item.id === task.goal));
    const complete = related.filter((task) => task.done).length;
    return <article key={goal.id} className={"goal-card panel" + (child ? " child" : "")}>
      <span className="goal-icon" data-tone={goal.tone}><Icon name="target" size={21}/></span>
      <div className="goal-info"><h3>{goal.title}</h3>
        <p>{goal.date} · 할 일 {complete}/{related.length} 완료</p>
        {related.length > 0 && <>
          <progress className="goal-progress" aria-label={goal.title + " 할 일 진행률"} value={complete} max={related.length}/>
          <ul>{related.map((task) => <li key={task.id}><Icon name={task.done ? "check" : "task"} size={15}/>
            <button className="text-btn" onClick={() => open("task", {id: task.id})}>{task.title}</button></li>)}</ul>
        </>}
      </div>
      <div className="goal-actions">
        {!child && <button className="small-btn" onClick={() => open("goal", {parent: goal.id, date: goalEnd})}><Icon name="plus" size={15}/>하위 목표</button>}
        <ActionMenu label={goal.title + " 더보기"} items={[
          {label: "수정", icon: "edit", onSelect: () => open("goal", {id: goal.id})},
          {label: "삭제", icon: "trash", danger: true, onSelect: () => open("deleteGoal", {id: goal.id, title: goal.title})},
        ]}/>
      </div>
    </article>;
  }

  function openGoalPeriod(goal, period) {
    setGoalPeriod(period);
    setSelected(goal.date);
    selectView("year");
  }

  const renderRows = (items, key) => items.map((task) => {
    const routine = activeRoutineFor(routines, task);
    const taskProject = projects.find((item) => item.id === task.projectId);
    const inProject = Boolean(project);
    const inTaskList = mode === "all" || mode === "categories" || inProject;
    const onSchedule = isOnPersonalSchedule(task);
    return <TaskRow key={task.id} task={task} category={categoryFor(task)} today={today}
      showPlannedDate={inTaskList || mode === "completed"}
      hideScheduledSubtasks={mode === "day" || mode === "week"}
      selected={key || task.day || task.due || (inTaskList ? today : selected)}
      open={open} toggleTask={toggleTask} toggleSubtask={toggleSubtask} reorderSubtask={reorderSubtask}
      onTrash={() => setTaskCanceled(task.id, true)}
      project={taskProject} inProject={inProject}
      onSelectProject={taskProject ? () => selectProject(taskProject.id) : undefined}
      onToggleSchedule={taskProject ? () => toggleProjectSchedule(task) : undefined}
      routineFrequency={routine?.frequency}
      onStopRoutine={routine ? () => open("stopRoutine", {
        id: task.id, title: task.title, cutoffLabel: task.routineDate.slice(0, 4) + "년 " + compactDate(fromKey(task.routineDate)),
      }) : undefined}
      onMoveToday={onSchedule && !task.done && task.day !== today ? () => moveToday(task, key) : undefined}
      onPostpone={onSchedule && !task.done && (!task.day || task.day < tomorrow) ? () => postponeTask(task, key) : undefined}/>;
  });

  const renderScheduledSubtasks = (items) => items.map(({task, subtask}) =>
    <ScheduledSubtaskRow key={scheduledSubtaskKey(task, subtask)} task={task} subtask={subtask}
      onToggle={() => toggleSubtask(task.id, subtask.id)} onOpenTask={() => open("task", {id: task.id})}/>);

  function renderDayBoard(date, items, subtasks) {
    const key = dateKey(date);
    const boardItems = items ?? itemsFor(key);
    const boardSubtasks = subtasks ?? subtasksFor(key);
    const toTomorrow = key === today;
    const candidates = mode === "day" && (key === yesterday || toTomorrow)
      ? scheduleMoveCandidates(boardItems, boardSubtasks, toTomorrow ? tomorrow : today) : [];
    const moveAction = candidates.length ? {
      label: toTomorrow ? "내일로 미루기" : "미완료 항목 가져오기",
      icon: toTomorrow ? "calendar" : "restore",
      onSelect: () => open("moveItems", {sourceDay: key, destination: toTomorrow ? "tomorrow" : "today", candidates}),
    } : undefined;
    return <DayBoard key={key} date={date} hasItems={boardItems.length + boardSubtasks.length > 0}
      minutes={minutesFor(boardItems, key)} today={today} open={open} moveAction={moveAction}>
      {renderRows(boardItems, key)}{renderScheduledSubtasks(boardSubtasks)}
    </DayBoard>;
  }

  function renderCategoryFilter() {
    return categories.length > 0 && <label className="filter-line">카테고리 필터
      <select value={filter} onChange={(event) => selectCategory(event.target.value)}>
        <option value="">전체</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label>;
  }

  function renderJournalPlan(scope, key) {
    if (scope !== "daily" && scope !== "weekly") return null;
    const daily = scope === "daily";
    const days = daily ? [key] : Array.from({length: 7}, (_, index) => dateKey(shiftDate(fromKey(key), index)));
    const items = new Map();
    for (const dayKey of days) {
      for (const task of itemsFor(dayKey)) {
        if (!items.has(task.id)) items.set(task.id, {task, dayKey});
      }
    }
    const entries = [...items.values()];
    const label = daily ? "이날의 일정과 할 일" : "이 주의 할 일";
    const done = entries.filter(({task}) => task.done).length;
    return <details key={"plan-" + key} className="panel journal-references">
      <summary>{label}{categoryLabel ? " · " + categoryLabel : ""} ({done}/{entries.length} 완료)</summary>
      {renderCategoryFilter()}
      {entries.length > 0 ? <ul className="task-list">
        {entries.map(({task, dayKey}) => renderRows([task], dayKey))}
      </ul> : <p className="empty">이 기간에 계획된 할 일이 없습니다.</p>}
    </details>;
  }

  const title = {
    all: "캘린더",
    calendar: "캘린더",
    day: selected === today ? "오늘의 계획" : "일간 계획",
    week: "주간 계획",
    month: (month + 1) + "월 계획",
    year: "목표",
    categories: "카테고리",
    projects: "프로젝트",
    routines: "루틴",
    statistics: "통계",
    completed: "완료한 계획",
    trash: "휴지통",
  }[mode];
  const period = mode === "year" ? goalPeriod : mode === "calendar" ? "month" : mode;
  const dateLine = period === "day" ? year + "년 " + compactDate(day) + " " + WEEKDAYS[day.getDay()] + "요일" :
    period === "week" ? weekRange(week[0]) : period === "month" ? year + "년 " + (month + 1) + "월" : year + "년";
  const isPlan = ["day", "week", "month"].includes(mode);
  const isCalendar = mode === "calendar" || mode === "all";
  const hasDateNavigation = isPlan || mode === "year" || mode === "calendar";
  const addsTasks = mode === "day" || mode === "week" || mode === "all";
  const managesCategories = mode === "categories";
  const managesProjects = mode === "projects";
  const managesRoutines = mode === "routines";
  const routineSeries = managesRoutines ? listRoutineSeries(routines, tasks, today) : null;
  const projectTasks = project ? workspaceTasks.filter((task) => task.projectId === project.id) : [];
  const linkableTasks = form?.kind === "linkProjectTask" ? activeTasks.filter((task) => !task.projectId) : [];
  const matchesRoutineCategory = ({rule}) => !filter || rule.template.category === filter;
  const categoryLabel = categories.find((category) => category.id === filter)?.name;
  const editingTask = form?.kind === "task" ? resolveTask(tasks, routines, form.id) : undefined;
  const editorOccurrences = form?.kind === "block"
    ? routineTasksOn(routines, tasks, form.day ?? selected)
    : editingTask && !tasks.some((task) => task.id === editingTask.id) ? [editingTask] : [];
  return <div className="shell" data-theme={theme}>
    <header className="top">
      <button className="brand" onClick={() => selectView("day")} aria-label="계획해요 오늘 화면">
        <span className="brand-icon"><Icon name="logo" size={21}/></span><strong>계획해요</strong>
      </button>
      <span className="workspace-name">나의 플래너</span>
      <div className="top-actions">
        <QuickAdd onAdd={addInboxTask} onOpenInbox={openTaskInbox}/>
        <button className="small-btn today-btn" onClick={() => selectDay(today)}>오늘로 이동</button>
        <ReminderCenter tasks={tasks} routines={routines} today={today} onOpenTask={(id) => open("task", {id})}/>
        <button className="icon-btn outline" aria-label={theme === "dark" ? "라이트 테마" : "다크 테마"}
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "sun" : "moon"} size={19}/></button>
      </div>
    </header>
    <aside className="sidebar">
      <SidebarNav mode={isPlan ? "day" : isCalendar ? "calendar" : mode} onSelect={selectView}/>
      <nav className="sidebar-workspaces" aria-label="카테고리와 프로젝트">
        <button type="button" className="planner-nav-link" aria-current={managesCategories ? "page" : undefined}
          onClick={() => selectView("categories")}><Icon name="tag" size={19}/>카테고리</button>
        <button type="button" className="planner-nav-link" aria-current={managesProjects ? "page" : undefined}
          onClick={() => selectView("projects")}><Icon name="briefcase" size={19}/>프로젝트</button>
      </nav>
      <p className="device-label">이 브라우저에 저장됩니다.</p>
    </aside>
    <main className="page">
      {mode !== "review" && <div className="heading">
        <div>{hasDateNavigation && <p className="date-line">{dateLine}</p>}
          <h1 ref={workspaceHeading} tabIndex={managesCategories || managesProjects ? -1 : undefined}>{title}</h1></div>
        {(hasDateNavigation || addsTasks || managesRoutines || managesCategories || managesProjects) && <div className="heading-actions">
          {hasDateNavigation && <div className="stepper">
            <button className="icon-btn outline" aria-label="이전 기간" onClick={() => move(-1)}><Icon name="left" size={18}/></button>
            <button className="icon-btn outline" aria-label="다음 기간" onClick={() => move(1)}><Icon name="right" size={18}/></button>
          </div>}
          {managesRoutines && <button className="primary" aria-haspopup="dialog" onClick={() => open("routine", {day: today})}>
            <Icon name="plus" size={18}/>루틴 추가</button>}
          {managesCategories && <button type="button" className="primary" aria-haspopup="dialog" onClick={() => open("category")}>
            <Icon name="plus" size={18}/>카테고리 추가</button>}
          {managesProjects && (project ? <button type="button" className="small-btn project-back" onClick={() => selectView("projects")}>
            <Icon name="left" size={16}/>프로젝트 목록</button> :
            <button type="button" className="primary" aria-haspopup="dialog" onClick={() => open("project")}>
              <Icon name="plus" size={18}/>프로젝트 추가</button>)}
          {(hasDateNavigation || addsTasks) && <button className="primary" onClick={() => {
            if (mode === "year" || mode === "month") open("goal", {date: mode === "year" ? goalEnd : dateKey(monthLast)});
            else open("task", {category: filter, day: mode === "all" ? "" : selected});
          }}>
            <Icon name="plus" size={18}/>{mode === "year" || mode === "month" ? "목표 추가" : "할 일 추가"}</button>}
        </div>}
      </div>}
      {isCalendar && <PeriodSwitch label="캘린더 보기" options={[["calendar", "달력"], ["all", "할 일 목록"]]}
        value={mode} onSelect={selectView}/>}
      {isPlan && <PeriodSwitch label="계획 기간" options={planPeriods} value={mode} onSelect={setMode}/>}
      {mode === "year" && <PeriodSwitch label="목표 기간" options={goalPeriods} value={goalPeriod} onSelect={setGoalPeriod}/>}
      {!managesCategories && (!managesProjects || project) && mode !== "year" && mode !== "review" && renderCategoryFilter()}
      {!form && mode !== "trash" && error && <p className="planner-action-feedback form-error" role="alert">{error}</p>}
      {!form && notice && <p className="planner-action-feedback" role="status">{notice}</p>}

      {mode === "all" && <AllTasks tasks={[...visibleTasks, ...upcomingRoutines.filter((task) => !filter || task.category === filter)]}
        today={today} renderRows={renderRows} focusInbox={focusInbox}
        scheduledTaskIds={new Set(blocks.map((block) => block.task))}/>}

      {mode === "calendar" && <div className="calendar-workspace">
        <MonthGrid monthCells={monthCells} today={today} month={month} itemsFor={monthItemsFor}
          selected={selected} selectDay={setSelected} categoryFor={categoryFor}/>
        {renderDayBoard(day, itemsFor(selected), subtasksFor(selected))}
      </div>}

      {managesCategories && <CategoryWorkspace categories={categories} tasks={workspaceTasks} renderRows={renderRows}
        onEditCategory={(id) => open("category", {id})}
        onDeleteCategory={(id) => {
          const category = categories.find((item) => item.id === id);
          if (category) open("deleteCategory", {id, title: category.name});
        }}
        onAddTask={(category) => open("task", {category, day: ""})}/>}

      {managesProjects && !project && <ProjectList projects={projects} tasks={workspaceTasks} onOpenProject={selectProject}/>}
      {project && <ProjectWorkspace key={project.id} project={project}
        tasks={projectTasks} categoryFilter={filter} renderRows={renderRows}
        onEditProject={() => open("project", {id: project.id, title: project.title, description: project.description})}
        onDeleteProject={() => open("deleteProject", {id: project.id, title: project.title})}
        onAddTask={() => open("task", {projectId: project.id, day: ""})}
        onLinkTask={() => open("linkProjectTask", {projectId: project.id})}
        onAddReview={() => open("projectReview", {projectId: project.id, day: today})}
        onEditReview={(review) => open("projectReview", {...review, projectId: project.id})}
        onDeleteReview={({id, title}) => open("deleteProjectReview", {id, title, projectId: project.id})}/>}

      {routineSeries && <RoutineManager active={routineSeries.active.filter(matchesRoutineCategory)}
        ended={routineSeries.ended.filter(matchesRoutineCategory)} today={today} categoryFor={categoryFor}
        onEdit={({rule, editDate}) => open("routine", {
          id: rule.id, title: rule.template.title, category: rule.template.category ?? "",
          frequency: rule.frequency, day: editDate, minDay: today,
        })}
        onStop={({rule}) => open("stopRoutineSeries", {
          id: rule.id, title: rule.template.title, cutoff: today,
          cutoffLabel: today.slice(0, 4) + "년 " + compactDate(fromKey(today)),
        })}/>}

      {mode === "completed" && <CompletedPlans tasks={visibleTasks} renderRows={renderRows}/>}
      {mode === "statistics" && <Statistics tasks={scheduleTasks} blocks={filteredBlocks} today={today}
        categories={categories} routines={routines} onOpenDay={selectDay} categoryFor={categoryFor}
        onOpenTask={(id) => open("task", {id})}/>}

      {mode === "trash" && <Trash key={filter} tasks={filter ? trashedTasks.filter((task) => task.category === filter) : trashedTasks} today={today}
        filtered={Boolean(filter)} categoryFor={categoryFor} error={form ? "" : error}
        onRestore={(id) => setTaskCanceled(id, false)} onDelete={(task) => open("deleteTask", {
          id: task.id, title: task.title, isRoutine: Boolean(activeRoutineFor(routines, task)),
        })} onDeleteMany={(selectedTasks) => open("deleteTasks", {
          ids: selectedTasks.map((task) => task.id),
          isRoutine: selectedTasks.some((task) => activeRoutineFor(routines, task)),
        })}/>}

      {mode === "day" && <>
        {linkedGoal && <section className="goal-path panel" aria-label="연결된 목표">
          <span className="path-name"><Icon name="target" size={18}/>목표 경로</span>
          {parentGoal && <><button className="path-item" onClick={() => openGoalPeriod(parentGoal, "year")}>
            <small>상위 목표</small><strong>{parentGoal.title}</strong></button><Icon name="right" size={17}/></>}
          <button className="path-item" onClick={() => openGoalPeriod(linkedGoal, parentGoal ? "month" : "year")}>
            <small>{parentGoal ? "하위 목표" : "목표"}</small><strong>{linkedGoal.title}</strong></button><Icon name="right" size={17}/>
          <button className="path-item path-active" onClick={() => open("task", {id: preferredTask.id})}>
            <small>{selected === today ? "오늘 할 일" : "연결된 할 일"}</small><strong>{preferredTask.title}</strong></button>
        </section>}
        <div className="day-toolbar">
          <div className="week-strip" aria-label="선택한 주의 날짜">
            {week.map((date) => {
              const key = dateKey(date);
              return <button key={key} aria-pressed={key === selected} aria-current={key === today ? "date" : undefined}
                onClick={() => setSelected(key)}><span>{WEEKDAYS[date.getDay()]}</span><strong>{date.getDate()}</strong></button>;
            })}
          </div>
          <div className="day-summary"><span><Icon name="clock" size={16}/>예정 <b>{duration(plannedMinutes)}</b></span>
            <span><Icon name="check" size={16}/>완료 <b>{completedToday}/{dayItemCount}</b></span>
            <button type="button" className="small-btn" onClick={() => setMode("review")}><Icon name="journal" size={16}/>일기 쓰기</button>
          </div>
        </div>
        <div className="dashboard">
          <div className="dashboard-days">
            {renderDayBoard(day, dayItems, daySubtasks)}
            <div className="dashboard-adjacent">
              {renderDayBoard(previousDay)}
              {renderDayBoard(nextDay)}
            </div>
          </div>
          <Timeline key={selected} blocks={dayBlocks} tasks={activeTasks} categoryFor={categoryFor} open={open} selected={selected} today={today}/>
        </div>
      </>}

      {mode === "week" && <div className="weekly-board">{week.map((date) => renderDayBoard(date))}</div>}

      {mode === "month" && <>
        <MonthGrid monthCells={monthCells} today={today} month={month} itemsFor={monthItemsFor} selectDay={selectDay} categoryFor={categoryFor}/>
        <section className="goals"><h2>이달 목표</h2>{monthGoals.length ? monthGoals.map((goal) => goalCard(goal, true)) :
          <p className="empty">이달에 등록된 목표가 없습니다.</p>}</section>
      </>}
      {mode === "year" && <section className="goals annual" aria-label="선택한 기간의 목표">
        {periodGoals.length ? periodGoals.filter((goal) => !periodGoals.some((parent) => parent.id === goal.parent)).map((goal) =>
          <div className="goal-group" key={goal.id}>{goalCard(goal, Boolean(goal.parent))}
            {periodGoals.filter((item) => item.parent === goal.id).map((item) => goalCard(item, true))}
          </div>) : <p className="empty">이 기간에 등록된 목표가 없습니다.</p>}
      </section>}

      {mode === "review" && <Journal today={today} initialDate={selected} journal={journal}
        drafts={journalDrafts} onDraftChange={changeJournalDraft} onSave={saveJournalEntry} renderPlanContext={renderJournalPlan}/>}
    </main>
    {form && <Editor form={{...form, category: form.category ?? filter,
      routineFrequency: activeRoutineFor(routines, editingTask)?.frequency}}
      tasks={[...activeTasks, ...editorOccurrences]} goals={goals} categories={categories} projects={projects} linkableTasks={linkableTasks}
      selected={selected} mode={mode} monthEnd={dateKey(monthLast)} year={year} onSubmit={submit}
      onClose={closeEditor} onCreateCategory={createCategory} error={error}/>}
  </div>;
}

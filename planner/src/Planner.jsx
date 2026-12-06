import { useEffect, useState } from "react";
import ActionMenu from "./action-menu";
import Editor from "./editor";
import Icon from "./icons";
import Journal from "./journal";
import RoutineManager from "./routine-manager";
import SidebarNav from "./sidebar-nav";
import Statistics from "./statistics";
import { AllTasks, CompletedPlans, DayBoard, MonthGrid, TaskRow, Timeline, Trash } from "./planner-views";
import {
  CATEGORY_TONES, STORAGE_KEY, WEEKDAYS, categoryIcon, compactDate, dateKey, deleteTrashedTasks, duration,
  examplePlan, fromKey, minutesAt, readPlan, shiftDate, weekRange, weekStart,
} from "./planner-data";
import {
  endRoutineSeries, isPlannerDate, isRoutineFrequency, listRoutineSeries, nextRoutineTasks,
  resolveTask, routineOccursOn, routineTasksOn, saveRoutineSettings, stopRoutine,
} from "./routine-data";

function blocksOverlap(first, second) {
  return first.day === second.day && first.start < second.end && first.end > second.start;
}

function movedBlocksOverlap(moved, active) {
  const movingIds = new Set(moved.map((block) => block.id));
  return moved.some((block, index) =>
    active.some((other) => !movingIds.has(other.id) && blocksOverlap(block, other)) ||
    moved.slice(0, index).some((other) => blocksOverlap(block, other)));
}

function todayTimeError(moved, active) {
  if (moved.some(({start, end}) => !start || !end || start >= end)) {
    return "종료 시각은 시작 시각보다 늦어야 해요.";
  }
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (moved.some(({start}) => minutesAt(start) < nowMinutes)) {
    return "이미 지난 시간이 있어요. 오늘 가능한 시간을 골라 주세요.";
  }
  if (movedBlocksOverlap(moved, active)) {
    return "오늘 다른 시간 배정과 겹쳐요. 겹치지 않는 시간을 골라 주세요.";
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
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { tasks, goals, blocks, categories, journal, routines } = data;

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
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", syncToday);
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

  const day = fromKey(selected);
  const year = day.getFullYear();
  const month = day.getMonth();
  const monthStart = new Date(year, month, 1, 12);
  const monthLast = new Date(year, month + 1, 0, 12);
  const week = Array.from({length: 7}, (_, index) => shiftDate(weekStart(day), index));
  const monthCells = Array.from({length: Math.ceil((monthStart.getDay() + monthLast.getDate()) / 7) * 7},
    (_, index) => shiftDate(monthStart, index - monthStart.getDay()));
  const nextDay = shiftDate(day, 1);
  const nextKey = dateKey(nextDay);
  const tomorrow = dateKey(shiftDate(fromKey(today), 1));
  const activeTasks = tasks.filter((task) => !task.canceled);
  const upcomingRoutines = mode === "all" || mode === "year" ? nextRoutineTasks(routines, tasks, today) : [];
  const trashedTasks = tasks.filter((task) => task.canceled);
  const trashedIds = new Set(trashedTasks.map((task) => task.id));
  const visibleTasks = filter ? activeTasks.filter((task) => task.category === filter) : activeTasks;
  const activeBlocks = blocks.filter((block) => !trashedIds.has(block.task));
  const filteredBlocks = filter ? activeBlocks.filter((block) => visibleTasks.some((task) => task.id === block.task)) : activeBlocks;
  const dayBlocks = filteredBlocks.filter((block) => block.day === selected)
    .sort((a, b) => a.start.localeCompare(b.start));
  const monthGoals = goals.filter((goal) => goal.date.startsWith(selected.slice(0, 7)));
  const roots = goals.filter((goal) => !goal.parent && goal.date.startsWith(String(year)));

  function categoryFor(task) {
    return categories.find((category) => category.id === task?.category);
  }

  function itemsFor(key, includeInbox = false) {
    const scheduledIds = new Set(filteredBlocks.filter((block) => block.day === key).map((block) => block.task));
    const saved = visibleTasks.filter((task) => task.day === key || task.due === key || scheduledIds.has(task.id) ||
      (includeInbox && key === today && (
        (!task.day && !task.due && !activeBlocks.some((block) => block.task === task.id)) ||
        (!task.done && task.due && task.due < today)
      )));
    return [...saved, ...routineTasksOn(routines, tasks, key).filter((task) => !filter || task.category === filter)];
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
  const nextItems = itemsFor(nextKey);
  const preferredTask = dayItems.find((task) => task.goal && !task.done) ?? dayItems.find((task) => task.goal);
  const linkedGoal = goals.find((goal) => goal.id === preferredTask?.goal);
  const parentGoal = goals.find((goal) => goal.id === linkedGoal?.parent);
  const completedToday = dayItems.filter((task) => task.done).length;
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

  function selectView(view) {
    setError("");
    setNotice("");
    if (view === "day" || (view === "review" && mode !== "review")) setSelected(today);
    setMode(view);
  }

  function saveJournalEntry(scope, key, value) {
    setData((current) => {
      const entries = {...current.journal[scope]};
      if (value === "") delete entries[key];
      else entries[key] = value;
      return {...current, journal: {...current.journal, [scope]: entries}};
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
    if (mode === "year") {
      setSelected(dateKey(new Date(year + step, month, 1, 12)));
    } else if (mode === "month") {
      setSelected(dateKey(new Date(year, month + step, 1, 12)));
    } else {
      setSelected(dateKey(shiftDate(day, mode === "day" ? step : step * 7)));
    }
  }

  function changeTask(id, update) {
    setData((current) => {
      const task = resolveTask(current.tasks, current.routines, id);
      if (!task || task.canceled) return current;
      return {...current, tasks: upsertTask(current.tasks, update(task))};
    });
  }

  function toggleTask(id) {
    changeTask(id, (task) => ({...task, done: !task.done}));
  }

  function toggleSubtask(taskId, subtaskId) {
    changeTask(taskId, (task) => ({...task, subtasks: task.subtasks.map((subtask) =>
      subtask.id === subtaskId ? {...subtask, done: !subtask.done} : subtask)}));
  }

  function blocksForTaskMove(id, source, destination) {
    if (source === destination) return [];
    return activeBlocks.filter((block) => block.task === id && block.day === source)
      .map((block) => ({...block, day: destination}));
  }

  function moveTaskDate(id, destination, movedBlocks, postponedOn) {
    const movedById = new Map(movedBlocks.map((block) => [block.id, block]));
    setData((current) => {
      const task = resolveTask(current.tasks, current.routines, id);
      if (!task || task.done || task.canceled || task.day === destination) return current;
      const movedTask = {...task, day: destination};
      return {...current, tasks: upsertTask(current.tasks, postponedOn ? recordPostponement(movedTask, postponedOn) : movedTask),
        blocks: current.blocks.map((block) => movedById.get(block.id) ?? block)};
    });
  }

  function finishMoveToToday(task, movedBlocks) {
    moveTaskDate(task.id, today, movedBlocks);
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
    const message = todayTimeError(movedBlocks, activeBlocks);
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
    moveTaskDate(task.id, tomorrow, movedBlocks, today);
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
      const message = todayTimeError(movedBlocks, activeBlocks);
      if (message) return setError(message);
      finishMoveToToday(task, movedBlocks);
      return;
    }
    if (form.kind === "deleteTask" || form.kind === "deleteTasks") {
      const ids = form.kind === "deleteTask" ? [form.id] : form.ids;
      setData((current) => deleteTrashedTasks(current, ids));
      closeEditor();
      return;
    }
    if (form.kind === "deleteCategory") {
      const id = form.id;
      setData((current) => ({
        ...current,
        categories: current.categories.filter((category) => category.id !== id),
        tasks: current.tasks.map((task) => task.category === id ? {...task, category: ""} : task),
        routines: current.routines.map((routine) => routine.template.category === id
          ? {...routine, template: {...routine.template, category: ""}} : routine),
      }));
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
      const frequency = String(fields.get("repeat") ?? "");
      const taskDay = fields.get("day");
      if (frequency && !isRoutineFrequency(frequency)) return setError("반복 주기를 선택해 주세요.");
      if (frequency && !isPlannerDate(taskDay)) return setError("반복 할 일의 실행 예정일을 입력해 주세요.");
      const routine = activeRoutineFor(routines, existing);
      const changesRepeat = (routine?.frequency ?? "") !== frequency;
      const newRoutineId = changesRepeat && frequency ? crypto.randomUUID() : "";
      const previousSubtasks = [...(existing?.subtasks ?? [])];
      const subtasks = String(fields.get("subtasks") ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
        .map((line) => {
          const index = previousSubtasks.findIndex((item) => item.title === line);
          if (index !== -1) return previousSubtasks.splice(index, 1)[0];
          return {id: crypto.randomUUID(), title: line, done: false};
        });
      const editedTask = {
        ...existing, id, title, subtasks, done: existing?.done ?? false,
        day: taskDay, due: fields.get("due"), goal: fields.get("goal"),
        category: fields.get("category"), minutes: Number(fields.get("minutes")) || 0,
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
        const {title, day, due, goal, category, minutes} = task;
        const template = {title, day, due, goal, category, minutes,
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
      if (activeBlocks.some((item) => item.id !== form.id && blocksOverlap(item, block))) {
        return setError("이 시간에 이미 배정된 일정이 있습니다.");
      }
      setData((current) => ({
        ...current,
        tasks: current.tasks.some((item) => item.id === task.id) ? current.tasks : [...current.tasks, task],
        blocks: form.id ? current.blocks.map((item) => item.id === id ? block : item) : [...current.blocks, block],
      }));
      if (filter && task.category !== filter) setFilter("");
      selectDay(blockDay);
    }

    setForm(null);
  }

  function setTaskCanceled(id, canceled) {
    if (!canceled && blocks.some((block) => block.task === id &&
      activeBlocks.some((active) => blocksOverlap(block, active)))) {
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
        {!child && <button className="small-btn" onClick={() => open("goal", {parent: goal.id})}><Icon name="plus" size={15}/>하위 목표</button>}
        <ActionMenu label={goal.title + " 더보기"} items={[
          {label: "수정", icon: "edit", onSelect: () => open("goal", {id: goal.id})},
          {label: "삭제", icon: "trash", danger: true, onSelect: () => open("deleteGoal", {id: goal.id, title: goal.title})},
        ]}/>
      </div>
    </article>;
  }

  const renderRows = (items, key) => items.map((task) => {
    const routine = activeRoutineFor(routines, task);
    return <TaskRow key={task.id} task={task} category={categoryFor(task)} today={today}
      showPlannedDate={mode === "all" || mode === "completed" || Boolean(key && task.due && task.day !== key)}
      selected={key || task.day || task.due || (mode === "all" ? today : selected)}
      open={open} toggleTask={toggleTask} toggleSubtask={toggleSubtask} onTrash={() => setTaskCanceled(task.id, true)}
      routineFrequency={routine?.frequency}
      onStopRoutine={routine ? () => open("stopRoutine", {
        id: task.id, title: task.title, cutoffLabel: task.routineDate.slice(0, 4) + "년 " + compactDate(fromKey(task.routineDate)),
      }) : undefined}
      onMoveToday={!task.done && task.day !== today ? () => moveToday(task, key) : undefined}
      onPostpone={!task.done && (!task.day || task.day < tomorrow) ? () => postponeTask(task, key) : undefined}/>;
  });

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
      {entries.length > 0 ? <ul className="task-list">
        {entries.map(({task, dayKey}) => renderRows([task], dayKey))}
      </ul> : <p className="empty">이 기간에 계획된 할 일이 없습니다.</p>}
    </details>;
  }

  const title = {
    all: "모든 할 일",
    day: selected === today ? "오늘의 계획" : "일간 계획",
    week: "주간 계획",
    month: (month + 1) + "월 계획",
    year: "연간 목표",
    routines: "루틴",
    statistics: "통계",
    completed: "완료한 계획",
    trash: "휴지통",
  }[mode];
  const dateLine = mode === "day" ? year + "년 " + compactDate(day) + " " + WEEKDAYS[day.getDay()] + "요일" :
    mode === "week" ? weekRange(week[0]) : year + "년";
  const hasDateNavigation = ["day", "week", "month", "year"].includes(mode);
  const addsTasks = mode === "day" || mode === "week" || mode === "all";
  const managesRoutines = mode === "routines";
  const routineSeries = managesRoutines ? listRoutineSeries(routines, tasks, today) : null;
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
        <button className="small-btn today-btn" onClick={() => selectDay(today)}>오늘로 이동</button>
        <button className="icon-btn outline" aria-label={theme === "dark" ? "라이트 테마" : "다크 테마"}
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "sun" : "moon"} size={19}/></button>
      </div>
    </header>
    <aside className="sidebar">
      <SidebarNav mode={mode} onSelect={selectView}/>
      <section className="sidebar-categories" aria-labelledby="planner-categories-title">
        <div className="category-header">
          <h2 className="nav-label" id="planner-categories-title">카테고리</h2>
          <button type="button" className="icon-btn category-add" aria-label="카테고리 추가" aria-haspopup="dialog"
            title="카테고리 추가" onClick={() => open("category")}>
            <Icon name="plus" size={18}/>
          </button>
        </div>
        <div className="categories">
          <button aria-pressed={filter === ""} onClick={() => selectCategory("")}><Icon name="tag" size={17}/>전체</button>
          {categories.map((category) => <div key={category.id} className="category-row">
            <button aria-pressed={filter === category.id} onClick={() => selectCategory(filter === category.id ? "" : category.id)}>
              <span className="category-icon" data-tone={category.tone}><Icon name={categoryIcon(category.icon)} size={15}/></span>{category.name}
            </button>
            <ActionMenu label={category.name + " 카테고리 더보기"} items={[
              {label: "수정", icon: "edit", onSelect: () => open("category", {id: category.id})},
              {label: "삭제", icon: "trash", danger: true,
                onSelect: () => open("deleteCategory", {id: category.id, title: category.name})},
            ]}/>
          </div>)}
        </div>
      </section>
      <p className="device-label">이 브라우저에 저장됩니다.</p>
    </aside>
    <main className="page">
      {mode !== "review" && <div className="heading">
        <div>{hasDateNavigation && <p className="date-line">{dateLine}</p>}<h1>{title}</h1></div>
        {(hasDateNavigation || addsTasks || managesRoutines) && <div className="heading-actions">
          {hasDateNavigation && <div className="stepper">
            <button className="icon-btn outline" aria-label="이전 기간" onClick={() => move(-1)}><Icon name="left" size={18}/></button>
            <button className="icon-btn outline" aria-label="다음 기간" onClick={() => move(1)}><Icon name="right" size={18}/></button>
          </div>}
          {managesRoutines ?
            <button className="primary" aria-haspopup="dialog" onClick={() => open("routine", {day: today})}>
              <Icon name="plus" size={18}/>루틴 추가</button> :
            <button className="primary" onClick={() => open(addsTasks ? "task" : "goal", {
              category: filter, day: mode === "all" ? "" : undefined,
            })}>
              <Icon name="plus" size={18}/>{addsTasks ? "할 일 추가" : "목표 추가"}</button>}
        </div>}
      </div>}
      {categoryLabel && mode !== "year" && mode !== "review" && <div className="filter-line">카테고리 <span className="tag" data-tone={categories.find((category) => category.id === filter)?.tone}>{categoryLabel}</span>
        <button className="text-btn" onClick={() => selectCategory("")}>필터 해제</button></div>}
      {!form && mode !== "trash" && error && <p className="planner-action-feedback form-error" role="alert">{error}</p>}
      {!form && notice && <p className="planner-action-feedback" role="status">{notice}</p>}

      {mode === "all" && <AllTasks tasks={[...visibleTasks, ...upcomingRoutines.filter((task) => !filter || task.category === filter)]}
        today={today} renderRows={renderRows}/>}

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
      {mode === "statistics" && <Statistics tasks={visibleTasks} blocks={filteredBlocks} today={today}
        categories={categories} routines={routines} onOpenDay={selectDay} categoryFor={categoryFor}
        onOpenTask={(id) => open("task", {id})}/>}

      {mode === "trash" && <Trash key={filter} tasks={filter ? trashedTasks.filter((task) => task.category === filter) : trashedTasks}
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
          {parentGoal && <><button className="path-item" onClick={() => {setSelected(parentGoal.date); setMode("year");}}>
            <small>상위 목표</small><strong>{parentGoal.title}</strong></button><Icon name="right" size={17}/></>}
          <button className="path-item" onClick={() => {setSelected(linkedGoal.date); setMode(parentGoal ? "month" : "year");}}>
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
            <span><Icon name="check" size={16}/>완료 <b>{completedToday}/{dayItems.length}</b></span>
            <button type="button" className="small-btn" onClick={() => setMode("review")}><Icon name="journal" size={16}/>일기 쓰기</button>
          </div>
        </div>
        <div className="dashboard">
          <DayBoard date={day} items={dayItems} minutes={plannedMinutes} today={today} tomorrow={tomorrow} open={open}>{renderRows(dayItems, selected)}</DayBoard>
          <DayBoard date={nextDay} items={nextItems} minutes={minutesFor(nextItems, nextKey)} today={today} tomorrow={tomorrow} open={open}>
            {renderRows(nextItems, nextKey)}</DayBoard>
          <Timeline key={selected} blocks={dayBlocks} tasks={activeTasks} categoryFor={categoryFor} open={open} selected={selected} today={today}/>
        </div>
      </>}

      {mode === "week" && <div className="weekly-board">{week.map((date) => {
        const key = dateKey(date), items = itemsFor(key);
        return <DayBoard key={key} date={date} items={items} minutes={minutesFor(items, key)} today={today} tomorrow={tomorrow} open={open}>{renderRows(items, key)}</DayBoard>;
      })}</div>}

      {mode === "month" && <>
        <MonthGrid monthCells={monthCells} today={today} month={month} itemsFor={itemsFor} selectDay={selectDay} categoryFor={categoryFor}/>
        <section className="goals"><h2>이달 목표</h2>{monthGoals.length ? monthGoals.map((goal) => goalCard(goal, true)) :
          <p className="empty">이달에 등록된 목표가 없습니다.</p>}</section>
      </>}
      {mode === "year" && <section className="goals annual">{roots.length ? roots.map((goal) =>
        <div className="goal-group" key={goal.id}>{goalCard(goal)}{goals.filter((item) => item.parent === goal.id).map((item) => goalCard(item, true))}</div>) :
        <p className="empty">올해 등록된 목표가 없습니다.</p>}</section>}

      {mode === "review" && <Journal today={today} initialDate={selected} journal={journal}
        onChange={saveJournalEntry} renderPlanContext={renderJournalPlan}/>}
    </main>
    {form && <Editor form={{...form, category: form.category ?? filter, routineFrequency: activeRoutineFor(routines, editingTask)?.frequency}}
      tasks={[...activeTasks, ...editorOccurrences]} goals={goals} categories={categories}
      selected={selected} mode={mode} monthEnd={dateKey(monthLast)} year={year} onSubmit={submit}
      onClose={closeEditor} onCreateCategory={createCategory} error={error}/>}
  </div>;
}

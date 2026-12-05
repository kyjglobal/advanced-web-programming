import { useEffect, useState } from "react";
import Editor from "./editor";
import Icon from "./icons";
import { DayBoard, MonthGrid, TaskRow, Timeline, Trash } from "./planner-views";
import {
  CATEGORY_TONES, STORAGE_KEY, WEEKDAYS, compactDate, dateKey, duration,
  examplePlan, fromKey, minutesAt, readPlan, shiftDate, weekStart,
} from "./planner-data";

const views = [
  ["day", "sun", "일간 계획"],
  ["week", "week", "주간 계획"],
  ["month", "calendar", "월간 계획"],
  ["year", "target", "연간 목표"],
  ["review", "review", "주간 회고"],
];

function blocksOverlap(first, second) {
  return first.day === second.day && first.start < second.end && first.end > second.start;
}

function categoryNameTaken(categories, name, exceptId) {
  const normalized = name.toLocaleLowerCase();
  return categories.some((category) => category.id !== exceptId && category.name.toLocaleLowerCase() === normalized);
}

export default function Planner() {
  const [today] = useState(() => dateKey(new Date()));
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
  const { tasks, goals, blocks, categories, reviews } = data;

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
  const weekKey = dateKey(week[0]);
  const monthCells = Array.from({length: Math.ceil((monthStart.getDay() + monthLast.getDate()) / 7) * 7},
    (_, index) => shiftDate(monthStart, index - monthStart.getDay()));
  const nextDay = shiftDate(day, 1);
  const nextKey = dateKey(nextDay);
  const tomorrow = dateKey(shiftDate(fromKey(today), 1));
  const activeTasks = tasks.filter((task) => !task.canceled);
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
    return visibleTasks.filter((task) => task.day === key || task.due === key || scheduledIds.has(task.id) ||
      (includeInbox && key === today && (
        (!task.day && !task.due && !activeBlocks.some((block) => block.task === task.id)) ||
        (!task.done && task.due && task.due < today)
      )));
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
  const weekTaskIds = mode === "review" ? new Set(week.flatMap((date) => itemsFor(dateKey(date)).map((task) => task.id))) : null;
  const weekTasks = weekTaskIds ? visibleTasks.filter((task) => weekTaskIds.has(task.id)) : [];
  const completedToday = dayItems.filter((task) => task.done).length;
  const plannedMinutes = minutesFor(dayItems, selected);

  function open(kind, fields = {}) {
    setError("");
    setForm({kind, ...fields});
  }

  function closeEditor() {
    setForm(null);
    setError("");
  }

  function selectDay(key) {
    setSelected(key);
    setMode("day");
  }

  function selectView(view) {
    setError("");
    if (view === "day") setSelected(today);
    setMode(view);
  }

  function selectCategory(id) {
    setFilter(id);
    setError("");
  }

  function move(step) {
    if (mode === "year") {
      setSelected(dateKey(new Date(year + step, month, 1, 12)));
    } else if (mode === "month") {
      setSelected(dateKey(new Date(year, month + step, 1, 12)));
    } else {
      setSelected(dateKey(shiftDate(day, mode === "day" ? step : step * 7)));
    }
  }

  function toggleTask(id) {
    setData((current) => ({...current, tasks: current.tasks.map((task) =>
      task.id === id && !task.canceled ? {...task, done: !task.done} : task)}));
  }

  function toggleSubtask(taskId, subtaskId) {
    setData((current) => ({...current, tasks: current.tasks.map((task) =>
      task.id !== taskId || task.canceled ? task : {...task, subtasks: task.subtasks.map((subtask) =>
        subtask.id === subtaskId ? {...subtask, done: !subtask.done} : subtask)})}));
  }

  function createCategory(value, tone) {
    const name = value.trim();
    if (!name || !CATEGORY_TONES.includes(tone) || categoryNameTaken(categories, name)) return "";
    const id = crypto.randomUUID();
    setData((current) => ({...current, categories: [...current.categories, { id, name, tone, icon: "tag" }]}));
    return id;
  }

  function submit(event) {
    event.preventDefault();
    if (form.kind === "deleteTask") {
      const id = form.id;
      setData((current) => {
        if (!current.tasks.some((task) => task.id === id && task.canceled)) return current;
        return {
          ...current,
          tasks: current.tasks.filter((task) => task.id !== id),
          blocks: current.blocks.filter((block) => block.task !== id),
        };
      });
      setForm(null);
      return;
    }
    if (form.kind === "deleteCategory") {
      const id = form.id;
      setData((current) => ({
        ...current,
        categories: current.categories.filter((category) => category.id !== id),
        tasks: current.tasks.map((task) => task.category === id ? {...task, category: ""} : task),
      }));
      setFilter((current) => current === id ? "" : current);
      closeEditor();
      return;
    }
    const fields = new FormData(event.currentTarget);
    const id = form.id ?? crypto.randomUUID();
    const title = String(fields.get("title") ?? "").trim();
    if (form.kind === "category") {
      const tone = fields.get("tone");
      if (!title) return setError("카테고리 이름을 입력해 주세요.");
      if (categoryNameTaken(categories, title, id)) return setError("이미 사용 중인 이름입니다.");
      if (!CATEGORY_TONES.includes(tone)) return setError("카테고리 색상을 선택해 주세요.");
      setData((current) => ({...current, categories: current.categories.map((category) =>
        category.id === id ? {...category, name: title, tone} : category)}));
      closeEditor();
      return;
    }
    if (form.kind !== "block" && !title) return setError("이름을 입력해 주세요.");

    if (form.kind === "task") {
      const existing = tasks.find((task) => task.id === form.id);
      const previousSubtasks = [...(existing?.subtasks ?? [])];
      const subtasks = String(fields.get("subtasks") ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
        .map((line) => {
          const index = previousSubtasks.findIndex((item) => item.title === line);
          if (index !== -1) return previousSubtasks.splice(index, 1)[0];
          return {id: crypto.randomUUID(), title: line, done: false};
        });
      const task = {
        ...existing, id, title, subtasks, done: existing?.done ?? false,
        day: fields.get("day"), due: fields.get("due"), goal: fields.get("goal"),
        category: fields.get("category"), minutes: Number(fields.get("minutes")) || 0,
      };
      setData((current) => ({...current, tasks: existing ? current.tasks.map((item) => item.id === id ? task : item) : [...current.tasks, task]}));
      if (filter && filter !== task.category) setFilter("");
    } else if (form.kind === "goal") {
      const parent = fields.get("parent");
      const record = {id, title, parent, date: fields.get("date"), tone: goals.find((goal) => goal.id === parent)?.tone ?? "blue"};
      setData((current) => ({...current, goals: [...current.goals, record]}));
    } else {
      const start = fields.get("start"), end = fields.get("end"), blockDay = fields.get("day");
      if (start >= end) return setError("종료 시각은 시작 시각보다 늦어야 합니다.");
      const block = {id, task: fields.get("task"), day: blockDay, start, end};
      if (trashedIds.has(block.task)) return setError("휴지통에서 복원한 뒤 시간을 배정할 수 있습니다.");
      if (activeBlocks.some((item) => item.id !== form.id && blocksOverlap(item, block))) {
        return setError("이 시간에 이미 배정된 일정이 있습니다.");
      }
      setData((current) => ({...current, blocks: form.id ?
        current.blocks.map((item) => item.id === id ? block : item) : [...current.blocks, block]}));
      if (filter && tasks.find((task) => task.id === block.task)?.category !== filter) setFilter("");
      selectDay(blockDay);
    }

    setForm(null);
  }

  function removeBlock(id) {
    setData((current) => ({...current, blocks: current.blocks.filter((block) => block.id !== id)}));
    setForm(null);
  }

  function setTaskCanceled(id, canceled) {
    if (!canceled && blocks.some((block) => block.task === id &&
      activeBlocks.some((active) => blocksOverlap(block, active)))) {
      return setError("기존 시간 배정이 다른 일정과 겹칩니다. 겹치는 일정을 옮기거나 시간 배정을 삭제한 뒤 복원해 주세요.");
    }
    setData((current) => ({...current, tasks: current.tasks.map((task) =>
      task.id === id ? {...task, canceled} : task)}));
    setError("");
    setForm(null);
  }

  function goalCard(goal, child = false) {
    const related = activeTasks.filter((task) => task.goal === goal.id || goals.some((item) => item.parent === goal.id && item.id === task.goal));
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
      {!child && <button className="small-btn" onClick={() => open("goal", {parent: goal.id})}><Icon name="plus" size={15}/>하위 목표</button>}
    </article>;
  }

  const renderRows = (items, key) => items.map((task) =>
    <TaskRow key={task.id} task={task} category={categoryFor(task)} selected={key || task.day || task.due || selected} today={today}
      open={open} toggleTask={toggleTask} toggleSubtask={toggleSubtask}/>);
  const weekEndYear = week[6].getFullYear();
  const range = week[0].getFullYear() + "년 " + compactDate(week[0]) + " – " +
    (week[0].getFullYear() === weekEndYear ? "" : weekEndYear + "년 ") + compactDate(week[6]);
  const title = mode === "day" ? (selected === today ? "오늘의 계획" : "일간 계획") :
    mode === "month" ? (month + 1) + "월 계획" : mode === "year" ? "연간 목표" :
      mode === "week" ? "주간 계획" : mode === "review" ? "주간 회고" : "휴지통";
  const dateLine = mode === "day" ? year + "년 " + compactDate(day) + " " + WEEKDAYS[day.getDay()] + "요일" :
    mode === "week" || mode === "review" ? range : year + "년";
  const categoryLabel = categories.find((category) => category.id === filter)?.name;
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
      <h2 className="nav-label">계획</h2>
      <nav aria-label="플래너 화면">
        <div className="planner-links">
          {views.map(([id, icon, label]) => <button key={id} aria-current={mode === id ? "page" : undefined}
            onClick={() => selectView(id)}><Icon name={icon} size={19}/><span>{label}</span></button>)}
        </div>
        <button aria-current={mode === "trash" ? "page" : undefined} onClick={() => selectView("trash")}>
          <Icon name="trash" size={19}/><span>휴지통</span>
        </button>
      </nav>
      <div className="categories">
        <h2 className="nav-label">카테고리</h2>
        <button aria-pressed={filter === ""} onClick={() => selectCategory("")}><Icon name="tag" size={17}/>전체</button>
        {categories.map((category) => <div key={category.id} className="category-row">
          <button aria-pressed={filter === category.id} onClick={() => selectCategory(filter === category.id ? "" : category.id)}>
            <span className="category-icon" data-tone={category.tone}><Icon name={category.icon ?? "tag"} size={15}/></span>{category.name}
          </button>
          <button className="category-edit" aria-label={category.name + " 카테고리 수정"} title="카테고리 수정"
            onClick={() => open("category", {id: category.id})}><Icon name="edit" size={16}/></button>
        </div>)}
      </div>
      <p className="device-label">이 브라우저에 저장됩니다.</p>
    </aside>
    <main className="page">
      <div className="heading">
        <div>{mode !== "trash" && <p className="date-line">{dateLine}</p>}<h1>{title}</h1></div>
        {mode !== "trash" && <div className="heading-actions">
          <div className="stepper">
            <button className="icon-btn outline" aria-label="이전 기간" onClick={() => move(-1)}><Icon name="left" size={18}/></button>
            <button className="icon-btn outline" aria-label="다음 기간" onClick={() => move(1)}><Icon name="right" size={18}/></button>
          </div>
          {mode !== "review" && <button className="primary" onClick={() => open(mode === "day" || mode === "week" ? "task" : "goal", {category: filter})}>
            <Icon name="plus" size={18}/>{mode === "day" || mode === "week" ? "할 일 추가" : "목표 추가"}</button>}
        </div>}
      </div>
      {categoryLabel && mode !== "year" && <div className="filter-line">카테고리 <span className="tag" data-tone={categories.find((category) => category.id === filter)?.tone}>{categoryLabel}</span>
        <button className="text-btn" onClick={() => selectCategory("")}>필터 해제</button></div>}

      {mode === "trash" && <Trash tasks={filter ? trashedTasks.filter((task) => task.category === filter) : trashedTasks}
        filtered={Boolean(filter)} categoryFor={categoryFor} error={form ? "" : error}
        onRestore={(id) => setTaskCanceled(id, false)} onDelete={(task) => open("deleteTask", {id: task.id, title: task.title})}/>}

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
            <span><Icon name="check" size={16}/>완료 <b>{completedToday}/{dayItems.length}</b></span></div>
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

      {mode === "review" && <div className="review-grid">
        <section className="panel"><div className="panel-head"><div><h2>주간 할 일</h2><p>{weekTasks.filter((task) => task.done).length}/{weekTasks.length} 완료</p></div></div>
          {weekTasks.length ? <ul className="task-list">{renderRows(weekTasks)}</ul> :
            <p className="empty">이 주에 계획된 할 일이 없습니다.</p>}</section>
        <section className="panel review-notes"><h2>회고 메모</h2>
          <label htmlFor="recap">{compactDate(week[0])}부터 {compactDate(week[6])}까지의 기록</label>
          <textarea id="recap" placeholder="잘한 점이나 다음 주에 이어갈 일을 기록합니다." value={reviews[weekKey] ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              setData((current) => ({...current, reviews: {...current.reviews, [weekKey]: value}}));
            }}/>
          <small>입력 내용은 자동으로 저장됩니다.</small></section>
      </div>}
    </main>
    {form && <Editor form={{...form, category: form.category ?? filter}} tasks={activeTasks} goals={goals} categories={categories}
      selected={selected} mode={mode} monthEnd={dateKey(monthLast)} year={year} onSubmit={submit}
      onClose={closeEditor} onDeleteBlock={removeBlock} onTrashTask={(id) => setTaskCanceled(id, true)}
      onDeleteCategory={(category) => open("deleteCategory", {id: category.id, title: category.name})}
      onCreateCategory={createCategory} error={error}/>}
  </div>;
}

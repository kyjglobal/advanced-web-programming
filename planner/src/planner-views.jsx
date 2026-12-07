import { useState } from "react";
import ActionMenu from "./action-menu";
import Icon from "./icons";
import SubtaskChecklist from "./subtask-checklist";
import "./all-tasks-search.css";
import {
  WEEKDAYS, compactDate, dateKey, daysBetween, duration, fromKey, minutesAt, pad, shiftDate, shortDate,
} from "./planner-data";
import { isPlannerDate, ROUTINE_FREQUENCIES } from "./routine-data";

function readableTaskDate(key, today) {
  const year = key.slice(0, 4);
  return (year === today.slice(0, 4) ? "" : year + "년 ") + compactDate(fromKey(key));
}

function TaskDates({task, today, showPlannedDate = true}) {
  const due = task.due;
  const planned = showPlannedDate || due ? task.day : "";
  const first = planned || due;
  if (!first) return null;

  const last = planned && planned !== due ? due : "";
  const showYear = [first, last].some((date) => date && date.slice(0, 4) !== today.slice(0, 4));
  const firstLabel = planned === due ? "실행 예정일과 마감일" : planned ? "실행 예정일" : "마감일";
  const elapsed = due && due < today && !task.done && !task.canceled ? daysBetween(due, today) : 0;

  return <>
    <span>
      <time dateTime={first} title={firstLabel}>{shortDate(first, showYear)}</time>
      {last && <>{" ~ "}<time dateTime={last} title="마감일">{shortDate(last, showYear)}</time></>}
    </span>
    {elapsed > 0 && <span className="overdue">{elapsed}일 지남</span>}
  </>;
}

export function TaskRow({
  task, category, selected, today, open, toggleTask, toggleSubtask, reorderSubtask,
  onTrash, onMoveToday, onPostpone, onStopRoutine, routineFrequency, showPlannedDate,
  project, inProject, onSelectProject, onToggleSchedule, hideScheduledSubtasks,
}) {
  const movedOccurrence = task.routineDate && task.day && task.routineDate !== task.day;
  const taskLabel = movedOccurrence ? `${task.title} (${readableTaskDate(task.routineDate, today)} 회차)` : task.title;
  const shownOnSchedule = task.showOnSchedule === true;
  const subtaskCount = task.subtasks.length;
  const finishedSubtasks = task.subtasks.filter((subtask) => subtask.done).length;
  const displayedSubtasks = hideScheduledSubtasks
    ? task.subtasks.filter((subtask) => !isPlannerDate(subtask.day)) : task.subtasks;
  return <li className="task-row">
    <div className="task-main">
      <button className="check-control" type="button" role="checkbox" aria-checked={task.done}
        aria-label={taskLabel + " 완료"} onClick={() => toggleTask(task.id)}>
        <span>{task.done && <Icon name="check" size={14}/>}</span>
      </button>
      <div className="task-text">
        <button className={"task-title" + (task.done ? " checked" : "")} onClick={() => open("task", {id: task.id})}>{task.title}</button>
        <div className="task-meta">
          {task.done && <span className="tag" data-tone="green">완료</span>}
          {category && <span className="tag" data-tone={category.tone}>{category.name}</span>}
          {project && !inProject && (onSelectProject
            ? <button className="text-btn tag" type="button" aria-label={`${project.title} 프로젝트 열기`}
                onClick={onSelectProject}>{project.title}</button>
            : <span className="tag">{project.title}</span>)}
          {inProject && shownOnSchedule && <span>내 일정에 표시 중</span>}
          {routineFrequency && <span className="tag">{ROUTINE_FREQUENCIES[routineFrequency]}</span>}
          {movedOccurrence && <span><time dateTime={task.routineDate}>{readableTaskDate(task.routineDate, today)}</time> 회차</span>}
          <TaskDates task={task} today={today} showPlannedDate={showPlannedDate}/>
          {subtaskCount > 0 && <span>{finishedSubtasks}/{subtaskCount} 완료</span>}
        </div>
      </div>
      {task.minutes > 0 && <small className="estimate">{duration(task.minutes)}</small>}
      <ActionMenu label={taskLabel + " 더보기"} items={[
        {label: "수정", icon: "edit", onSelect: () => open("task", {id: task.id})},
        ...(inProject && onToggleSchedule ? [{
          label: shownOnSchedule ? "내 일정에서 숨기기" : "내 일정에 표시",
          icon: "calendar", onSelect: onToggleSchedule,
        }] : []),
        {label: "시간 배정", icon: "clock", onSelect: () => open("block", {task: task.id, day: selected})},
        ...(onMoveToday ? [{label: "오늘 하기", icon: "sun", onSelect: onMoveToday}] : []),
        ...(onPostpone ? [{label: "내일로 미루기", icon: "calendar", onSelect: onPostpone}] : []),
        {label: onStopRoutine ? "이 회차만 취소" : "일정 취소", icon: "trash", danger: true, onSelect: onTrash},
        ...(onStopRoutine ? [{label: "반복 종료", icon: "close", danger: true, onSelect: onStopRoutine}] : []),
      ]}/>
    </div>
    {displayedSubtasks.length > 0 && <SubtaskChecklist task={task} subtasks={displayedSubtasks} today={today}
      onToggle={(subtaskId) => toggleSubtask(task.id, subtaskId)}
      onReorder={(subtaskId, position) => reorderSubtask(task.id, subtaskId, task.subtasks.indexOf(displayedSubtasks[position]))}/>}
  </li>;
}

export function ScheduledSubtaskRow({task, subtask, onToggle, onOpenTask}) {
  return <li className="task-row">
    <div className="task-main">
      <button type="button" className="check-control" role="checkbox" aria-checked={subtask.done}
        aria-label={`${subtask.title} 완료`} onClick={onToggle}>
        <span>{subtask.done && <Icon name="check" size={14}/>}</span>
      </button>
      <div className="task-text">
        <div className={"scheduled-subtask-title" + (subtask.done ? " checked" : "")}>{subtask.title}</div>
        <div className="task-meta">
          <button type="button" className="text-btn" aria-label={task.title + " 상위 할 일 열기"}
            onClick={onOpenTask}>{task.title}</button>
        </div>
      </div>
    </div>
  </li>;
}

const taskFilters = [
  ["all", "전체"],
  ["due", "7일 이내 마감"],
  ["unscheduled", "실행일 미정"],
  ["inbox", "정리할 일"],
];

function defaultTaskFilters(focusInbox) {
  return {query: "", filter: focusInbox ? "inbox" : "all", focusInbox};
}

function searchableText(text) {
  return text.normalize("NFC").toLowerCase();
}

function matchesTaskQuery(task, terms) {
  const titles = [task.title, ...(task.subtasks ?? []).map((subtask) => subtask.title)];
  const text = searchableText(titles.join("\n"));
  return terms.every((term) => text.includes(term));
}

export function AllTasks({tasks, today, renderRows, scheduledTaskIds, focusInbox = 0}) {
  const [filters, setFilters] = useState(() => defaultTaskFilters(focusInbox));
  if (filters.focusInbox !== focusInbox) setFilters(defaultTaskFilters(focusInbox));
  const {query, filter} = filters;
  const terms = searchableText(query).trim().split(/\s+/).filter(Boolean);
  const lastDueDate = dateKey(shiftDate(fromKey(today), 7));
  const filteredTasks = tasks.filter((task) => {
    if (terms.length && !matchesTaskQuery(task, terms)) return false;
    if (filter === "due") return task.inbox !== true && task.due >= today && task.due <= lastDueDate;
    if (filter === "unscheduled") return !isPlannerDate(task.day) && !scheduledTaskIds?.has(task.id);
    if (filter === "inbox") return task.inbox === true && !task.done;
    return true;
  });
  const pending = filteredTasks.filter((task) => !task.done);
  const completed = filteredTasks.filter((task) => task.done);
  const planned = pending.filter((task) => task.inbox !== true);
  const dated = planned.filter((task) => task.due).sort((a, b) => a.due.localeCompare(b.due));
  const groups = [
    ["정리할 일", pending.filter((task) => task.inbox === true)],
    ["마감 지남", dated.filter((task) => task.due < today)],
    ["오늘 마감", dated.filter((task) => task.due === today)],
    ["마감 예정", dated.filter((task) => task.due > today)],
    ["마감일 없음", planned.filter((task) => !task.due)],
  ];
  const emptyMessage = filter === "inbox" && !terms.length ? "정리할 일이 없습니다."
    : filteredTasks.length === 0 && (terms.length || filter !== "all") ? "조건에 맞는 할 일이 없습니다."
      : "남은 할 일이 없습니다.";

  return <div className="all-tasks">
    <div className="panel all-tasks-toolbar">
      <input className="all-tasks-search" type="search" aria-label="할 일 검색" placeholder="할 일이나 체크리스트 검색"
        value={query} onChange={(event) => setFilters({...filters, query: event.target.value})}/>
      <div className="all-tasks-filters" role="group" aria-label="할 일 필터">
        {taskFilters.map(([key, label]) => <button key={key} type="button" className="small-btn"
          aria-pressed={key === filter} onClick={() => setFilters({...filters, filter: key})}>{label}</button>)}
      </div>
      <p className="visually-hidden" role="status">할 일 {filteredTasks.length}개</p>
    </div>
    {pending.length === 0 && <p className="panel empty"><Icon name="check" size={22}/>{emptyMessage}</p>}
    {groups.filter(([, items]) => items.length > 0).map(([label, items]) =>
      <section className="panel" key={label}>
        <div className="panel-head"><h2>{label}</h2></div>
        <ul className="task-list">{renderRows(items)}</ul>
      </section>)}
    {completed.length > 0 && <details className="panel all-tasks-completed" open={terms.length > 0 || undefined}>
      <summary>완료한 할 일 보기 ({completed.length})</summary>
      <ul className="task-list">{renderRows(completed)}</ul>
    </details>}
  </div>;
}

export function CompletedPlans({tasks, renderRows}) {
  const completed = tasks.filter((task) => task.done)
    .sort((first, second) => (second.day || second.due || "").localeCompare(first.day || first.due || ""));
  return <section className="panel" aria-labelledby="completed-plans-title">
    <div className="panel-head">
      <div><h2 id="completed-plans-title">완료한 할 일</h2><p>{completed.length}개</p></div>
    </div>
    {completed.length > 0 ? <ul className="task-list">{renderRows(completed)}</ul> :
      <p className="empty"><Icon name="check" size={22}/>완료한 할 일이 없습니다.</p>}
  </section>;
}

export function Timeline({blocks, tasks, categoryFor, open, selected, today}) {
  return <section className="panel timeline-panel" aria-labelledby="timeline-title">
    <div className="panel-head">
      <div><h2 id="timeline-title">24시간 타임라인</h2>
        <p>{blocks.length}개 시간 블록</p></div>
      <button className="icon-btn outline" aria-label="시간 블록 추가" onClick={() => open("block", {day: selected})}>
        <Icon name="plus" size={18}/>
      </button>
    </div>
    <div className="timeline-scroll" tabIndex={0} aria-label="시간대별 일정" ref={(element) => {
      if (element && !element.dataset.positioned) {
        element.scrollTop = 8 * 48;
        element.dataset.positioned = "true";
      }
    }}>
      <div className="timeline">
        {Array.from({length: 24}, (_, hour) =>
          <div className="hour" key={hour}><span>{pad(hour)}:00</span><i/></div>)}
        {blocks.map((block) => {
          const task = tasks.find((item) => item.id === block.task);
          const title = task?.title ?? "일정";
          const label = block.start + "–" + block.end;
          const titleWithTime = title + " " + label;
          return <div className="block" data-tone={categoryFor(task)?.tone ?? "blue"} key={block.id}
            style={{top: minutesAt(block.start) * 48 / 60 + 6, height: Math.max(22, (minutesAt(block.end) - minutesAt(block.start)) * 48 / 60 - 2)}}>
            <button type="button" className="block-open" onClick={() => open("block", block)} title={titleWithTime}>
              <strong>{title}</strong><small>{label}</small>
            </button>
            <ActionMenu label={titleWithTime + " 더보기"} items={[
              {label: "수정", icon: "edit", onSelect: () => open("block", block)},
              {label: "삭제", icon: "trash", danger: true, onSelect: () => open("deleteBlock", {id: block.id, title: titleWithTime})},
            ]}/>
          </div>;
        })}
      </div>
    </div>
    {blocks.length === 0 && <p className="timeline-empty">{selected === today ? "오늘" : "이날"} 배정된 시간이 없습니다.</p>}
  </section>;
}

export function DayBoard({date, hasItems, minutes, today, open, moveAction, children}) {
  const key = dateKey(date);
  const relativeLabel = {"-1": "어제", 0: "오늘", 1: "내일"}[daysBetween(today, key)];
  const dateLabel = compactDate(date);
  const label = relativeLabel ?? dateLabel;
  return <section className="panel day-board" aria-label={label + " 할 일"}>
    <div className="panel-head">
      <div><h2>{label}</h2><p>{relativeLabel ? dateLabel + " · " : ""}{WEEKDAYS[date.getDay()]}요일</p></div>
      <span className="estimate" title="계획된 작업 시간">{duration(minutes)}</span>
    </div>
    {hasItems ? <ul className="task-list">{children}</ul> : <div className="empty"><Icon name="inbox" size={22}/>계획된 할 일이 없습니다.</div>}
    <div className="day-board-actions">
      {moveAction && <button type="button" className="board-add"
        aria-haspopup="dialog" onClick={moveAction.onSelect}>
        <Icon name={moveAction.icon} size={16}/>{moveAction.label}
      </button>}
      <button type="button" className="board-add" aria-label={label + " 할 일 추가"} onClick={() => open("task", {day: key})}>
        <Icon name="plus" size={16}/>할 일 추가
      </button>
    </div>
  </section>;
}

export function MonthGrid({monthCells, today, month, itemsFor, selectDay, categoryFor, selected}) {
  return <section className="panel calendar" aria-label="월간 계획 달력">
    <div className="calendar-grid">
      {WEEKDAYS.map((label) => <b key={label} className="weekday">{label}</b>)}
      {monthCells.map((date) => {
        const key = dateKey(date);
        const items = itemsFor(key);
        return <button key={key} className="calendar-day" data-other-month={date.getMonth() !== month}
          aria-current={key === today ? "date" : undefined} aria-pressed={selected ? selected === key : undefined}
          onClick={() => selectDay(key)}>
          <strong>{date.getDate()}</strong>
          {items.slice(0, 2).map((task) =>
            <span key={task.id} className="tag" data-tone={categoryFor(task)?.tone ?? "gray"}>{task.title}</span>)}
          {items.length > 2 && <small>+{items.length - 2}개</small>}
        </button>;
      })}
    </div>
  </section>;
}

export function Trash({tasks, today, filtered, categoryFor, error, onRestore, onDelete, onDeleteMany}) {
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const selected = tasks.filter((task) => selectedIds.has(task.id));
  const allSelected = tasks.length > 0 && selected.length === tasks.length;

  function toggleSelected(id) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return <section className="panel" aria-label="휴지통에 있는 일정">
    {error && <p className="form-error trash-error" role="alert">{error}</p>}
    {tasks.length > 0 && <div className="panel-head trash-toolbar">
      <label className="trash-select-all">
        <input type="checkbox" checked={allSelected}
          ref={(element) => { if (element) element.indeterminate = selected.length > 0 && !allSelected; }}
          onChange={(event) => setSelectedIds(new Set(event.target.checked ? tasks.map((task) => task.id) : []))}/>
        {filtered ? "표시된 항목 모두 선택" : "전체 선택"}
      </label>
      <button type="button" className="small-btn trash-bulk-delete" disabled={selected.length === 0}
        onClick={() => onDeleteMany(selected)}>
        <Icon name="trash" size={16}/>선택 삭제{selected.length > 0 ? ` (${selected.length})` : ""}
      </button>
    </div>}
    {tasks.length ? <ul className="task-list">{tasks.map((task) => {
      const category = categoryFor(task);
      const checked = selectedIds.has(task.id);
      const selectLabel = task.title + (task.day ? " (" + task.day + ")" : "") + " 선택";
      return <li key={task.id} className="task-row trash-row">
        <label className="trash-selection">
          <input type="checkbox" aria-label={selectLabel} checked={checked} onChange={() => toggleSelected(task.id)}/>
          <span className="trash-task">
            <strong>{task.title}</strong>
            {(category || task.day || task.due) && <span className="task-meta">
              {category && <span className="tag" data-tone={category.tone}>{category.name}</span>}
              <TaskDates task={task} today={today}/>
            </span>}
          </span>
        </label>
        <div className="trash-actions">
          <button type="button" className="small-btn" aria-label={task.title + " 복원"} onClick={() => onRestore(task.id)}>
            <Icon name="restore" size={16}/>복원
          </button>
          <button type="button" className="text-btn trash-delete" aria-label={task.title + " 삭제"} onClick={() => onDelete(task)}>
            삭제
          </button>
        </div>
      </li>;
    })}</ul> : <p className="empty"><Icon name="trash" size={22}/>{filtered ? "이 카테고리에 속한 일정이 없습니다." : "휴지통이 비어 있습니다."}</p>}
  </section>;
}

import Icon from "../../shared/ui/icons";
import { WEEKDAYS, dateKey, duration, shiftDate } from "../../shared/lib/date";
import { MonthGrid, Timeline } from "./planner-views";

export function DailyPlan({
  day, today, week, tasks, goals, itemsFor, subtasksFor, minutesFor, renderDayBoard,
  blocks, categoryFor, open, onSelectDate, onOpenGoal, onWriteJournal,
}) {
  const selected = dateKey(day);
  const dayItems = itemsFor(selected, true);
  const daySubtasks = subtasksFor(selected);
  const preferredTask = dayItems.find((task) => task.goal && !task.done) ?? dayItems.find((task) => task.goal);
  const linkedGoal = goals.find((goal) => goal.id === preferredTask?.goal);
  const parentGoal = goals.find((goal) => goal.id === linkedGoal?.parent);
  const dayItemCount = dayItems.length + daySubtasks.length;
  const completedToday = dayItems.filter((task) => task.done).length + daySubtasks.filter(({subtask}) => subtask.done).length;
  const plannedMinutes = minutesFor(dayItems, selected);
  const dayBlocks = blocks.filter((block) => block.day === selected).sort((a, b) => a.start.localeCompare(b.start));

  return <>
    {linkedGoal && <section className="goal-path panel" aria-label="연결된 목표">
      <span className="path-name"><Icon name="target" size={18}/>목표 경로</span>
      {parentGoal && <><button className="path-item" onClick={() => onOpenGoal(parentGoal, "year")}>
        <small>상위 목표</small><strong>{parentGoal.title}</strong></button><Icon name="right" size={17}/></>}
      <button className="path-item" onClick={() => onOpenGoal(linkedGoal, parentGoal ? "month" : "year")}>
        <small>{parentGoal ? "하위 목표" : "목표"}</small><strong>{linkedGoal.title}</strong></button><Icon name="right" size={17}/>
      <button className="path-item path-active" onClick={() => open("task", {id: preferredTask.id})}>
        <small>{selected === today ? "오늘 할 일" : "연결된 할 일"}</small><strong>{preferredTask.title}</strong></button>
    </section>}
    <div className="day-toolbar">
      <div className="week-strip" aria-label="선택한 주의 날짜">
        {week.map((date) => {
          const key = dateKey(date);
          return <button key={key} aria-pressed={key === selected} aria-current={key === today ? "date" : undefined}
            onClick={() => onSelectDate(key)}><span>{WEEKDAYS[date.getDay()]}</span><strong>{date.getDate()}</strong></button>;
        })}
      </div>
      <div className="day-summary"><span><Icon name="clock" size={16}/>예정 <b>{duration(plannedMinutes)}</b></span>
        <span><Icon name="check" size={16}/>완료 <b>{completedToday}/{dayItemCount}</b></span>
        <button type="button" className="small-btn" onClick={onWriteJournal}><Icon name="journal" size={16}/>일기 쓰기</button>
      </div>
    </div>
    <div className="dashboard">
      <div className="dashboard-days">
        {renderDayBoard(day, dayItems, daySubtasks)}
        <div className="dashboard-adjacent">
          {renderDayBoard(shiftDate(day, -1))}
          {renderDayBoard(shiftDate(day, 1))}
        </div>
      </div>
      <Timeline key={selected} blocks={dayBlocks} tasks={tasks} categoryFor={categoryFor} open={open} selected={selected} today={today}/>
    </div>
  </>;
}

export function WeeklyPlan({week, renderDayBoard}) {
  return <div className="weekly-board">{week.map((date) => renderDayBoard(date))}</div>;
}

export function MonthlyPlan({monthCells, today, month, itemsFor, selectDay, categoryFor, goals, renderGoalCard}) {
  return <>
    <MonthGrid monthCells={monthCells} today={today} month={month} itemsFor={itemsFor} selectDay={selectDay} categoryFor={categoryFor}/>
    <section className="goals"><h2>이달 목표</h2>{goals.length ? goals.map((goal) => renderGoalCard(goal, true)) :
      <p className="empty">이달에 등록된 목표가 없습니다.</p>}</section>
  </>;
}

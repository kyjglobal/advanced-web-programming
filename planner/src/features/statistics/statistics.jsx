import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import { WEEKDAYS, compactDate, dateKey, fromKey, shiftDate } from "../../shared/lib/date";
import { buildPlanStatistics } from "./statistics-data";
import StatisticsInsights from "./statistics-insights";

const COLUMN_WEEKDAYS = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
const DAY_STEPS = {ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7};

function readableDate(key) {
  const date = fromKey(key);
  return `${date.getFullYear()}년 ${compactDate(date)} (${WEEKDAYS[date.getDay()]})`;
}

function StatisticsSummary({plannedDays, plannedTasks, completedTasks}) {
  const items = [
    ["계획한 날", plannedDays, "일"],
    ["계획한 할 일", plannedTasks, "개"],
    ["완료한 할 일", completedTasks, "개"],
  ];
  return <dl className="statistics-summary" aria-label="최근 365일 요약">
    {items.map(([label, count, unit]) => <div key={label} className="panel statistics-metric">
      <dt>{label}</dt>
      <dd>{count.toLocaleString("ko-KR")}<span>{unit}</span></dd>
    </div>)}
  </dl>;
}

function PlanningHeatmap({stats, today, selected, onSelect}) {
  const container = useRef(null);

  useLayoutEffect(() => {
    const scroll = container.current;
    scroll.scrollLeft = scroll.scrollWidth;
  }, [stats.lastKey]);

  function moveFocus(event, key) {
    let next;
    if (event.key === "Home") next = stats.firstKey;
    else if (event.key === "End") next = stats.lastKey;
    else if (Object.hasOwn(DAY_STEPS, event.key)) next = dateKey(shiftDate(fromKey(key), DAY_STEPS[event.key]));
    else return;

    event.preventDefault();
    if (!stats.days.has(next)) return;
    onSelect(next);
    container.current.querySelector(`[data-date="${next}"]`)?.focus();
  }

  return <section className="panel" aria-labelledby="statistics-calendar-title">
    <div className="panel-head">
      <div>
        <h2 id="statistics-calendar-title">계획 잔디</h2>
        <p>최근 365일의 실행 예정일과 시간 배정 날짜를 집계해요.</p>
      </div>
    </div>
    <p id="statistics-calendar-keys" className="visually-hidden">방향키로 날짜를 이동하세요. Home 키는 첫날, End 키는 오늘로 이동합니다.</p>
    <div className="statistics-scroll" ref={container}>
      <div className="statistics-heatmap" style={{"--statistics-weeks": stats.weeks.length}}>
        <div className="statistics-month-labels" aria-hidden="true">
          {stats.weeks.map((week, index) => {
            const first = week.find((day) => day?.key.endsWith("-01")) ?? (index === 0 ? week.find(Boolean) : undefined);
            return first && <span key={first.key} style={{gridColumn: index + 1}}>{fromKey(first.key).getMonth() + 1}월</span>;
          })}
        </div>
        <div className="statistics-weekdays" aria-hidden="true">
          {COLUMN_WEEKDAYS.map((label) => <span key={label}>{label}</span>)}
        </div>
        <div className="statistics-cells" role="group" aria-label="최근 365일 계획 달력" aria-describedby="statistics-calendar-keys">
          {stats.weeks.flatMap((week, column) => week.map((day, row) => {
            if (!day) return <span key={`empty-${column}-${row}`} aria-hidden="true"/>;
            const count = day.tasks.length;
            const label = `${readableDate(day.key)}, 계획 ${count}개, 완료 ${day.completedCount}개`;
            return <button key={day.key} type="button" className="statistics-day" data-date={day.key}
              data-level={Math.min(4, count)} title={label} aria-label={label} aria-pressed={selected === day.key}
              aria-current={today === day.key ? "date" : undefined} tabIndex={selected === day.key ? 0 : -1}
              onClick={() => onSelect(day.key)} onKeyDown={(event) => moveFocus(event, day.key)}/>;
          }))}
        </div>
      </div>
    </div>
    <div className="statistics-legend" aria-label="날짜별 계획 수">
      {["0개", "1개", "2개", "3개", "4개 이상"].map((text, level) =>
        <span key={level}><i data-level={level} aria-hidden="true"/>{text}</span>)}
    </div>
  </section>;
}

function DailyPlans({day, onOpenDay, categoryFor}) {
  const displayed = day.tasks.slice(0, 6);
  const remaining = day.tasks.length - displayed.length;
  return <section className="panel" aria-labelledby="statistics-day-title">
    <div className="panel-head statistics-detail-head">
      <div>
        <h2 id="statistics-day-title">{readableDate(day.key)}</h2>
        <p>계획 {day.tasks.length}개 · 완료 {day.completedCount}개</p>
      </div>
      <button type="button" className="small-btn" onClick={() => onOpenDay(day.key)}>
        일간 계획 열기<Icon name="right" size={15}/>
      </button>
    </div>
    {displayed.length > 0 ? <ul className="task-list">
      {displayed.map((task) => {
        const category = categoryFor(task);
        return <li key={task.id} className="task-row statistics-task">
          <Icon name={task.done ? "check" : "task"} size={17} className={task.done ? "statistics-done" : undefined}/>
          <span>{task.title}</span>
          {category && <span className="tag" data-tone={category.tone}>{category.name}</span>}
          {task.done && <small>완료</small>}
        </li>;
      })}
      {remaining > 0 && <li className="task-row statistics-task"><small>외 {remaining}개</small></li>}
    </ul> : <p className="empty"><Icon name="calendar" size={19}/>이날 저장된 계획이 없습니다.</p>}
  </section>;
}

export default function Statistics({tasks, blocks, today, categories, routines, onOpenDay, categoryFor, onOpenTask}) {
  const [selection, setSelection] = useState(today);
  const stats = useMemo(() => buildPlanStatistics(tasks, blocks, today, routines), [tasks, blocks, today, routines]);
  const selected = stats.days.has(selection) ? selection : today;

  return <div className="statistics">
    <StatisticsSummary {...stats}/>
    <PlanningHeatmap stats={stats} today={today} selected={selected} onSelect={setSelection}/>
    <DailyPlans day={stats.days.get(selected)} onOpenDay={onOpenDay} categoryFor={categoryFor}/>
    <StatisticsInsights weeklyCompletion={stats.weeklyCompletion} categoryTime={stats.categoryTime}
      postponedTasks={stats.postponedTasks} categories={categories} onOpenTask={onOpenTask}/>
  </div>;
}

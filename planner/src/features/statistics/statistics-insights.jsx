import { useLayoutEffect, useRef } from "react";
import Icon from "../../shared/ui/icons";
import { categoryIcon } from "../categories/category-data";
import { compactDate, duration, fromKey } from "../../shared/lib/date";

const formatNumber = (value) => value.toLocaleString("ko-KR");

function WeeklyCompletion({weeks}) {
  const scroller = useRef(null);
  const latestWeek = weeks.at(-1)?.startKey;

  useLayoutEffect(() => {
    scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [latestWeek]);

  return <section className="panel" aria-labelledby="statistics-weekly-title">
    <div className="panel-head">
      <div>
        <h2 id="statistics-weekly-title">주별 완료율</h2>
        <p>최근 12주 · 해당 주 계획 중 완료한 할 일</p>
      </div>
    </div>
    <div className="statistics-weekly-scroll" ref={scroller} tabIndex={0} aria-label="주별 완료율 차트">
      <ol className="statistics-weekly-chart">
        {weeks.map(({startKey, endKey, planned, completed, rate}) => {
          const start = fromKey(startKey);
          const end = fromKey(endKey);
          const endYear = start.getFullYear() === end.getFullYear() ? "" : `${end.getFullYear()}년 `;
          const range = `${start.getFullYear()}년 ${compactDate(start)}` +
            (startKey === endKey ? "" : ` – ${endYear}${compactDate(end)}`);
          const status = rate === null ? "계획 없음" : `완료율 ${rate}%, ${completed}개 완료, ${planned}개 계획`;
          return <li key={startKey} className="statistics-week" title={`${range} · ${status}`}>
            <span className="visually-hidden">{range}, {status}</span>
            <strong aria-hidden="true">{rate === null ? "—" : `${rate}%`}</strong>
            <span className="statistics-week-track" aria-hidden="true">
              <span style={{height: `${rate ?? 0}%`}}/>
            </span>
            <time dateTime={startKey} aria-hidden="true">{start.getMonth() + 1}/{start.getDate()}</time>
            <small aria-hidden="true">{rate === null ? "계획 없음" : `${formatNumber(completed)}/${formatNumber(planned)}개`}</small>
          </li>;
        })}
      </ol>
    </div>
  </section>;
}

function CategoryTime({items, categories}) {
  const total = items.reduce((sum, item) => sum + item.minutes, 0);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));

  return <section className="panel" aria-labelledby="statistics-category-title">
    <div className="panel-head">
      <div>
        <h2 id="statistics-category-title">카테고리별 배정 시간</h2>
        <p>최근 365일 · 총 {duration(total)}</p>
      </div>
    </div>
    {items.length > 0 ? <ul className="task-list statistics-category-list">
      {items.map(({categoryId, minutes}) => {
        const category = categoriesById.get(categoryId);
        return <li key={categoryId} className="task-row statistics-category-row" data-tone={category?.tone ?? "gray"}>
          <div className="statistics-category-caption">
            <span className="category-icon"><Icon name={categoryIcon(category?.icon)} size={15}/></span>
            <span>{category?.name ?? "미분류"}</span>
            <strong>{duration(minutes)}</strong>
          </div>
          <div className="statistics-category-track" aria-hidden="true">
            <span style={{width: `${minutes / total * 100}%`}}/>
          </div>
        </li>;
      })}
    </ul> : <p className="empty"><Icon name="clock" size={19}/>배정된 시간이 없습니다.</p>}
  </section>;
}

function PostponedTasks({items, onOpenTask}) {
  return <section className="panel" aria-labelledby="statistics-postponed-title">
    <div className="panel-head">
      <div>
        <h2 id="statistics-postponed-title">자주 미룬 할 일</h2>
        <p>업데이트 이후 ‘내일로 미루기’와 실행 예정일을 늦춘 수정을 최근 365일 기준으로 집계해요.</p>
      </div>
    </div>
    {items.length > 0 ? <ul className="task-list statistics-postponed-list">
      {items.slice(0, 5).map(({key, task, count, lastPostponedOn}) => <li key={key} className="task-row">
        <button type="button" className="text-btn statistics-postponed-button" onClick={() => onOpenTask(task.id)}>
          <span>
            <strong>{task.title}</strong>
            <small>최근 <time dateTime={lastPostponedOn}>{compactDate(fromKey(lastPostponedOn))}</time></small>
          </span>
          <span className="statistics-postponed-count">{formatNumber(count)}회<Icon name="right" size={15}/></span>
        </button>
      </li>)}
    </ul> : <p className="empty"><Icon name="calendar" size={19}/>아직 미루기 기록이 없습니다.</p>}
  </section>;
}

export default function StatisticsInsights({weeklyCompletion, categoryTime, postponedTasks, categories, onOpenTask}) {
  return <>
    <WeeklyCompletion weeks={weeklyCompletion}/>
    <div className="statistics-insight-grid">
      <CategoryTime items={categoryTime} categories={categories}/>
      <PostponedTasks items={postponedTasks} onOpenTask={onOpenTask}/>
    </div>
  </>;
}

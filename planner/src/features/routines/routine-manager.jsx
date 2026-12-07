import ActionMenu from "../../shared/ui/action-menu";
import Icon from "../../shared/ui/icons";
import { WEEKDAYS, compactDate, fromKey } from "../../shared/lib/date";
import { ROUTINE_FREQUENCIES } from "./routine-data";

function repeatLabel(rule) {
  const cadence = ROUTINE_FREQUENCIES[rule.frequency];
  const start = fromKey(rule.start);
  if (rule.frequency === "weekly") return `${cadence} ${WEEKDAYS[start.getDay()]}요일`;
  if (rule.frequency === "monthly") return `${cadence} ${rule.anchor ?? start.getDate()}일`;
  return cadence;
}

function RoutineRow({entry, today, category, actions}) {
  const {rule, nextDate, endedOn} = entry;
  const title = rule.template.title;
  const key = endedOn || nextDate;
  const date = key ? fromKey(key) : null;
  const year = date && key.slice(0, 4) !== today.slice(0, 4) ? `${date.getFullYear()}년 ` : "";

  return <li className="task-row routine-row">
    <div>
      <h3>{title}</h3>
      <div className="task-meta routine-meta">
        <span>{repeatLabel(rule)}</span>
        {category && <span className="tag" data-tone={category.tone}>{category.name}</span>}
      </div>
    </div>
    <div className="routine-date">
      {date ? <>
        <span>{endedOn ? "종료일" : "다음 예정일"}</span>
        <time dateTime={key}>{year}{compactDate(date)} ({WEEKDAYS[date.getDay()]})</time>
      </> : <span>예정된 회차 없음</span>}
    </div>
    <ActionMenu label={title + " 더보기"} items={actions}/>
  </li>;
}

export default function RoutineManager({active, ended, today, categoryFor, onEdit, onStop, onRestore, onDelete}) {
  return <div className="routine-manager">
    <section className="panel" aria-labelledby="active-routines-title">
      <div className="panel-head"><h2 id="active-routines-title">진행 중</h2></div>
      {active.length > 0 ? <ul className="task-list routine-list">
        {active.map((entry) => <RoutineRow key={entry.id} entry={entry} today={today}
          category={categoryFor(entry.rule.template)} actions={[
            {label: "설정 수정", icon: "edit", onSelect: () => onEdit(entry)},
            {label: "반복 종료", icon: "close", danger: true, onSelect: () => onStop(entry)},
          ]}/>)}
      </ul> : <p className="empty"><Icon name="restore" size={20}/>진행 중인 루틴이 없어요.</p>}
    </section>
    {ended.length > 0 && <details className="panel routine-archive">
      <summary>종료한 루틴 ({ended.length})</summary>
      <ul className="task-list routine-list">
        {ended.map((entry) => <RoutineRow key={entry.id} entry={entry} today={today}
          category={categoryFor(entry.rule.template)} actions={[
            {label: "복구", icon: "restore", onSelect: () => onRestore(entry)},
            {label: "삭제", icon: "trash", danger: true, onSelect: () => onDelete(entry)},
          ]}/>)}
      </ul>
    </details>}
  </div>;
}

import ActionMenu from "../../shared/ui/action-menu";
import Icon from "../../shared/ui/icons";
import { WEEKDAYS, compactDate, dateKey, daysBetween, duration, minutesAt, pad } from "../../shared/lib/date";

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
        element.scrollTop = 8 * (element.querySelector(".hour")?.offsetHeight ?? 0);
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
            style={{"--block-start": minutesAt(block.start) / 60, "--block-duration": (minutesAt(block.end) - minutesAt(block.start)) / 60}}>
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

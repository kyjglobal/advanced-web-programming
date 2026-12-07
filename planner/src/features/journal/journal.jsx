import { useEffect, useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import {
  hasJournalEntry, journalCalendarRows, journalEntries, journalKey, journalPageEntries,
  journalPageKey, journalPageLabel, journalPeriodLabel, journalReferences, journalTextParts, shiftJournalPage,
} from "./journal-data";
import { WEEKDAYS, dateKey, fromKey, shiftDate } from "../../shared/lib/date";

const SCOPES = {
  daily: {label: "일간", placeholder: "오늘 있었던 일이나 기억하고 싶은 순간을 적어보세요."},
  weekly: {
    label: "주간", placeholder: "한 주에 반복된 일이나 다음 주에 바꿔볼 점을 적어보세요.",
    references: "이 주의 일간 일기", empty: "이 주에 작성한 일간 일기가 없습니다.",
  },
  monthly: {
    label: "월간", placeholder: "한 달 동안 달라진 점과 기억에 남는 일을 적어보세요.",
    references: "이달의 주간 기록", empty: "이달에 작성한 주간 기록이 없습니다.",
  },
  yearly: {
    label: "연간", placeholder: "올해의 기억과 내년에도 이어가고 싶은 일을 적어보세요.",
    references: "이 해의 월간 기록", empty: "이 해에 작성한 월간 기록이 없습니다.",
  },
};

const CALENDAR_WEEKDAYS = [...WEEKDAYS.slice(1), WEEKDAYS[0]];

function JournalPeriodButton({scope, kind, entryKey, selected, current, entries, onClick, otherMonth, children}) {
  const recorded = hasJournalEntry(entries[entryKey]);
  return <button type="button" className={kind} data-other-month={otherMonth}
    aria-pressed={entryKey === selected} aria-current={entryKey === current ? "date" : undefined}
    aria-label={journalPeriodLabel(scope, entryKey) + (recorded ? ", 기록 있음" : ", 기록 없음")} onClick={onClick}>
    {children}
    <span className="journal-status">{recorded && <Icon name="check" size={18}/>}</span>
  </button>;
}

function JournalCalendar({scope, page, selected, today, entries, onMove, onSelect, onCurrent}) {
  const weekly = scope === "weekly";
  const showsDays = weekly || scope === "daily";
  const pageMonth = fromKey(page).getMonth();
  const stepUnit = showsDays ? "달" : scope === "monthly" ? "해" : "연도 범위";
  const buttonProps = {scope, selected, current: journalKey(scope, today), entries};

  return <section className="panel journal-calendar" aria-labelledby="journal-calendar-title">
    <div className="panel-head journal-calendar-header">
      <h2 id="journal-calendar-title" aria-live="polite">{journalPageLabel(scope, page)}</h2>
      <div className="stepper">
        <button type="button" className="small-btn journal-current" aria-label="현재 기간으로 이동" onClick={onCurrent}>현재</button>
        <button type="button" className="icon-btn outline" aria-label={"이전 " + stepUnit} onClick={() => onMove(-1)}>
          <Icon name="left" size={18}/>
        </button>
        <button type="button" className="icon-btn outline" aria-label={"다음 " + stepUnit} onClick={() => onMove(1)}>
          <Icon name="right" size={18}/>
        </button>
      </div>
    </div>
    {showsDays && <div className={"journal-calendar-weekdays" + (weekly ? " journal-weekdays-with-status" : "")} aria-hidden="true">
      {CALENDAR_WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
      {weekly && <span>기록</span>}
    </div>}
    {weekly ? journalCalendarRows(page).map((days) => {
      const key = dateKey(days[0]);
      const representative = days[3].getMonth() === pageMonth ? days[3] : days.find((date) => date.getMonth() === pageMonth);
      return <JournalPeriodButton key={key} entryKey={key} kind="journal-week" {...buttonProps}
        onClick={() => onSelect(dateKey(representative))}>
        {days.map((day) => <span key={dateKey(day)} data-other-month={day.getMonth() !== pageMonth}>{day.getDate()}</span>)}
      </JournalPeriodButton>;
    }) : scope === "daily" ? <div className="journal-day-grid">
      {journalCalendarRows(page).flat().map((day) => {
        const key = dateKey(day);
        return <JournalPeriodButton key={key} entryKey={key} kind="journal-day" {...buttonProps}
          otherMonth={day.getMonth() !== pageMonth} onClick={() => onSelect(key)}>
          <span>{day.getDate()}</span>
        </JournalPeriodButton>;
      })}
    </div> : <div className="journal-period-grid">
      {journalPageEntries(scope, page).map(({key, label}) => <JournalPeriodButton key={key} entryKey={key}
        kind="journal-period" {...buttonProps} onClick={() => onSelect(key)}><span>{label}</span></JournalPeriodButton>)}
    </div>}
  </section>;
}

function EntryPreview({entry, icon}) {
  return <>
    <span className="journal-reference-date">{entry.label}</span>
    <span className="journal-reference-preview">{entry.preview}</span>
    <Icon name={icon} size={16}/>
  </>;
}

function JournalText({value}) {
  return journalTextParts(value).map(({text, href, offset}) => href
    ? <a key={offset} href={href} target="_blank" rel="noopener noreferrer">{text}</a>
    : text);
}

function JournalReferences({scope, entryKey, journal}) {
  const {references, empty} = SCOPES[scope];
  const entries = journalReferences(journal, scope, entryKey);
  return <details className="panel journal-references">
    <summary>{references} ({entries.length})</summary>
    {entries.length > 0 ? <ul className="journal-reference-list">
      {entries.map((entry) => <li key={entry.key}><details>
        <summary className="journal-reference-entry"><EntryPreview entry={entry} icon="right"/></summary>
        <p className="journal-reference-content"><JournalText value={journal[entry.scope][entry.key]}/></p>
      </details></li>)}
    </ul> : <p className="empty">{empty}</p>}
  </details>;
}

function JournalArchive({entries, onOpen}) {
  return <section className="panel journal-archive" aria-labelledby="journal-archive-title">
    <div className="panel-head"><h2 id="journal-archive-title">저장한 기록</h2></div>
    {entries.length > 0 ? <ul className="journal-reference-list">
      {entries.map((entry) => <li key={entry.key}>
        <button type="button" className="journal-reference-entry" onClick={() => onOpen(entry.key)}>
          <EntryPreview entry={entry} icon="right"/>
        </button>
      </li>)}
    </ul> : <p className="empty"><Icon name="journal" size={22}/>이 탭에 아직 저장된 기록이 없습니다.</p>}
  </section>;
}

export default function Journal({today, initialDate, initialView, onViewChange, journal, drafts, onDraftChange, onSave, renderPlanContext}) {
  const [scope, setScope] = useState(initialView?.scope ?? "daily");
  const [anchor, setAnchor] = useState(initialView?.anchor ?? initialDate);
  const [page, setPage] = useState(() => initialView?.page ?? journalPageKey("daily", initialDate));
  const [showArchive, setShowArchive] = useState(initialView?.showArchive ?? false);
  useEffect(() => {
    onViewChange({scope, anchor, page, showArchive});
  }, [onViewChange, scope, anchor, page, showArchive]);
  const focusEntry = useRef(null);
  const selected = journalKey(scope, anchor);
  const entryId = `${scope}:${selected}`;
  const value = journal[scope][selected] ?? "";
  const draft = drafts.get(entryId);
  const editing = draft !== undefined;
  const placeholder = SCOPES[scope].placeholder;
  const entryText = draft ?? value;
  const hasText = hasJournalEntry(entryText);

  function focusOnTransition(element) {
    if (element && focusEntry.current) {
      const options = focusEntry.current;
      focusEntry.current = null;
      element.focus(options);
    }
  }

  function startEditing() {
    focusEntry.current = {preventScroll: true};
    onDraftChange(entryId, value);
  }

  function saveEntry(event) {
    event.preventDefault();
    if (!editing) return;
    focusEntry.current = {preventScroll: true};
    onSave(scope, selected, draft);
    onDraftChange(entryId, undefined);
  }

  function selectScope(nextScope) {
    if (nextScope === scope) return;
    setScope(nextScope);
    setPage(journalPageKey(nextScope, anchor));
  }

  function selectPeriod(key) {
    if (journalKey(scope, key) !== selected) setAnchor(key);
    setPage(journalPageKey(scope, key));
  }

  function openSavedEntry(key) {
    focusEntry.current = {};
    selectPeriod(scope === "weekly" ? dateKey(shiftDate(fromKey(key), 3)) : key);
    setShowArchive(false);
  }

  return <>
    <div className="heading">
      <div><h1>일기</h1></div>
      <div className="heading-actions">
        <button type="button" className="small-btn journal-archive-toggle" onClick={() => setShowArchive(!showArchive)}>
          {showArchive ? "일기 작성으로" : "일기 모아보기"}
        </button>
      </div>
    </div>
    <div className="journal-tabs" role="group" aria-label="일기 기간">
      {Object.entries(SCOPES).map(([key, {label}]) => <button key={key} type="button" className="journal-tab"
        aria-pressed={key === scope} onClick={() => selectScope(key)}>{label}</button>)}
    </div>
    {showArchive ? <JournalArchive entries={journalEntries(journal, scope)} onOpen={openSavedEntry}/> :
      <div className="journal-layout">
        <JournalCalendar scope={scope} page={page} selected={selected} today={today} entries={journal[scope]}
          onSelect={selectPeriod} onMove={(step) => setPage((current) => shiftJournalPage(scope, current, step))}
          onCurrent={() => {setAnchor(today); setPage(journalPageKey(scope, today));}}/>
        <div className="journal-detail">
          <section className="panel journal-editor" aria-labelledby="journal-period-title">
            <form onSubmit={saveEntry}>
              <div className="panel-head">
                <h2 id="journal-period-title" aria-live="polite">{journalPeriodLabel(scope, selected)}</h2>
                <div className="journal-editor-actions">
                  <button type="button" className="small-btn journal-editor-action" disabled={editing}
                    ref={editing ? null : focusOnTransition} onClick={startEditing}>수정하기</button>
                  <button type="submit" className="primary journal-editor-action" disabled={!editing}>저장하기</button>
                </div>
              </div>
              <div className="journal-editor-body">
                <div className="journal-editor-field" data-editing={editing}>
                  <p className="journal-entry-body" data-empty={!hasText} onClick={(event) => {
                    if (!event.target.closest("a[href]")) startEditing();
                  }}>
                    {hasText ? (editing ? entryText : <JournalText value={entryText}/>) : placeholder}
                  </p>
                  {editing && <textarea aria-labelledby="journal-period-title" placeholder={placeholder} value={draft}
                    ref={focusOnTransition} onChange={(event) => onDraftChange(entryId, event.target.value)}/>}
                </div>
              </div>
            </form>
          </section>
          {scope !== "daily" && <JournalReferences key={"entries-" + scope + "-" + selected}
            scope={scope} entryKey={selected} journal={journal}/>}
          {renderPlanContext(scope, selected)}
        </div>
      </div>}
  </>;
}

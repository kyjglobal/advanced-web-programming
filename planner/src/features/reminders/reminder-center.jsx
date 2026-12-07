import { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import { deadlineReminders, reminderLeadLabel } from "./deadline-reminders.js";
import { shortDate } from "../../shared/lib/date.js";
import "./reminder-center.css";

const historyKey = "gyeol-deadline-reminders";

function readReminderHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    return {dismissed: saved?.dismissed ?? {}, sent: saved?.sent ?? {}};
  } catch {
    return {dismissed: {}, sent: {}};
  }
}

function recordReminders(history, kind, reminders, today) {
  const saved = readReminderHistory();
  const next = {
    dismissed: {...history.dismissed, ...saved.dismissed},
    sent: {...history.sent, ...saved.sent},
  };
  for (const {id, task} of reminders) next[kind][id] = task.due;
  for (const entries of Object.values(next)) {
    for (const [id, due] of Object.entries(entries)) if (due < today) delete entries[id];
  }
  try {
    localStorage.setItem(historyKey, JSON.stringify(next));
  } catch {
    // Keep the current session working when browser storage is unavailable.
  }
  return next;
}

function browserPermission() {
  return window.isSecureContext && typeof window.Notification === "function"
    ? window.Notification.permission : "unavailable";
}

export default function ReminderCenter({tasks, routines, today, onOpenTask}) {
  const panelId = useId();
  const container = useRef(null);
  const trigger = useRef(null);
  const sentInSession = useRef(new Set());
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState(readReminderHistory);
  const [permission, setPermission] = useState(browserPermission);
  const [deliveryUnavailable, setDeliveryUnavailable] = useState(false);
  const reminders = useMemo(() => deadlineReminders(tasks, routines, today), [tasks, routines, today]);
  const unread = useMemo(() => reminders.filter(({id}) => !history.dismissed[id]), [reminders, history]);

  useEffect(() => {
    function syncHistory(event) {
      if (event.key === historyKey || event.key === null) setHistory(readReminderHistory());
    }

    function syncPermission() {
      setPermission(browserPermission());
    }

    window.addEventListener("storage", syncHistory);
    window.addEventListener("focus", syncPermission);
    return () => {
      window.removeEventListener("storage", syncHistory);
      window.removeEventListener("focus", syncPermission);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return undefined;
    function closeOnOutsideClick(event) {
      if (!container.current?.contains(event.target)) setExpanded(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [expanded]);

  useEffect(() => {
    if (permission !== "granted" || deliveryUnavailable || !unread.length) return;
    const saved = readReminderHistory();
    const sent = [];
    for (const reminder of unread) {
      const {id, task, days} = reminder;
      if (sentInSession.current.has(id) || history.sent[id] || saved.sent[id] || saved.dismissed[id]) continue;
      try {
        new window.Notification("계획해요 · 마감 알림", {
          body: `${task.title} · ${shortDate(task.due)} 마감 · ${reminderLeadLabel(days)} 알림`,
          tag: id,
        });
        sentInSession.current.add(id);
        sent.push(reminder);
      } catch {
        setDeliveryUnavailable(true);
        break;
      }
    }
    if (sent.length) setHistory(recordReminders(history, "sent", sent, today));
  }, [deliveryUnavailable, history, permission, today, unread]);

  async function enableBrowserReminders() {
    try {
      setPermission(await window.Notification.requestPermission());
    } catch {
      setDeliveryUnavailable(true);
    }
  }

  function acknowledge(reminder) {
    setHistory(recordReminders(history, "dismissed", [reminder], today));
    trigger.current?.focus({preventScroll: true});
  }

  return <div className="deadline-reminder-center" ref={container} onKeyDown={(event) => {
    if (event.key === "Escape" && expanded) {
      event.stopPropagation();
      trigger.current?.focus({preventScroll: true});
      setExpanded(false);
    }
  }}>
    <button type="button" className="icon-btn outline deadline-reminder-trigger" ref={trigger} aria-label="마감 알림"
      aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} title="마감 알림" onClick={() => setExpanded((current) => !current)}>
      <Icon name="clock" size={18}/>
      {unread.length > 0 && <span className="deadline-reminder-count" aria-hidden="true">{unread.length}</span>}
    </button>
    <span className="deadline-reminder-live" role="status">{unread.length > 0 ? `새 마감 알림 ${unread.length}개` : ""}</span>
    {expanded && <section className="panel deadline-reminder-panel" id={panelId} aria-labelledby={panelId + "-title"}>
      <div className="panel-head">
        <h2 id={panelId + "-title"}>마감 알림</h2>
      </div>
      {unread.length > 0 ? <ul className="deadline-reminder-list">
        {unread.map((reminder) => {
          const {id, task, days} = reminder;
          return <li key={id}>
            <button type="button" className="deadline-reminder-item" onClick={() => {
              acknowledge(reminder);
              setExpanded(false);
              onOpenTask(task.id);
            }}>
              <strong>{task.title}</strong>
              <span><time dateTime={task.due}>{shortDate(task.due, task.due.slice(0, 4) !== today.slice(0, 4))}</time> 마감 · {reminderLeadLabel(days)} 알림</span>
            </button>
            <button type="button" className="icon-btn" aria-label={`${task.title} 알림 확인`} title="알림 확인" onClick={() => acknowledge(reminder)}>
              <Icon name="check" size={17}/>
            </button>
          </li>;
        })}
      </ul> : <p className="empty">확인할 마감 알림이 없어요.</p>}
      <div className="deadline-reminder-footer">
        <p>{deliveryUnavailable || permission === "unavailable" ? "플래너에서 마감 알림을 확인할 수 있어요."
          : "브라우저 알림은 플래너를 열어 둔 동안 받을 수 있어요."}</p>
        {!deliveryUnavailable && permission === "default" && <button type="button" className="small-btn" onClick={enableBrowserReminders}>브라우저 알림 켜기</button>}
        {!deliveryUnavailable && permission === "granted" && <p>브라우저 알림 사용 중</p>}
        {!deliveryUnavailable && permission === "denied" && <p>브라우저 설정에서 알림을 허용할 수 있어요.</p>}
      </div>
    </section>}
  </div>;
}

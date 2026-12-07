import { useEffect, useRef, useState } from "react";
import { normalizeReminderDays } from "./deadline-reminders";
import Icon from "../../shared/ui/icons";
import "./reminder-fields.css";

const presets = [[7, "일주일 전"], [1, "하루 전"]];

export default function ReminderFields({disabled, initialDays}) {
  const [selectedDays] = useState(() => normalizeReminderDays(initialDays));
  const [customDays, setCustomDays] = useState(() => selectedDays.filter((days) => days !== 1 && days !== 7)
    .map((days) => ({id: `saved-${days}`, days})));
  const nextId = useRef(0);
  const focusNewRow = useRef(false);
  const lastCustomInput = useRef(null);
  const addButton = useRef(null);

  useEffect(() => {
    if (!focusNewRow.current) return;
    focusNewRow.current = false;
    lastCustomInput.current?.focus();
  }, [customDays.length]);

  function addCustomDay() {
    const id = `new-${nextId.current++}`;
    focusNewRow.current = true;
    setCustomDays((rows) => [...rows, {id, days: ""}]);
  }

  function removeCustomDay(id) {
    setCustomDays((rows) => rows.filter((row) => row.id !== id));
    addButton.current?.focus();
  }

  return <fieldset className="deadline-reminder-fields" disabled={disabled} aria-describedby={disabled ? "reminder-deadline-hint" : undefined}>
    <legend>마감 전 알림</legend>
    {disabled && <p className="date-line" id="reminder-deadline-hint">마감일을 지정하면 알림을 설정할 수 있어요.</p>}
    <div className="deadline-reminder-presets">
      {presets.map(([days, label]) => <label className="deadline-reminder-choice" key={days}>
        <input name="reminderDays" type="checkbox" value={days} defaultChecked={selectedDays.includes(days)}/>{label}
      </label>)}
    </div>
    {customDays.map(({id, days}, index) => <div className="deadline-reminder-custom" key={id}>
      <label className="deadline-reminder-offset">
        <input type="number" name="reminderDays" inputMode="numeric" min={1} step={1} max={Number.MAX_SAFE_INTEGER}
          defaultValue={days} placeholder="3" aria-label={`마감 전 알림 일수 ${index + 1}`}
          ref={index === customDays.length - 1 ? lastCustomInput : undefined}/>
        <span>일 전</span>
      </label>
      <button type="button" className="icon-btn" aria-label={`직접 입력 알림 ${index + 1} 삭제`}
        onClick={() => removeCustomDay(id)}><Icon name="close" size={17}/></button>
    </div>)}
    <button type="button" className="small-btn deadline-reminder-add" ref={addButton} onClick={addCustomDay}>
      <Icon name="plus" size={16}/>직접 입력 추가
    </button>
  </fieldset>;
}

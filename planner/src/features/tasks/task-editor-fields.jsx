import { useEffect, useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import Select from "../../shared/ui/select";
import { CategoryField } from "../categories/category-fields";
import ReminderFields from "../reminders/reminder-fields";
import { ROUTINE_FREQUENCIES } from "../routines/routine-data";
import { isOnPersonalSchedule } from "./task-data";

export function PersonalScheduleField(props) {
  return <label className="project-schedule-option">
    <input type="checkbox" name="showOnSchedule" {...props}/>내 일정에 표시
  </label>;
}

function subtaskDraft(title = "") {
  return {key: crypto.randomUUID(), id: "", title, day: ""};
}

function SubtaskFields({subtasks = []}) {
  const [rows, setRows] = useState(() => subtasks.length
    ? subtasks.map((item) => ({key: item.id, id: item.id, title: item.title, day: item.day ?? ""}))
    : [subtaskDraft()]);
  const focusAddedRow = useRef(false);
  const lastTitle = useRef(null);

  useEffect(() => {
    if (!focusAddedRow.current) return;
    lastTitle.current?.focus();
    focusAddedRow.current = false;
  }, [rows.length]);

  function updateRow(key, changes) {
    setRows((current) => current.map((row) => row.key === key ? {...row, ...changes} : row));
  }

  function pasteTitles(event, key) {
    const titles = event.clipboardData.getData("text").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (titles.length < 2) return;
    event.preventDefault();
    setRows((current) => current.flatMap((row) => row.key === key
      ? [{...row, title: titles[0]}, ...titles.slice(1).map((title) => subtaskDraft(title))]
      : [row]));
  }

  return <fieldset className="subtask-fields">
    <legend>하위 할 일</legend>
    {rows.map((row, index) => <div className="subtask-fields-row" key={row.key}>
      <input type="hidden" name="subtask-id" value={row.id}/>
      <label>이름
        <input name="subtask-title" aria-label={`하위 할 일 이름 ${index + 1}`} value={row.title}
          ref={index === rows.length - 1 ? lastTitle : undefined}
          onChange={(event) => updateRow(row.key, {title: event.target.value})}
          onPaste={(event) => pasteTitles(event, row.key)}/>
      </label>
      <label>실행일
        <input type="date" name="subtask-day" aria-label={`하위 할 일 실행일 ${index + 1}`} defaultValue={row.day}/>
      </label>
      <button type="button" className="icon-btn" aria-label={`하위 할 일 ${index + 1} 제거`}
        onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>
        <Icon name="close" size={17}/>
      </button>
    </div>)}
    <button type="button" className="small-btn" onClick={() => {
      focusAddedRow.current = true;
      setRows((current) => [...current, subtaskDraft()]);
    }}><Icon name="plus" size={16}/>하위 할 일 추가</button>
  </fieldset>;
}

export default function TaskEditorFields({ task, form, goals, categories, projects, selected, onCreateCategory }) {
  const [projectId, setProjectId] = useState(task?.projectId ?? form.projectId ?? "");
  const [showOnSchedule, setShowOnSchedule] = useState(() =>
    task ? isOnPersonalSchedule(task) : !form.projectId);
  const [due, setDue] = useState(task?.due ?? "");
  const [repeat, setRepeat] = useState(form.routineFrequency ?? "");
  const repeatHint = form.routineFrequency
    ? (repeat === form.routineFrequency ? "내용 변경은 이 회차에 적용됩니다." : "반복 변경은 이 회차부터 적용됩니다.")
    : {
      weekly: "실행 예정일과 같은 요일에 반복됩니다.",
      monthly: "같은 날짜에 반복되며, 해당 날짜가 없는 달에는 말일에 표시됩니다.",
    }[repeat];

  return <>
    <label>
      할 일 이름
      <input data-initial-focus name="title" required maxLength={80} defaultValue={task?.title ?? ""}/>
    </label>
    <div className="form-grid">
      <label>실행 예정일<input name="day" type="date" required={Boolean(repeat)} defaultValue={task?.day ?? form.day ?? selected} /></label>
      <label>마감일<input name="due" type="date" value={due} onChange={(event) => setDue(event.target.value)} /></label>
    </div>
    <ReminderFields disabled={!due} initialDays={task?.reminderDays}/>
    <div>
      <label>
        반복
        <Select name="repeat" value={repeat} onChange={event => setRepeat(event.target.value)}
          aria-describedby={repeatHint ? "task-repeat-hint" : undefined}>
          <option value="">반복 안 함</option>
          {Object.entries(ROUTINE_FREQUENCIES).map(([frequency, label]) =>
            <option key={frequency} value={frequency}>{label}</option>)}
        </Select>
      </label>
      {repeatHint && <small className="date-line" id="task-repeat-hint">{repeatHint}</small>}
    </div>
    <div className="form-grid">
      <label>
        연결할 목표
        <Select name="goal" defaultValue={task?.goal ?? form.goal ?? ""}>
          <option value="">선택 안 함</option>
          {goals.map(goal => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
        </Select>
      </label>
      <label>
        예상 소요 시간 (분)
        <input name="minutes" type="number" min={1} max={1440} defaultValue={task?.minutes || ""} />
      </label>
    </div>
    <CategoryField categories={categories} initialCategory={task?.category ?? form.category ?? ""} onCreateCategory={onCreateCategory} />
    {projects.length > 0 && (
      <label>프로젝트
        <Select name="projectId" value={projectId} onChange={event => setProjectId(event.target.value)}>
          <option value="">연결 안 함</option>
          {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
        </Select>
      </label>
    )}
    {(projectId || task?.hiddenFromSchedule === true) && <PersonalScheduleField checked={showOnSchedule}
      onChange={event => setShowOnSchedule(event.target.checked)}/>}
    <SubtaskFields subtasks={task?.subtasks}/>
  </>;
}

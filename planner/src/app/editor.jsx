import { useEffect, useRef, useState } from "react";
import Icon from "../shared/ui/icons";
import Select from "../shared/ui/select";
import { categoryIcon } from "../features/categories/category-data";
import { CategoryAppearance, CategoryField } from "../features/categories/category-fields";
import { isOnPersonalSchedule } from "../features/tasks/task-data";
import TaskEditorFields, { PersonalScheduleField } from "../features/tasks/task-editor-fields";
import { ROUTINE_FREQUENCIES } from "../features/routines/routine-data";

const deletePrompts = {
  deleteTask: {
    heading: "일정 삭제",
    description: " 및 연결된 시간 배정을 삭제할까요? 삭제 후에는 복원할 수 없습니다.",
  },
  deleteTasks: {
    heading: "선택한 일정 삭제",
    description: "와 연결된 시간 배정을 삭제할까요? 삭제 후에는 복원할 수 없습니다.",
  },
  deleteCategory: {
    heading: "카테고리 삭제",
    description: " 카테고리를 삭제할까요? 연결된 일정은 카테고리 없이 유지됩니다.",
  },
  deleteGoal: {
    heading: "목표 삭제",
    description: " 목표를 삭제할까요? 직접 연결된 할 일은 목표 연결이 해제됩니다. 하위 목표가 있다면 독립 목표로 남습니다.",
  },
  deleteBlock: {
    heading: "시간 배정 삭제",
    description: " 시간 배정을 삭제할까요? 연결된 할 일은 목록에 남습니다.",
  },
  deleteProject: {
    heading: "프로젝트 삭제",
    description: " 프로젝트와 회고를 삭제할까요? 삭제 후에는 복원할 수 없습니다. 연결된 할 일과 체크 기록은 보존되고, 내 일정 표시 설정도 유지됩니다.",
  },
  deleteProjectReview: {
    heading: "회고 삭제",
    description: " 회고를 삭제할까요? 삭제 후에는 복원할 수 없습니다.",
  },
  deleteEndedRoutine: {
    heading: "종료한 루틴 삭제",
    description: " 루틴을 삭제할까요? 저장된 할 일과 완료 기록은 유지됩니다.",
  },
};

function ActiveEditor({
  form, tasks, goals, categories, projects = [], linkableTasks = [], selected, mode, monthEnd, year,
  onSubmit, onClose, onCreateCategory, error,
}) {
  const dialog = useRef(null);
  const task = form.kind === "task" ? tasks.find(item => item.id === form.id) : undefined;
  const goal = form.kind === "goal" ? goals.find(item => item.id === form.id) : undefined;
  const isCategory = form.kind === "category";
  const isProject = form.kind === "project";
  const isProjectReview = form.kind === "projectReview";
  const isLinkingProjectTask = form.kind === "linkProjectTask";
  const isRoutine = form.kind === "routine";
  const isEditingRoutine = isRoutine && Boolean(form.id);
  const category = isCategory ? categories.find(item => item.id === form.id) : undefined;
  const [categoryTone, setCategoryTone] = useState(category?.tone ?? "blue");
  const [selectedIcon, setSelectedIcon] = useState(() => categoryIcon(category?.icon));
  const [showLinkedTaskOnSchedule, setShowLinkedTaskOnSchedule] = useState(true);
  const [repeat, setRepeat] = useState(form.frequency ?? "daily");
  const isBlock = form.kind === "block";
  const isMoveToday = form.kind === "moveToday";
  const isMovingItems = form.kind === "moveItems";
  const isMovingItemsTimes = form.kind === "moveItemsTimes";
  const isAdjustingTimes = isMoveToday || isMovingItemsTimes;
  const movesToTomorrow = form.destination === "tomorrow";
  const moveItemsLabel = movesToTomorrow ? "내일로 미루기" : "오늘로 옮기기";
  const [moveSelection, setMoveSelection] = useState(() => new Set());
  const isStoppingRoutineSeries = form.kind === "stopRoutineSeries";
  const isStoppingRoutine = form.kind === "stopRoutine" || isStoppingRoutineSeries;
  const isBulkDeleting = form.kind === "deleteTasks";
  const isDeletingOccurrence = form.kind === "deleteTask" && form.isRoutine;
  const confirmPrompt = isStoppingRoutine ? {
    heading: "반복 종료",
    description: isStoppingRoutineSeries
      ? ` 루틴의 반복을 ${form.cutoffLabel}부터 종료할까요? 그날부터 예정된 회차 중 저장한 미완료 할 일은 휴지통으로 옮기고, 완료 기록은 보관합니다.`
      : `의 ${form.cutoffLabel} 회차부터 반복을 종료할까요? 선택한 회차와 이후에 저장된 미완료 회차는 휴지통으로 옮기고, 완료 기록은 보관합니다.`,
  } : deletePrompts[form.kind];
  const specificHeading = {
    project: form.id ? "프로젝트 수정" : "프로젝트 추가",
    duplicateProject: "프로젝트 복제",
    projectReview: form.id ? "회고 수정" : "회고 작성",
    linkProjectTask: "기존 할 일 연결",
    moveToday: "오늘 하기",
    moveItems: movesToTomorrow ? moveItemsLabel : "어제 미완료 항목 가져오기",
    moveItemsTimes: movesToTomorrow ? "내일 시간 배정" : "오늘 시간 배정",
  }[form.kind];
  const heading = confirmPrompt?.heading ?? specificHeading ?? (isBlock
    ? (form.id ? "시간 블록 수정" : "시간 배정")
    : form.kind === "task"
      ? (form.id ? "할 일 수정" : "할 일 추가")
      : isRoutine ? (isEditingRoutine ? "루틴 수정" : "루틴 추가")
        : isCategory ? (form.id ? "카테고리 수정" : "카테고리 추가") : goal ? "목표 수정" : "목표 추가");
  const routineRepeatHint = {
    weekly: "시작일과 같은 요일에 반복됩니다.",
    monthly: "같은 날짜에 반복되며, 해당 날짜가 없는 달에는 말일에 표시됩니다.",
  }[repeat];

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    element.querySelector("[data-initial-focus]")?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="planner-editor-title"
      aria-describedby={confirmPrompt ? "editor-confirm-description" : isAdjustingTimes ? "move-time-description"
        : isMovingItems ? "move-items-description" : isEditingRoutine ? "routine-edit-description"
          : isProjectReview ? "project-review-visibility" : undefined}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form className="editor-form" onSubmit={onSubmit}>
        <div className="dialog-head">
          <h2 id="planner-editor-title">{heading}</h2>
          <button type="button" aria-label="닫기" className="icon-btn" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </div>
        {confirmPrompt && <div id="editor-confirm-description" className="delete-description">
          <p><strong>{isBulkDeleting ? `선택한 일정 ${form.ids.length}개` : `‘${form.title}’`}</strong>{isDeletingOccurrence
            ? "의 이 회차와 연결된 시간 배정을 삭제할까요? 삭제 후에는 복원할 수 없습니다."
            : confirmPrompt.description}</p>
          {(isDeletingOccurrence || (isBulkDeleting && form.isRoutine)) && <p className="date-line">
            {isBulkDeleting && "반복 일정은 선택한 회차만 삭제됩니다. "}
            앞으로의 반복을 멈추려면 루틴 탭에서 ‘반복 종료’를 선택하세요.
          </p>}
        </div>}
        {isMovingItems && <>
          <p id="move-items-description" className="date-line">
            {movesToTomorrow ? "내일로 미룰" : "오늘로 옮길"} 할 일을 선택해 주세요. 마감일은 유지돼요.
          </p>
          <ul className="carry-candidates">
            {form.candidates.map(({key, title, parentTitle}, index) => <li key={key}>
              <label className="carry-candidate">
                <input type="checkbox" name="move-item" value={key} checked={moveSelection.has(key)}
                  data-initial-focus={index === 0 ? "" : undefined} onChange={(event) => {
                    const checked = event.target.checked;
                    setMoveSelection((current) => {
                      const next = new Set(current);
                      if (checked) next.add(key);
                      else next.delete(key);
                      return next;
                    });
                  }}/>
                <span className="carry-candidate-text">{title}{parentTitle && <small>{parentTitle}</small>}</span>
              </label>
            </li>)}
          </ul>
        </>}
        {isAdjustingTimes && <>
          <div id="move-time-description" className="delete-description">
            {isMoveToday && <p><strong>{form.title}</strong></p>}
            {!error && <p className="date-line">{form.message}</p>}
          </div>
          {form.blocks.map((block, index) => {
            const originalTime = `${block.start}–${block.end}`;
            const blockTitle = isMovingItemsTimes ? block.title : "";
            return <div key={block.id} role="group"
              aria-label={`${blockTitle ? blockTitle + " " : ""}기존 ${originalTime} 배정 시간`}>
              {blockTitle && <p><strong>{blockTitle}</strong></p>}
              {(isMovingItemsTimes || form.blocks.length > 1) && <p className="date-line">기존 {originalTime}</p>}
              <div className="form-grid">
                <label>시작<input data-initial-focus={index === 0 ? "" : undefined}
                  name={"start:" + block.id} type="time" required defaultValue={block.start}/></label>
                <label>종료<input name={"end:" + block.id} type="time" required defaultValue={block.end}/></label>
              </div>
            </div>;
          })}
        </>}
        {isRoutine && <>
          {isEditingRoutine && <p className="date-line" id="routine-edit-description">
            설정은 선택한 날부터 적용됩니다. 새 반복 일정에 포함되지 않는 저장된 미완료 할 일은 휴지통으로 옮기고, 완료 기록은 보관합니다.
          </p>}
          <label>
            루틴 이름
            <input data-initial-focus name="title" required maxLength={80} defaultValue={form.title ?? ""}/>
          </label>
          <div className="form-grid">
            <label>
              {isEditingRoutine ? "적용 시작일" : "시작일"}
              <input name="day" type="date" required min={form.minDay} defaultValue={form.day ?? selected}/>
            </label>
            <label>
              반복
              <Select name="repeat" required value={repeat} onChange={event => setRepeat(event.target.value)}
                aria-describedby={routineRepeatHint ? "routine-repeat-hint" : undefined}>
                {Object.entries(ROUTINE_FREQUENCIES).map(([frequency, label]) =>
                  <option key={frequency} value={frequency}>{label}</option>)}
              </Select>
            </label>
          </div>
          {routineRepeatHint && <small className="date-line" id="routine-repeat-hint">{routineRepeatHint}</small>}
          <CategoryField categories={categories} initialCategory={form.category ?? ""} onCreateCategory={onCreateCategory}/>
        </>}
        {isProject && <>
          <label>프로젝트 이름
            <input data-initial-focus name="title" required maxLength={80} defaultValue={form.title ?? ""}/>
          </label>
          <label>프로젝트 메모
            <textarea name="description" rows={4} maxLength={2000} defaultValue={form.description ?? ""}/>
          </label>
        </>}
        {form.kind === "duplicateProject" && <fieldset className="subtask-fields">
          <legend>‘{form.title}’ 복사본의 완료 상태</legend>
          <label className="carry-candidate">
            <input type="radio" name="completion" value="keep" defaultChecked data-initial-focus/>완료 상태 유지
          </label>
          <label className="carry-candidate">
            <input type="radio" name="completion" value="reset"/>할 일과 체크리스트를 미완료로 시작
          </label>
        </fieldset>}
        {isProjectReview && <>
          <p className="date-line" id="project-review-visibility">이 회고는 나만 볼 수 있어요.</p>
          <label>회고 제목
            <input data-initial-focus name="title" required maxLength={80} defaultValue={form.title ?? ""}/>
          </label>
          <label>회고 날짜
            <input name="day" type="date" required defaultValue={form.day ?? selected}/>
          </label>
          <label>회고 내용
            <textarea name="body" rows={7} required maxLength={10000} defaultValue={form.body ?? ""}/>
          </label>
        </>}
        {isLinkingProjectTask && (linkableTasks.length ? <>
          <label>할 일
            <Select data-initial-focus name="task" required defaultValue="" onChange={(event) => {
              const selectedTask = linkableTasks.find((item) => item.id === event.target.value);
              if (selectedTask) setShowLinkedTaskOnSchedule(isOnPersonalSchedule(selectedTask));
            }}>
              <option value="" disabled>할 일 선택</option>
              {linkableTasks.map(item => <option value={item.id} key={item.id}>
                {item.title}{item.day ? " · " + item.day : ""}
              </option>)}
            </Select>
          </label>
          <PersonalScheduleField checked={showLinkedTaskOnSchedule}
            onChange={event => setShowLinkedTaskOnSchedule(event.target.checked)}/>
        </> : <p className="date-line" role="status">연결할 수 있는 할 일이 없어요.</p>)}
        {form.kind === "task" && <TaskEditorFields task={task} form={form} goals={goals}
          categories={categories} projects={projects} selected={selected} onCreateCategory={onCreateCategory}/>}
        {form.kind === "goal" && <label>
          목표 이름
          <input data-initial-focus name="title" required maxLength={80} defaultValue={goal?.title ?? ""}/>
        </label>}
        {isCategory && <>
          <label>
            카테고리 이름
            <input data-initial-focus name="title" required maxLength={30} defaultValue={category?.name ?? ""}/>
          </label>
          <input type="hidden" name="tone" value={categoryTone}/>
          <input type="hidden" name="icon" value={selectedIcon}/>
          <CategoryAppearance tone={categoryTone} icon={selectedIcon} onToneChange={setCategoryTone} onIconChange={setSelectedIcon}/>
        </>}
        {form.kind === "goal" && (
          <>
            <label>
              목표 날짜
              <input name="date" type="date" required defaultValue={goal?.date ?? form.date ?? (mode === "year" && !form.parent ? year + "-12-31" : monthEnd)} />
            </label>
            {!goal && <label>
              상위 목표
              <Select name="parent" defaultValue={form.parent ?? ""}>
                <option value="">선택 안 함</option>
                {goals.filter(goal => !goal.parent).map(goal => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
              </Select>
            </label>}
          </>
        )}
        {isBlock && (
          <>
            <label>
              할 일
              <Select data-initial-focus name="task" required defaultValue={form.task ?? ""}>
                <option value="" disabled>할 일 선택</option>
                {tasks.map(item => <option key={item.id} value={item.id}>
                  {item.title}{item.routineDate && item.day ? " · " + item.day : ""}
                  {item.routineDate && item.day && item.routineDate !== item.day ? " (" + item.routineDate + " 회차)" : ""}
                </option>)}
              </Select>
            </label>
            <label>날짜<input name="day" type="date" required defaultValue={form.day ?? selected} /></label>
            <div className="form-grid">
              <label>시작<input name="start" type="time" required defaultValue={form.start ?? "14:00"} /></label>
              <label>종료<input name="end" type="time" required defaultValue={form.end ?? "15:00"} /></label>
            </div>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="small-btn" onClick={onClose} data-initial-focus={confirmPrompt ? "" : undefined}>
            {task ? "닫기" : "취소"}
          </button>
          <button type="submit" className={confirmPrompt ? "danger delete-confirm" : "primary"}
            disabled={(isLinkingProjectTask && !linkableTasks.length) || (isMovingItems && !moveSelection.size)}>
            {isStoppingRoutine ? "반복 종료" : confirmPrompt ? "삭제" : isMoveToday ? "오늘 하기"
              : isMovingItems || isMovingItemsTimes ? moveItemsLabel : isLinkingProjectTask ? "연결"
                : form.kind === "duplicateProject" ? "복제" : "저장"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function Editor(props) {
  const { form } = props;
  return form && <ActiveEditor key={form.kind + ":" + (form.id ?? "new")} {...props} />;
}

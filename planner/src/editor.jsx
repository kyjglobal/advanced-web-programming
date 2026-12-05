import { useEffect, useRef, useState } from "react";
import Icon from "./icons";

const categoryTones = [
  ["blue", "파란색"],
  ["green", "초록색"],
  ["orange", "주황색"],
  ["violet", "보라색"],
  ["gray", "회색"],
];

function Select({ fieldRef, children, ...props }) {
  return <span className="select-wrap">
    <select ref={fieldRef} {...props}>{children}</select>
    <Icon name="chevron" size={17}/>
  </span>;
}

function CategorySwatches({ tone, onChange }) {
  return <div className="swatches" role="group" aria-label="카테고리 색상">
    {categoryTones.map(([value, label]) => <button key={value} type="button" className={"swatch " + value}
      aria-label={label} aria-pressed={value === tone} title={label} onClick={() => onChange(value)}/>)}
  </div>;
}

function CategoryField({ categories, initialCategory, onCreateCategory }) {
  const [selected, setSelected] = useState(initialCategory);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("");
  const [tone, setTone] = useState("blue");
  const [error, setError] = useState("");
  const select = useRef(null);
  const addButton = useRef(null);

  function saveCategory() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("카테고리 이름을 입력해 주세요.");
      return;
    }
    const id = onCreateCategory(trimmed, tone);
    if (!id) {
      setError("이미 사용 중인 이름입니다.");
      return;
    }
    setSelected(id);
    setExpanded(false);
    select.current?.focus();
  }

  return (
    <>
      <label>
        카테고리
        <Select fieldRef={select} name="category" value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">선택 안 함</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </Select>
      </label>
      <button
        ref={addButton}
        type="button"
        className="text-btn category-create"
        aria-expanded={expanded}
        onClick={() => {
          setName("");
          setTone("blue");
          setError("");
          setExpanded(!expanded);
        }}
      >
        <Icon name="plus" size={16} /> 새 카테고리
      </button>
      {expanded && (
        <div className="category-creator" role="group" aria-label="새 카테고리">
          <label>
            카테고리 이름
            <input
              autoFocus
              value={name}
              maxLength={30}
              onChange={event => {
                setName(event.target.value);
                setError("");
              }}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  saveCategory();
                }
              }}
            />
          </label>
          <CategorySwatches tone={tone} onChange={setTone}/>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button type="button" className="small-btn" onClick={() => {
              setExpanded(false);
              addButton.current?.focus();
            }}>취소</button>
            <button type="button" className="primary" onClick={saveCategory}>카테고리 저장</button>
          </div>
        </div>
      )}
    </>
  );
}

function ActiveEditor({ form, tasks, goals, categories, selected, mode, monthEnd, year, onSubmit, onClose, onDeleteBlock, onTrashTask, onCreateCategory, onDeleteCategory, error }) {
  const dialog = useRef(null);
  const task = form.kind === "task" ? tasks.find(item => item.id === form.id) : undefined;
  const category = form.kind === "category" ? categories.find(item => item.id === form.id) : undefined;
  const [categoryTone, setCategoryTone] = useState(category?.tone ?? "blue");
  const isBlock = form.kind === "block";
  const isTaskDelete = form.kind === "deleteTask";
  const isCategoryDelete = form.kind === "deleteCategory";
  const isDelete = isTaskDelete || isCategoryDelete;
  const heading = isBlock
    ? (form.id ? "시간 블록 수정" : "시간 배정")
    : form.kind === "task"
      ? (form.id ? "할 일 수정" : "할 일 추가")
      : isTaskDelete ? "일정 삭제" : isCategoryDelete ? "카테고리 삭제" : category ? "카테고리 수정" : "목표 추가";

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
      aria-describedby={isDelete ? "delete-description" : undefined}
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
        {isDelete && <p id="delete-description" className="delete-description">
          <strong>‘{form.title}’</strong>{isTaskDelete
            ? " 및 연결된 시간 배정을 삭제할까요? 삭제 후에는 복원할 수 없습니다."
            : " 카테고리를 삭제할까요? 연결된 일정은 카테고리 없이 유지됩니다."}
        </p>}
        {(form.kind === "task" || form.kind === "goal") && (
          <label>
            {form.kind === "task" ? "할 일 이름" : "목표 이름"}
            <input data-initial-focus name="title" required maxLength={80} defaultValue={task?.title ?? ""} />
          </label>
        )}
        {category && <>
          <label>
            카테고리 이름
            <input data-initial-focus name="title" required maxLength={30} defaultValue={category.name}/>
          </label>
          <input type="hidden" name="tone" value={categoryTone}/>
          <CategorySwatches tone={categoryTone} onChange={setCategoryTone}/>
        </>}
        {form.kind === "task" && (
          <>
            <div className="form-grid">
              <label>실행 예정일<input name="day" type="date" defaultValue={task?.day ?? form.day ?? selected} /></label>
              <label>마감일<input name="due" type="date" defaultValue={task?.due ?? ""} /></label>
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
            <label>
              하위 할 일
              <textarea
                name="subtasks"
                rows={2}
                placeholder="할 일을 한 줄에 하나씩 입력"
                defaultValue={task?.subtasks?.map(item => item.title).join("\n") ?? ""}
              />
            </label>
          </>
        )}
        {form.kind === "goal" && (
          <>
            <label>
              목표 날짜
              <input name="date" type="date" required defaultValue={mode === "year" && !form.parent ? year + "-12-31" : monthEnd} />
            </label>
            <label>
              상위 목표
              <Select name="parent" defaultValue={form.parent ?? ""}>
                <option value="">선택 안 함</option>
                {goals.filter(goal => !goal.parent).map(goal => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
              </Select>
            </label>
          </>
        )}
        {isBlock && (
          <>
            <label>
              할 일
              <Select data-initial-focus name="task" required defaultValue={form.task ?? ""}>
                <option value="" disabled>할 일 선택</option>
                {tasks.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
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
          {isBlock && form.id && <button type="button" className="danger" onClick={() => onDeleteBlock(form.id)}>시간 배정 삭제</button>}
          {task && <button type="button" className="danger" onClick={() => onTrashTask(task.id)}>일정 취소</button>}
          {category && <button type="button" className="danger" onClick={() => onDeleteCategory(category)}>카테고리 삭제</button>}
          <button type="button" className="small-btn" onClick={onClose} data-initial-focus={isDelete ? "" : undefined}>
            {task ? "닫기" : "취소"}
          </button>
          <button type="submit" className={isDelete ? "danger delete-confirm" : "primary"}>
            {isDelete ? "삭제" : "저장"}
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

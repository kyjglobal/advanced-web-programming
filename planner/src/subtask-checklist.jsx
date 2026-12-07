import { useLayoutEffect, useRef, useState } from "react";
import Icon from "./icons";
import { shortDate } from "./planner-data";
import { isPlannerDate } from "./routine-data";

function dropIndex(list, id, pointerY) {
  const otherRows = Array.from(list.children).filter((row) => row.dataset.subtaskId !== id);
  const before = otherRows.findIndex((row) => {
    const {top, height} = row.getBoundingClientRect();
    return pointerY < top + height / 2;
  });
  return before === -1 ? otherRows.length : before;
}

export default function SubtaskChecklist({task, subtasks = task.subtasks, today, onToggle, onReorder}) {
  const list = useRef(null);
  const pointerDrag = useRef(null);
  const focusAfterMove = useRef(null);
  const [drag, setDrag] = useState(null);
  const [announcement, setAnnouncement] = useState("");

  useLayoutEffect(() => {
    focusAfterMove.current?.focus({preventScroll: true});
    focusAfterMove.current = null;
  }, [subtasks]);

  function move(id, index) {
    const item = subtasks.find((subtask) => subtask.id === id);
    if (!item || subtasks[index]?.id === id) return;
    onReorder(id, index);
    setAnnouncement(`${item.title}, ${index + 1}번째`);
  }

  function startDrag(event, id, index) {
    if (event.button !== 0 || pointerDrag.current) return;
    list.current.setPointerCapture(event.pointerId);
    pointerDrag.current = {id, pointerId: event.pointerId};
    setDrag({id, index});
  }

  function moveDrag(event) {
    const current = pointerDrag.current;
    if (current?.pointerId !== event.pointerId) return;
    const index = dropIndex(event.currentTarget, current.id, event.clientY);
    setDrag((previous) => !previous || previous.index === index ? previous : {...previous, index});
  }

  function finishDrag(event, commit) {
    const current = pointerDrag.current;
    if (current?.pointerId !== event.pointerId) return;
    pointerDrag.current = null;
    setDrag(null);
    if (!commit) return;
    const {left, right} = event.currentTarget.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right) return;
    move(current.id, dropIndex(event.currentTarget, current.id, event.clientY));
  }

  function moveWithKeyboard(event, id, index) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step || pointerDrag.current) return;
    event.preventDefault();
    const next = index + step;
    if (next < 0 || next >= subtasks.length) return;
    focusAfterMove.current = event.currentTarget;
    move(id, next);
  }

  let drop = null;
  if (drag && subtasks[drag.index]?.id !== drag.id) {
    const otherItems = subtasks.filter((subtask) => subtask.id !== drag.id);
    const before = otherItems[drag.index];
    drop = {id: (before ?? otherItems.at(-1))?.id, position: before ? "before" : "after"};
  }

  return <>
    <ul ref={list} className="subtasks" aria-label={task.title + " 하위 할 일"}
      onPointerMove={moveDrag} onPointerUp={(event) => finishDrag(event, true)}
      onPointerCancel={(event) => finishDrag(event, false)}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) finishDrag(event, false);
      }}>
      {subtasks.map((subtask, index) => <li key={subtask.id} className="subtask-row" data-subtask-id={subtask.id}
        data-dragging={drag?.id === subtask.id || undefined}
        data-drop-position={drop?.id === subtask.id ? drop.position : undefined}>
        <label className={subtask.done ? "checked" : undefined}>
          <input type="checkbox" checked={subtask.done} onChange={() => onToggle(subtask.id)}/>
          {subtask.title}
        </label>
        {isPlannerDate(subtask.day) && <time className="subtask-date" dateTime={subtask.day} title="실행일">
          {shortDate(subtask.day, subtask.day.slice(0, 4) !== today.slice(0, 4))}
        </time>}
        {subtasks.length > 1 && <button type="button" className="subtask-drag-handle"
          aria-label={subtask.title + " 순서 변경"} aria-keyshortcuts="ArrowUp ArrowDown"
          title="드래그 또는 위아래 방향키로 순서 변경"
          onPointerDown={(event) => startDrag(event, subtask.id, index)}
          onKeyDown={(event) => moveWithKeyboard(event, subtask.id, index)}>
          <Icon name="grip" size={16}/>
        </button>}
      </li>)}
    </ul>
    <p className="visually-hidden" role="status">{announcement}</p>
  </>;
}

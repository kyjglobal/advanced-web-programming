import { useLayoutEffect, useRef, useState } from "react";
import Icon from "../shared/ui/icons";

const orderKey = "gyeol-navigation-order";
const views = new Map([
  ["calendar", {icon: "calendar", label: "캘린더"}],
  ["day", {icon: "sun", label: "계획"}],
  ["year", {icon: "target", label: "목표"}],
  ["routines", {icon: "restore", label: "루틴"}],
  ["review", {icon: "journal", label: "일기"}],
  ["statistics", {icon: "activity", label: "통계"}],
  ["completed", {icon: "check", label: "완료한 계획"}],
  ["trash", {icon: "trash", label: "휴지통"}],
]);

function readOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(orderKey));
    if (Array.isArray(saved)) {
      const renamed = {all: "calendar", week: "day", month: "day"};
      const existing = saved.map((id) => typeof id === "string" && Object.hasOwn(renamed, id) ? renamed[id] : id)
        .filter((id) => views.has(id));
      const defaults = [...views.keys()].filter((id) => !["routines", "statistics", "completed"].includes(id));
      const order = [...new Set([...existing, ...defaults])];
      if (!order.includes("routines")) order.splice(order.indexOf("review"), 0, "routines");
      if (!order.includes("completed")) order.splice(order.indexOf("trash"), 0, "completed");
      if (!order.includes("statistics")) order.splice(order.indexOf("completed"), 0, "statistics");
      return order;
    }
  } catch {
    // The stored order may be invalid or storage may be unavailable.
  }
  return [...views.keys()];
}

function moveItem(order, id, to) {
  const next = order.filter((item) => item !== id);
  next.splice(to, 0, id);
  return next;
}

export default function SidebarNav({mode, onSelect}) {
  const [order, setOrder] = useState(readOrder);
  const [reordering, setReordering] = useState(false);
  const [draggedId, setDraggedId] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const navigation = useRef(null);
  const drag = useRef(null);
  const focusAfterMove = useRef(null);
  const previousTops = useRef(null);
  const rowAnimations = useRef(new WeakMap());

  useLayoutEffect(() => {
    focusAfterMove.current?.focus({preventScroll: true});
    focusAfterMove.current = null;

    const positions = previousTops.current;
    previousTops.current = null;
    for (const row of navigation.current.children) {
      rowAnimations.current.get(row)?.cancel();
      const oldTop = positions?.get(row);
      if (oldTop === undefined) continue;
      const distance = oldTop - row.getBoundingClientRect().top;
      if (Math.abs(distance) < 1) continue;
      rowAnimations.current.set(row, row.animate(
        [{transform: `translateY(${distance}px)`}, {transform: "translateY(0)"}],
        {duration: 170, easing: "ease-out"},
      ));
    }
  }, [order]);

  function updateOrder(next) {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      previousTops.current = new Map(Array.from(navigation.current.children,
        (row) => [row, row.getBoundingClientRect().top]));
    }
    setOrder(next);
  }

  function saveOrder(next, id) {
    setAnnouncement(`${views.get(id).label} ${next.indexOf(id) + 1}번째`);
    try {
      localStorage.setItem(orderKey, JSON.stringify(next));
    } catch {
      // Reordering still works for the current session without storage.
    }
  }

  function startDrag(event, id) {
    if (event.button !== 0 || drag.current) return;
    navigation.current.setPointerCapture(event.pointerId);
    drag.current = {pointerId: event.pointerId, id, initialOrder: order, order};
    setDraggedId(id);
  }

  function moveDrag(event) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    const list = event.currentTarget;
    const listTop = list.getBoundingClientRect().top - list.scrollTop;
    const position = Array.from(list.children).filter((row) => {
      if (row.dataset.navId === current.id) return false;
      return event.clientY > listTop + row.offsetTop + row.offsetHeight / 2;
    }).length;
    if (position === current.order.indexOf(current.id)) return;
    current.order = moveItem(current.order, current.id, position);
    updateOrder(current.order);
  }

  function finishDrag(pointerId, commit) {
    const current = drag.current;
    if (current?.pointerId !== pointerId) return;
    drag.current = null;
    setDraggedId(null);
    if (!commit && current.order !== current.initialOrder) updateOrder(current.initialOrder);
    else if (current.order !== current.initialOrder) saveOrder(current.order, current.id);
  }

  function reorderWithKeyboard(event, id) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step || drag.current) return;
    event.preventDefault();
    const position = order.indexOf(id) + step;
    if (position < 0 || position >= order.length) return;
    focusAfterMove.current = event.currentTarget;
    const next = moveItem(order, id, position);
    updateOrder(next);
    saveOrder(next, id);
  }

  return <>
    <div className="planner-nav-header">
      <h2 className="nav-label">계획</h2>
      <button type="button" className="text-btn planner-reorder-toggle" aria-pressed={reordering} onClick={() => {
        if (drag.current) finishDrag(drag.current.pointerId, false);
        setReordering(!reordering);
      }}>{reordering ? "완료" : "순서 변경"}</button>
    </div>
    <nav className="planner-links" data-reordering={reordering} aria-label="플래너 화면" ref={navigation}
      onPointerMove={moveDrag} onPointerUp={(event) => finishDrag(event.pointerId, true)}
      onPointerCancel={(event) => finishDrag(event.pointerId, false)}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) finishDrag(event.pointerId, false);
      }}>
      {order.map((id) => {
        const {icon, label} = views.get(id);
        return <div className="planner-nav-item" key={id} data-nav-id={id} data-dragging={id === draggedId || undefined}>
          <button type="button" className="planner-nav-link" aria-current={mode === id ? "page" : undefined}
            onClick={() => onSelect(id)}><Icon name={icon} size={19}/><span>{label}</span></button>
          {reordering && <button type="button" className="planner-drag-handle" aria-label={label + " 순서 변경"}
            aria-keyshortcuts="ArrowUp ArrowDown" onPointerDown={(event) => startDrag(event, id)}
            onKeyDown={(event) => reorderWithKeyboard(event, id)}><Icon name="grip" size={18}/></button>}
        </div>;
      })}
    </nav>
    <p className="visually-hidden" role="status">{announcement}</p>
  </>;
}

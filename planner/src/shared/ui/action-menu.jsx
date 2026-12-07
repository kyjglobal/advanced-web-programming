import { useLayoutEffect, useRef, useState } from "react";
import Icon from "./icons";

export default function ActionMenu({label, items}) {
  const [expanded, setExpanded] = useState(false);
  const [position, setPosition] = useState({top: 4, left: 4});
  const container = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);

  useLayoutEffect(() => {
    if (!expanded) return;

    function placePanel() {
      const anchor = trigger.current.getBoundingClientRect();
      const menu = panel.current.getBoundingClientRect();
      const {clientWidth, clientHeight} = document.documentElement;
      const gap = 4;
      const below = anchor.bottom + gap;
      const maxTop = clientHeight - menu.height - gap;
      const preferredTop = below <= maxTop ? below : anchor.top - menu.height - gap;
      const top = Math.max(gap, Math.min(preferredTop, maxTop));
      const left = Math.max(gap, Math.min(anchor.right - menu.width, clientWidth - menu.width - gap));
      setPosition((current) => current.top === top && current.left === left ? current : {top, left});
    }

    function closeOnOutsideClick(event) {
      if (!container.current?.contains(event.target)) setExpanded(false);
    }

    placePanel();
    window.addEventListener("resize", placePanel);
    window.addEventListener("scroll", placePanel, true);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      window.removeEventListener("resize", placePanel);
      window.removeEventListener("scroll", placePanel, true);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [expanded]);

  function close() {
    trigger.current.focus({preventScroll: true});
    setExpanded(false);
  }

  return <div className="action-menu" ref={container}
    onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
    }}
    onKeyDown={(event) => {
      if (event.key === "Escape" && expanded) {
        event.preventDefault();
        close();
      }
    }}>
    <button type="button" className="icon-btn outline" ref={trigger} aria-label={label}
      title="더보기" aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>
      <Icon name="more" size={18}/>
    </button>
    {expanded && <div className="action-menu-panel" ref={panel} style={position}>
      {items.map((item) => <button key={item.label} type="button" className={item.danger ? "danger" : "text-btn"}
        onClick={() => {
          close();
          item.onSelect();
        }}>
        <Icon name={item.icon} size={16}/>{item.label}
      </button>)}
    </div>}
  </div>;
}

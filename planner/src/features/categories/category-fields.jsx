import { useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import Select from "../../shared/ui/select";
import { CATEGORY_ICONS } from "./category-data";

const categoryTones = [
  ["blue", "파란색"],
  ["green", "초록색"],
  ["orange", "주황색"],
  ["violet", "보라색"],
  ["gray", "회색"],
];

export function CategoryAppearance({ tone, icon, onToneChange, onIconChange }) {
  return <>
    <div className="category-option">
      <span>색상</span>
      <div className="swatches" role="group" aria-label="카테고리 색상">
        {categoryTones.map(([value, label]) => <button key={value} type="button" className={"swatch " + value}
          aria-label={label} aria-pressed={value === tone} title={label} onClick={() => onToneChange(value)}/>)}
      </div>
    </div>
    <div className="category-option">
      <span>아이콘</span>
      <div className="category-icon-options" role="group" aria-label="카테고리 아이콘" data-tone={tone}>
        {Object.entries(CATEGORY_ICONS).map(([value, label]) => <button key={value} type="button"
          className="category-icon-option" aria-label={label} aria-pressed={value === icon}
          title={label} onClick={() => onIconChange(value)}><Icon name={value} size={19}/></button>)}
      </div>
    </div>
  </>;
}

export function CategoryField({ categories, initialCategory, onCreateCategory }) {
  const [selected, setSelected] = useState(initialCategory);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("");
  const [tone, setTone] = useState("blue");
  const [icon, setIcon] = useState("tag");
  const [error, setError] = useState("");
  const select = useRef(null);
  const addButton = useRef(null);

  function saveCategory() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("카테고리 이름을 입력해 주세요.");
      return;
    }
    const id = onCreateCategory(trimmed, tone, icon);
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
          setIcon("tag");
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
          <CategoryAppearance tone={tone} icon={icon} onToneChange={setTone} onIconChange={setIcon}/>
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

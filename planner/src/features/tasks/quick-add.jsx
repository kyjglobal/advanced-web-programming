import { useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import "./quick-add.css";

export default function QuickAdd({onAdd, onOpenInbox}) {
  const dialog = useRef(null);
  const input = useRef(null);
  const [added, setAdded] = useState(0);

  function open() {
    setAdded(0);
    input.current.value = "";
    input.current.setCustomValidity("");
    dialog.current.showModal();
    input.current.focus();
  }

  function submit(event) {
    event.preventDefault();
    const field = input.current;
    const title = field.value.trim();
    if (!title) {
      field.setCustomValidity("할 일 이름을 입력해 주세요.");
      field.reportValidity();
      return;
    }
    onAdd(title);
    setAdded((count) => count + 1);
    field.value = "";
    field.focus();
  }

  return <>
    <button type="button" className="small-btn quick-add-trigger" aria-label="빠른 추가" aria-haspopup="dialog"
      title="빠른 추가" onClick={open}><Icon name="plus" size={18}/><span>빠른 추가</span></button>
    <dialog ref={dialog} className="dialog quick-add-dialog" aria-labelledby="quick-add-title"
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current.close(); }}>
      <form className="editor-form" onSubmit={submit}>
        <div className="dialog-head">
          <h2 id="quick-add-title">빠른 추가</h2>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={() => dialog.current.close()}>
            <Icon name="close" size={18}/>
          </button>
        </div>
        <label>할 일 이름<input ref={input} name="title" required maxLength={80}
          placeholder="예: 발표 자료 찾기" onInput={(event) => event.currentTarget.setCustomValidity("")}/></label>
        <div className="dialog-actions quick-add-actions">
          <button type="button" className="text-btn" onClick={() => { dialog.current.close(); onOpenInbox(); }}>
            정리할 일 보기
          </button>
          <button type="submit" className="primary">추가</button>
        </div>
        <p className="quick-add-feedback" role="status">{added > 0 ? `정리할 일에 ${added}개 추가했어요.` : ""}</p>
      </form>
    </dialog>
  </>;
}

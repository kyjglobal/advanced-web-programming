import { useRef, useState } from "react";
import Icon from "../shared/ui/icons";
import { readBrowserPlanForImport } from "./plan-import";

export default function LocalPlanImport({user, today, onImport}) {
  const dialog = useRef(null);
  const [source, setSource] = useState(null);

  function open() {
    setSource(readBrowserPlanForImport(today));
    dialog.current.showModal();
  }

  return <>
    <button type="button" className="small-btn local-plan-import" aria-haspopup="dialog" onClick={open}>
      <Icon name="restore" size={16}/>브라우저 계획 가져오기
    </button>
    <dialog ref={dialog} className="dialog" aria-labelledby="local-plan-import-title">
      <div className="editor-form">
        <h2 id="local-plan-import-title">브라우저 계획 가져오기</h2>
        {source ? <p>이 브라우저의 계획을 <strong>{user.displayName} ({user.email})</strong> 계정으로 가져옵니다. 계정에 이미 있는 할 일과 기록은 유지됩니다.</p>
          : <p>이 브라우저에 가져올 계획이 없어요.</p>}
        <div className="dialog-actions">
          <button type="button" className="small-btn" onClick={() => dialog.current.close()}>닫기</button>
          {source && <button type="button" className="primary" onClick={() => {
            onImport(source);
            dialog.current.close();
          }}>가져오기</button>}
        </div>
      </div>
    </dialog>
  </>;
}

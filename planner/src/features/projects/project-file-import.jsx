import { useRef, useState } from "react";
import Icon from "../../shared/ui/icons";
import { shortDate } from "../../shared/lib/date";
import { maxProjectFileBytes, parseProjectFile } from "./project-file";

export default function ProjectFileImport({projects, onImport}) {
  const dialog = useRef(null);
  const generation = useRef(0);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const duplicate = file && projects.some((project) => project.importedFileId === file.exportId);

  function open() {
    setFile(null);
    setError("");
    setReading(false);
    dialog.current.querySelector("input").value = "";
    dialog.current.showModal();
  }

  async function read(selected) {
    const request = ++generation.current;
    setFile(null);
    setError("");
    setReading(Boolean(selected));
    if (!selected) return;
    try {
      if (selected.size > maxProjectFileBytes) throw new Error("1MB 이하의 프로젝트 파일을 선택해 주세요.");
      const parsed = parseProjectFile(await selected.text());
      if (request === generation.current) setFile(parsed);
    } catch (error) {
      if (request === generation.current) setError(error.message);
    } finally {
      if (request === generation.current) setReading(false);
    }
  }

  return <>
    <button type="button" className="small-btn project-file-import" aria-haspopup="dialog" onClick={open}>
      <Icon name="restore" size={16}/>파일 가져오기
    </button>
    <dialog ref={dialog} className="dialog" aria-labelledby="project-file-title" onClose={() => { generation.current++; }}>
      <form className="editor-form" onSubmit={(event) => {
        event.preventDefault();
        if (file && !duplicate) {
          dialog.current.close();
          onImport(file);
        }
      }}>
        <div className="dialog-head"><h2 id="project-file-title">프로젝트 파일 가져오기</h2></div>
        <label>프로젝트 파일 (.json)<input type="file" accept=".json,application/json" onChange={(event) => void read(event.target.files[0])}/></label>
        {reading && <p role="status">파일을 읽는 중이에요.</p>}
        {error && <p role="alert" className="form-error">{error}</p>}
        {file && <section className="project-file-preview" aria-label="프로젝트 미리보기">
          <h3>{file.project.title}</h3>
          {file.project.description && <p>{file.project.description}</p>}
          <p className="date-line">할 일 {file.project.tasks.length}개 · 체크리스트 {file.project.tasks.reduce((count, task) => count + task.subtasks.length, 0)}개</p>
          {file.project.tasks.length > 0 && <ul className="project-file-tasks">{file.project.tasks.map((task, index) => <li key={index}>
            <div className="project-file-task-heading"><strong>{task.title}</strong>
              <span className="tag" data-tone={task.done ? "green" : "gray"}>{task.done ? "완료" : "미완료"}</span></div>
            <div className="task-meta">
              {task.day && <span>실행일 <time dateTime={task.day}>{shortDate(task.day, true)}</time></span>}
              {task.due && <span>마감일 <time dateTime={task.due}>{shortDate(task.due, true)}</time></span>}
              {!task.day && !task.due && <span>날짜 미정</span>}
              {task.subtasks.length > 0 && <span>체크리스트 {task.subtasks.filter((item) => item.done).length}/{task.subtasks.length} 완료</span>}
            </div>
          </li>)}</ul>}
        </section>}
        {duplicate && <p role="status">이미 가져온 프로젝트 파일이에요.</p>}
        <div className="dialog-actions">
          <button type="button" className="small-btn" onClick={() => dialog.current.close()}>닫기</button>
          <button type="submit" className="primary" disabled={!file || duplicate || reading}>내 프로젝트에 추가</button>
        </div>
      </form>
    </dialog>
  </>;
}

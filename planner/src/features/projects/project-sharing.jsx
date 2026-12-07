import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../auth/account-api";
import Icon from "../../shared/ui/icons";
import { shortDate } from "../../shared/lib/date";
import "./project-list.css";

function useSharedData(path, accountId) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let request;
    async function refresh() {
      request?.abort();
      const controller = request = new AbortController();
      try {
        const data = await apiRequest(path, {accountId, signal: controller.signal});
        if (!controller.signal.aborted) setResult({data});
      } catch (error) {
        if (!controller.signal.aborted) setResult({error});
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [path, accountId]);
  return result;
}

export default function ProjectSharing({accountId, projectId}) {
  const dialog = useRef(null);
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const path = `projects/${encodeURIComponent(projectId)}/members`;

  async function open() {
    setError("");
    setNotice("");
    setMembers([]);
    setBusy(true);
    dialog.current.showModal();
    try {
      const result = await apiRequest(path, {accountId});
      setMembers(result.members);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function invite(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest(path, {body: {email: form.elements.email.value}, accountId});
      setMembers(result.members);
      form.reset();
      setNotice("프로젝트 보기 권한을 부여했어요.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(memberId) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(`${path}/${encodeURIComponent(memberId)}`, {method: "DELETE", body: {}, accountId});
      setMembers((current) => current.filter((member) => member.id !== memberId));
      setNotice("프로젝트 보기 권한을 해제했어요.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="small-btn project-share-button" aria-haspopup="dialog" disabled={busy} onClick={open}>
      <Icon name="user" size={16}/>공유
    </button>
    <dialog ref={dialog} className="dialog" aria-labelledby="project-sharing-title">
      <div className="editor-form">
        <div className="dialog-head"><h2 id="project-sharing-title">프로젝트 공유</h2>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={() => dialog.current.close()}><Icon name="close" size={20}/></button>
        </div>
        <p>초대한 사람은 프로젝트의 할 일과 체크리스트를 볼 수 있어요. 개인 일정과 일기, 회고에는 접근할 수 없어요.</p>
        <form className="project-invite-form" onSubmit={invite}>
          <label>가입한 이메일<input name="email" type="email" maxLength={254} required/></label>
          <button type="submit" className="primary" disabled={busy}>보기 권한 추가</button>
        </form>
        <ul className="project-members" aria-label="공유 대상">
          {members.map((member) => <li key={member.id}>
            <span><strong>{member.displayName}</strong><small>{member.email}</small></span>
            <button type="button" className="small-btn" disabled={busy} aria-label={`${member.displayName} 권한 해제`}
              onClick={() => revoke(member.id)}>권한 해제</button>
          </li>)}
        </ul>
        {!busy && !members.length && !error && !notice && <p className="date-line">공유 중인 사람이 없어요.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
    </dialog>
  </>;
}

export function SharedProjects({accountId, onOpen}) {
  const result = useSharedData("projects/shared", accountId);
  const projects = result?.data?.projects;
  return <section className="shared-projects" aria-labelledby="shared-projects-title">
    <h2 id="shared-projects-title">받은 프로젝트</h2>
    {!result ? <p className="date-line" role="status">공유 프로젝트를 불러오는 중이에요.</p>
      : result.error ? <p className="form-error" role="alert">{result.error.message}</p>
        : !projects.length ? <p className="panel empty">받은 프로젝트가 없어요.</p>
          : <ul className="project-card-list">
            {projects.map((project) => <li key={`${project.ownerId}:${project.id}`}>
              <button type="button" className="panel project-card" onClick={() => onOpen(project)}>
                <span className="project-card-heading"><span className="project-card-icon"><Icon name="briefcase" size={18}/></span>
                  <strong>{project.title}</strong><Icon name="right" size={16}/></span>
                <span className="project-card-description">{project.ownerName} · 보기 전용</span>
                <span className="project-card-status">{project.completed}/{project.total}개 완료</span>
              </button>
            </li>)}
          </ul>}
  </section>;
}

export function SharedProject({accountId, reference}) {
  const path = `projects/shared/${encodeURIComponent(reference.ownerId)}/${encodeURIComponent(reference.id)}`;
  const result = useSharedData(path, accountId);
  if (!result) return <p role="status">프로젝트를 불러오는 중이에요.</p>;
  if (result.error) return <p className="form-error" role="alert">{result.error.message}</p>;
  const {project} = result.data;
  return <div className="project-workspace shared-project-detail">
    <header className="panel project-overview">
      <h2>{project.title}</h2>
      <p className="date-line">{project.ownerName} · 보기 전용</p>
      {project.description && <p className="project-description">{project.description}</p>}
    </header>
    <section className="panel" aria-label="공유된 할 일">
      {project.tasks.length ? <ul className="task-list">{project.tasks.map((task) => <li key={task.id} className="task-row">
        <div className="shared-task-heading"><strong>{task.title}</strong>
          <span className="tag" data-tone={task.done ? "green" : "gray"}>{task.done ? "완료" : "미완료"}</span></div>
        {(task.day || task.due) && <p className="task-meta">
          {task.day && <span>실행일 {shortDate(task.day)}</span>}{task.due && <span>마감 {shortDate(task.due)}</span>}
        </p>}
        {task.subtasks.length > 0 && <ul className="shared-checklist">{task.subtasks.map((item) => <li key={item.id}>
          <Icon name={item.done ? "check" : "task"} size={15}/><span className="visually-hidden">{item.done ? "완료" : "미완료"} </span>{item.title}
          {item.day && <time className="date-line" dateTime={item.day}>{shortDate(item.day)}</time>}
        </li>)}</ul>}
      </li>)}</ul> : <p className="empty">공유된 할 일이 없어요.</p>}
    </section>
  </div>;
}

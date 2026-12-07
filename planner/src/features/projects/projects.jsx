import ActionMenu from "../../shared/ui/action-menu";
import Icon from "../../shared/ui/icons";
import { compactDate, fromKey } from "../../shared/lib/date";
import "./project-list.css";

export function ProjectList({projects, tasks, onOpenProject}) {
  const counts = new Map();
  for (const task of tasks) {
    if (!task.projectId || task.canceled) continue;
    const count = counts.get(task.projectId) ?? {total: 0, completed: 0};
    count.total += 1;
    if (task.done) count.completed += 1;
    counts.set(task.projectId, count);
  }

  if (projects.length === 0) {
    return <p className="panel empty"><Icon name="briefcase" size={20}/>등록된 프로젝트가 없어요.</p>;
  }

  return <ul className="project-card-list" aria-label="프로젝트 목록">
    {projects.map((project) => {
      const count = counts.get(project.id);
      return <li key={project.id}>
        <button type="button" className="panel project-card" onClick={() => onOpenProject(project.id)}>
          <span className="project-card-heading">
            <span className="project-card-icon"><Icon name="briefcase" size={19}/></span>
            <strong>{project.title}</strong>
            <Icon name="right" size={17}/>
          </span>
          {project.description && <span className="project-card-description">{project.description}</span>}
          <span className="project-card-status">
            {count
              ? <span className="project-progress">
                <progress max={count.total} value={count.completed} aria-hidden="true"/>
                <span>{count.completed}/{count.total}개 완료</span>
              </span>
              : <span className="project-card-empty">할 일 없음</span>}
          </span>
        </button>
      </li>;
    })}
  </ul>;
}

function ProjectReviews({reviews = [], onAddReview, onEditReview, onDeleteReview}) {
  const newestFirst = [...reviews].reverse().sort((first, second) => second.day.localeCompare(first.day));
  return <section className="panel" aria-label="프로젝트 회고">
    <div className="panel-head project-panel-head">
      <p>나만 보기</p>
      <button type="button" className="small-btn" onClick={onAddReview}>
        <Icon name="plus" size={16}/>회고 작성
      </button>
    </div>
    {newestFirst.length ? <ul className="project-reviews">
      {newestFirst.map((review) => <li key={review.id}>
        <article className="project-review">
          <header className="project-review-head">
            <div>
              <time dateTime={review.day}>{review.day.slice(0, 4)}년 {compactDate(fromKey(review.day))}</time>
              <h3>{review.title}</h3>
            </div>
            <ActionMenu label={review.title + " 더보기"} items={[
              {label: "수정", icon: "edit", onSelect: () => onEditReview(review)},
              ...(onDeleteReview ? [{label: "삭제", icon: "trash", danger: true, onSelect: () => onDeleteReview(review)}] : []),
            ]}/>
          </header>
          <p className="project-review-body">{review.body}</p>
        </article>
      </li>)}
    </ul> : <p className="empty">이 프로젝트에 기록한 회고가 없어요.</p>}
  </section>;
}

export default function ProjectWorkspace({
  project, tasks, categoryFilter, onEditProject, onDeleteProject, onAddTask, onLinkTask,
  onAddReview, onEditReview, onDeleteReview, renderRows, sharing, onExport, onDuplicate, section, onSelectSection, importStatus,
}) {
  const completedCount = tasks.filter((task) => task.done).length;
  const orderedTasks = tasks.filter((task) => !categoryFilter || task.category === categoryFilter).sort((first, second) =>
    Number(!first.due) - Number(!second.due) ||
    (first.due || first.day || "9999-99-99").localeCompare(second.due || second.day || "9999-99-99"));
  const pending = orderedTasks.filter((task) => !task.done);
  const completed = orderedTasks.filter((task) => task.done);
  const noTasksMessage = categoryFilter && tasks.length
    ? "이 카테고리에 해당하는 할 일이 없어요."
    : "이 프로젝트에 연결된 할 일이 없어요.";

  return <div className="project-workspace">
    <header className="panel project-overview">
      <div className="project-overview-head">
        <h2>{project.title}</h2>
        <div className="project-overview-actions">{sharing}
          <ActionMenu label={project.title + " 프로젝트 더보기"} items={[
            {label: "프로젝트 수정", icon: "edit", onSelect: onEditProject},
            {label: "파일로 내보내기", icon: "restore", onSelect: onExport},
            {label: "프로젝트 복제", icon: "plus", onSelect: onDuplicate},
            {label: "프로젝트 삭제", icon: "trash", danger: true, onSelect: onDeleteProject},
          ]}/>
        </div>
      </div>
      {project.description && <p className="project-description">{project.description}</p>}
      {importStatus && <p className="date-line" role="status">{importStatus}</p>}
      {tasks.length > 0 && <div className="project-progress">
        <progress max={tasks.length} value={completedCount} aria-label="프로젝트 할 일 진행률"/>
        <span>{completedCount}/{tasks.length}개 완료</span>
      </div>}
    </header>
    <div className="project-sections" role="group" aria-label="프로젝트 화면">
      <button className="small-btn" type="button" aria-pressed={section === "tasks"}
        onClick={() => onSelectSection("tasks")}>할 일</button>
      <button className="small-btn" type="button" aria-pressed={section === "reviews"}
        onClick={() => onSelectSection("reviews")}>회고</button>
    </div>
    {section === "tasks" ? <section className="panel" aria-label="프로젝트 할 일">
      <div className="panel-head project-task-actions">
        <button type="button" className="small-btn" onClick={onLinkTask}>
          <Icon name="task" size={16}/>기존 할 일 연결
        </button>
        <button type="button" className="primary" onClick={onAddTask}>
          <Icon name="plus" size={16}/>할 일 추가
        </button>
      </div>
      {pending.length > 0 ? <ul className="task-list">{renderRows(pending)}</ul> :
        <p className="empty">{completed.length > 0 ? "남은 할 일이 없어요." : noTasksMessage}</p>}
      {completed.length > 0 && <details className="all-tasks-completed project-completed-tasks">
        <summary>완료한 할 일 ({completed.length})</summary>
        <ul className="task-list">{renderRows(completed)}</ul>
      </details>}
    </section> : <ProjectReviews reviews={project.reviews} onAddReview={onAddReview}
      onEditReview={onEditReview} onDeleteReview={onDeleteReview}/>}
  </div>;
}

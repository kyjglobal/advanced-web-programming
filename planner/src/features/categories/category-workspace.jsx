import ActionMenu from "../../shared/ui/action-menu";
import Icon from "../../shared/ui/icons";
import { categoryIcon } from "./category-data";
import "./category-workspace.css";

function CategoryPanel({category, tasks, renderRows, onEditCategory, onDeleteCategory, onAddTask}) {
  const name = category?.name ?? "미분류";
  const pending = tasks.filter((task) => !task.done);
  const completed = tasks.filter((task) => task.done);

  return <section className="panel category-workspace-group" aria-label={name}>
    <div className="panel-head">
      <div className="category-workspace-heading">
        <span className="category-icon" data-tone={category?.tone ?? "gray"}>
          <Icon name={category ? categoryIcon(category.icon) : "inbox"} size={16}/>
        </span>
        <div>
          <h2>{name}</h2>
          {tasks.length > 0 && <p>{completed.length}/{tasks.length} 완료</p>}
        </div>
      </div>
      <div className="category-workspace-actions">
        <button type="button" className="small-btn" aria-label={`${name} 할 일 추가`}
          onClick={() => onAddTask(category?.id ?? "")}><Icon name="plus" size={16}/>할 일 추가</button>
        {category && <ActionMenu label={`${name} 카테고리 더보기`} items={[
          {label: "카테고리 수정", icon: "edit", onSelect: () => onEditCategory(category.id)},
          {label: "카테고리 삭제", icon: "trash", danger: true, onSelect: () => onDeleteCategory(category.id)},
        ]}/>}
      </div>
    </div>
    {pending.length > 0 && <ul className="task-list">{renderRows(pending)}</ul>}
    {tasks.length === 0 && <p className="empty">등록된 할 일이 없어요.</p>}
    {completed.length > 0 && <details className="all-tasks-completed">
      <summary>완료한 할 일 ({completed.length})</summary>
      <ul className="task-list">{renderRows(completed)}</ul>
    </details>}
  </section>;
}

export default function CategoryWorkspace({
  categories, tasks, renderRows, onEditCategory, onDeleteCategory, onAddTask,
}) {
  const groups = new Map(categories.map((category) => [category.id, []]));
  const uncategorized = [];
  for (const task of tasks) {
    (groups.get(task.category) ?? uncategorized).push(task);
  }
  const panelProps = {renderRows, onEditCategory, onDeleteCategory, onAddTask};

  return <div className="category-workspace">
    {categories.map((category) => <CategoryPanel key={category.id} category={category}
      tasks={groups.get(category.id)} {...panelProps}/>)}
    <CategoryPanel tasks={uncategorized} {...panelProps}/>
  </div>;
}

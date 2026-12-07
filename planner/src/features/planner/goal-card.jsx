import ActionMenu from "../../shared/ui/action-menu";
import Icon from "../../shared/ui/icons";

export default function GoalCard({goal, child, tasks, goals, goalEnd, open}) {
  const related = tasks.filter((task) =>
    task.goal === goal.id || goals.some((item) => item.parent === goal.id && item.id === task.goal));
  const complete = related.filter((task) => task.done).length;
  return <article className={"goal-card panel" + (child ? " child" : "")}>
    <span className="goal-icon" data-tone={goal.tone}><Icon name="target" size={21}/></span>
    <div className="goal-info"><h3>{goal.title}</h3>
      <p>{goal.date} · 할 일 {complete}/{related.length} 완료</p>
      {related.length > 0 && <>
        <progress className="goal-progress" aria-label={goal.title + " 할 일 진행률"} value={complete} max={related.length}/>
        <ul>{related.map((task) => <li key={task.id}><Icon name={task.done ? "check" : "task"} size={15}/>
          <button className="text-btn" onClick={() => open("task", {id: task.id})}>{task.title}</button></li>)}</ul>
      </>}
    </div>
    <div className="goal-actions">
      {!child && <button className="small-btn" onClick={() => open("goal", {parent: goal.id, date: goalEnd})}><Icon name="plus" size={15}/>하위 목표</button>}
      <ActionMenu label={goal.title + " 더보기"} items={[
        {label: "수정", icon: "edit", onSelect: () => open("goal", {id: goal.id})},
        {label: "삭제", icon: "trash", danger: true, onSelect: () => open("deleteGoal", {id: goal.id, title: goal.title})},
      ]}/>
    </div>
  </article>;
}

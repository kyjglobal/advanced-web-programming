export const CATEGORY_TONES = ["blue", "green", "orange", "violet", "gray"];
export const CATEGORY_ICONS = {
  tag: "태그",
  briefcase: "가방",
  activity: "활동",
  home: "집",
  journal: "노트",
  calendar: "달력",
  target: "목표",
  clock: "시계",
};
export const categoryIcon = (icon) => Object.hasOwn(CATEGORY_ICONS, icon) ? icon : "tag";

export const DEFAULT_CATEGORIES = [
  { id: "work", name: "업무", tone: "blue", icon: "briefcase" },
  { id: "fitness", name: "운동", tone: "green", icon: "activity" },
  { id: "life", name: "생활", tone: "orange", icon: "home" },
];

export function deleteCategory(plan, categoryId) {
  if (!categoryId || !plan.categories.some((category) => category.id === categoryId)) return plan;

  return {
    ...plan,
    categories: plan.categories.filter((category) => category.id !== categoryId),
    tasks: plan.tasks.map((task) => task.category === categoryId ? {...task, category: ""} : task),
    routines: plan.routines.map((routine) => routine?.template?.category === categoryId
      ? {...routine, template: {...routine.template, category: ""}} : routine),
  };
}

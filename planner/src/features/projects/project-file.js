import { isPlannerDate } from "../../shared/lib/date.js";

const format = "gyeol-planner-project";
export const maxProjectFileBytes = 1024 * 1024;
const validText = (value, max) => typeof value === "string" && value.length <= max;
const validTitle = (value, max) => validText(value, max) && value.trim().length > 0;
const validDate = (value) => value === "" || isPlannerDate(value);

function projectContent(project, tasks) {
  return {
    title: project.title, description: project.description ?? "",
    tasks: tasks.filter((task) => task.projectId === project.id && !task.canceled).map((task) => ({
      title: task.title, day: task.day ?? "", due: task.due ?? "", done: task.done === true,
      minutes: task.minutes ?? 0,
      subtasks: (task.subtasks ?? []).map((item) => ({title: item.title, day: item.day ?? "", done: item.done === true})),
    })),
  };
}

export function exportProjectFile(project, tasks) {
  const payload = {format, version: 1, exportId: crypto.randomUUID(), project: projectContent(project, tasks)};
  const file = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"});
  if (file.size > maxProjectFileBytes) throw new Error("프로젝트 파일이 1MB를 넘어요.");
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = (project.title.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "") || "project") + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseProjectFile(raw) {
  let file;
  try { file = JSON.parse(raw); } catch { throw new Error("JSON 파일 내용을 읽을 수 없어요."); }
  if (file?.format !== format || file.version !== 1) throw new Error("계획해요에서 내보낸 프로젝트 파일을 선택해 주세요.");
  const {project, exportId} = file;
  const validChecklist = (item) => validTitle(item?.title, 10000) && validDate(item.day) && typeof item.done === "boolean";
  const validTask = (task) => validTitle(task?.title, 80) && validDate(task.day) && validDate(task.due)
    && typeof task.done === "boolean" && Number.isFinite(task.minutes) && task.minutes >= 0 && task.minutes <= 1440
    && Array.isArray(task.subtasks) && task.subtasks.every(validChecklist);
  if (typeof exportId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(exportId) || !validTitle(project?.title, 80)
      || !validText(project.description, 2000) || !Array.isArray(project.tasks) || !project.tasks.every(validTask)) {
    throw new Error("프로젝트 이름이나 할 일의 데이터 형식을 확인해 주세요.");
  }
  return {project, exportId: exportId.toLowerCase()};
}

function createProjectCopy(content, projectId, title, keepCompletion = true) {
  return {
    project: {id: projectId, title, description: content.description, reviews: []},
    tasks: content.tasks.map((task) => ({
      id: crypto.randomUUID(), title: task.title, day: task.day, due: task.due, done: keepCompletion && task.done, minutes: task.minutes,
      category: "", goal: "", projectId, showOnSchedule: false,
      subtasks: task.subtasks.map((item) => ({id: crypto.randomUUID(), title: item.title, day: item.day, done: keepCompletion && item.done})),
    })),
  };
}

export function duplicateProject(project, tasks, keepCompletion) {
  return createProjectCopy(projectContent(project, tasks), crypto.randomUUID(), `${project.title.slice(0, 74)} (복사본)`, keepCompletion);
}

export function importProjectFile({project, exportId}) {
  const copy = createProjectCopy(project, crypto.randomUUID(), project.title);
  copy.project.importedFileId = exportId;
  return copy;
}

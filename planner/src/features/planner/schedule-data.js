import { minutesAt } from "../../shared/lib/date.js";
import { resolveTask } from "../routines/routine-data.js";
import { recordPostponement, upsertTask } from "../tasks/task-data.ts";

function blocksOverlap(first, second) {
  return first.day === second.day && first.start < second.end && first.end > second.start;
}

export function movedBlocksOverlap(moved, active) {
  const movingIds = new Set(moved.map((block) => block.id));
  return moved.some((block, index) =>
    active.some((other) => !movingIds.has(other.id) && blocksOverlap(block, other)) ||
    moved.slice(0, index).some((other) => blocksOverlap(block, other)));
}

export function moveTimeError(moved, active, today, now) {
  if (moved.some(({start, end}) => !start || !end || start >= end)) {
    return "종료 시각은 시작 시각보다 늦어야 해요.";
  }
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (moved.some(({day, start}) => day === today && minutesAt(start) < nowMinutes)) {
    return "이미 지난 시간이 있어요. 오늘 가능한 시간을 골라 주세요.";
  }
  if (movedBlocksOverlap(moved, active)) {
    const day = moved[0].day === today ? "오늘" : "내일";
    return `${day} 다른 시간 배정과 겹쳐요. 겹치지 않는 시간을 골라 주세요.`;
  }
  return "";
}

export function scheduledSubtaskKey(task, subtask) {
  return `subtask:${task.id}:${subtask.id}`;
}

export function scheduleMoveCandidates(items, subtasks, destination) {
  return [
    ...items.filter((task) => !task.done && (!task.day || task.day < destination)).map((task) => ({
      key: "task:" + task.id, taskId: task.id, title: task.title,
    })),
    ...subtasks.filter(({subtask}) => !subtask.done).map(({task, subtask}) => ({
      key: scheduledSubtaskKey(task, subtask), taskId: task.id, subtaskId: subtask.id, title: subtask.title,
      parentTitle: task.title,
    })),
  ];
}

export function blocksForTaskMove(activeBlocks, id, source, destination) {
  if (source === destination) return [];
  return activeBlocks.filter((block) => block.task === id && block.day === source)
    .map((block) => ({...block, day: destination}));
}

export function applyScheduleMove(current, entries, destination, movedBlocks, postponedOn) {
  const movedById = new Map(movedBlocks.map((block) => [block.id, block]));
  const updates = new Map();
  for (const {taskId, subtaskId} of entries) {
    const task = updates.get(taskId) ?? resolveTask(current.tasks, current.routines, taskId);
    if (!task || task.canceled) return current;
    if (subtaskId) {
      const subtask = task.subtasks.find((item) => item.id === subtaskId);
      if (!subtask || subtask.done || subtask.day === destination) return current;
      updates.set(taskId, {...task, subtasks: task.subtasks.map((item) =>
        item.id === subtaskId ? {...item, day: destination} : item)});
    } else {
      if (task.done || task.day === destination) return current;
      const movedTask = {...task, day: destination, inbox: undefined};
      updates.set(taskId, postponedOn ? recordPostponement(movedTask, postponedOn) : movedTask);
    }
  }
  return {
    ...current,
    tasks: [...updates.values()].reduce(upsertTask, current.tasks),
    blocks: current.blocks.map((block) => movedById.get(block.id) ?? block),
  };
}

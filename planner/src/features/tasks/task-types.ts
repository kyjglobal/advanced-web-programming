export interface Subtask {
  id: string;
  title: string;
  done: boolean;
  /** Older checklist items can omit the execution date. */
  day?: string;
}

/** A task after the planner has applied its saved-data defaults. */
export interface Task {
  id: string;
  title: string;
  done: boolean;
  subtasks: Subtask[];
  minutes: number;
  category: string;
  // Dates use YYYY-MM-DD. An empty string means no date is set.
  day?: string;
  due?: string;
  goal?: string;
  projectId?: string;
  showOnSchedule?: boolean;
  hiddenFromSchedule?: boolean;
  inbox?: boolean;
  canceled?: boolean;
  routineId?: string;
  routineDate?: string;
  reminderDays?: number[];
  postponedOn?: string[];
}

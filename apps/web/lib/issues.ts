export type Status = 'TODO' | 'IN_PROGRESS' | 'DONE';

export const STATUSES: Status[] = ['TODO', 'IN_PROGRESS', 'DONE'];

export const STATUS_LABEL: Record<Status, string> = {
  TODO: 'К выполнению',
  IN_PROGRESS: 'В работе',
  DONE: 'Готово',
};

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: 'Низкий',
  MEDIUM: 'Средний',
  HIGH: 'Высокий',
  URGENT: 'Срочный',
};

export interface Issue {
  id: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assigneeId: string | null;
  // Календарная дата YYYY-MM-DD (ADR-0011); isOverdue вычисляет сервер.
  dueDate: string | null;
  isOverdue: boolean;
  projectId: string;
}

// Дата без времени: разбираем как UTC, чтобы часовой пояс браузера не сдвигал день.
export function formatDay(day: string | null): string {
  return day ? new Date(`${day}T00:00:00Z`).toLocaleDateString('ru-RU', { timeZone: 'UTC' }) : '—';
}

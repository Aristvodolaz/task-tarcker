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

export interface IssuePage {
  items: Issue[];
  nextCursor: string | null;
  matchCount: number;
  countCapped: boolean;
}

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
  projectKey?: string;
  version: number;
}

export function issueKey(projectKey: string, number: number): string {
  return `${projectKey}-${number}`;
}

export function issueHref(projectKey: string, number: number): string {
  return `/issues/${issueKey(projectKey, number)}`;
}

export function issueApiPath(ref: string): string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)
    ? `/issues/${ref}`
    : `/issues/by-key/${encodeURIComponent(ref.toUpperCase())}`;
}

// After a write, refresh the card, history, project list, and board together so Back does not show stale fields.
export function invalidateIssueViews(
  qc: { invalidateQueries: (opts: { queryKey: unknown[] }) => unknown },
  issue: Pick<Issue, 'id' | 'projectId'>,
) {
  void qc.invalidateQueries({ queryKey: ['issue'] });
  void qc.invalidateQueries({ queryKey: ['activity', issue.id] });
  void qc.invalidateQueries({ queryKey: ['issues', issue.projectId] });
  void qc.invalidateQueries({ queryKey: ['board', issue.projectId] });
}

// isOverdue зависит от текущего дня: после полуночи сервер вернёт другое значение, но клиент его не запросит сам.
// Пока вкладка видна, перезапрашиваем раз в минуту и при возврате во вкладку (React Query не опрашивает в фоне).
export const OVERDUE_REFRESH = { refetchInterval: 60_000, refetchOnWindowFocus: true } as const;

// Дата без времени: разбираем как UTC, чтобы часовой пояс браузера не сдвигал день.
export function formatDay(day: string | null): string {
  return day ? new Date(`${day}T00:00:00Z`).toLocaleDateString('ru-RU', { timeZone: 'UTC' }) : '—';
}

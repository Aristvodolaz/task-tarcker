export type Status = 'TODO' | 'IN_PROGRESS' | 'DONE';

export const STATUSES: Status[] = ['TODO', 'IN_PROGRESS', 'DONE'];

export const STATUS_LABEL: Record<Status, string> = {
  TODO: 'К выполнению',
  IN_PROGRESS: 'В работе',
  DONE: 'Готово',
};

export interface Issue {
  id: string;
  number: number;
  title: string;
  status: Status;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assigneeId: string | null;
  projectId: string;
}

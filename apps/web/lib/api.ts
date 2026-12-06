import { useSession } from './session-store';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';
export const EXPIRED_KEY = 'komus-session-expired';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  'Nothing to update': 'Нет изменений для сохранения',
  'Comment cannot be empty': 'Комментарий не может быть пустым',
  'Invalid credentials': 'Неверные данные для входа',
  'Email is already registered': 'Этот адрес электронной почты уже зарегистрирован',
  'Insufficient role for this action': 'Недостаточно прав для этого действия',
  'Assignee is not a member of this workspace': 'Исполнитель не состоит в этом рабочем пространстве',
  'Issue not found': 'Задача не найдена',
  'Issue was updated by someone else': 'Задачу уже изменили. Обновите данные и повторите.',
  'Project not found': 'Проект не найден',
  'View not found': 'Вид не найден',
  'Only the owner can change this view': 'Изменить вид может только его автор',
  'Unsupported view': 'Этот вид сохранён в неподдерживаемой версии',
  'Member not found': 'Участник не найден',
  'You cannot change your own membership': 'Нельзя изменить собственное участие в пространстве',
  'Insufficient role to manage this member': 'Недостаточно прав для управления этим участником',
  'Only the owner can grant admin': 'Только владелец может назначить администратора',
  'This person is already a member': 'Этот пользователь уже состоит в пространстве',
  'You are already a member of this workspace': 'Вы уже состоите в этом рабочем пространстве',
  'Invitation not found or expired': 'Приглашение не найдено или срок его действия истёк',
  'Name is required for a new account': 'Для нового аккаунта необходимо указать имя',
  'Password must be at least 10 characters': 'Пароль должен содержать не менее 10 символов',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Имя или название', email: 'Электронная почта', password: 'Пароль',
  workspaceName: 'Название пространства', workspaceSlug: 'Рабочее пространство',
  key: 'Ключ проекта', title: 'Название задачи', description: 'Описание',
  body: 'Комментарий', status: 'Статус', priority: 'Приоритет',
  assigneeId: 'Исполнитель', role: 'Роль', token: 'Приглашение', dueDate: 'Срок',
};

function translateError(message: string, fallback: string): string {
  if (ERROR_MESSAGES[message]) return ERROR_MESSAGES[message];
  if (message === 'Invalid date') return 'Укажите существующую дату';
  const projectKey = /^Project key (.+) already exists$/.exec(message);
  if (projectKey) return `Проект с ключом ${projectKey[1]} уже существует`;
  const minimum = /^String must contain at least (\d+) character\(s\)$/.exec(message);
  if (minimum) return `Не менее ${minimum[1]} символов`;
  const maximum = /^String must contain at most (\d+) character\(s\)$/.exec(message);
  if (maximum) return `Не более ${maximum[1]} символов`;
  if (message === 'Invalid email') return 'Введите корректный адрес электронной почты';
  return fallback;
}

function messageFrom(body: unknown, status: number): string {
  const fallback = ({
    400: 'Проверьте введённые данные',
    401: 'Необходимо войти в аккаунт',
    403: 'Недостаточно прав для этого действия',
    404: 'Запрашиваемые данные не найдены',
    409: 'Данные уже существуют или были изменены',
  } as Record<number, string>)[status] ?? `Не удалось выполнить запрос (${status}). Попробуйте позже`;
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message;
    if (typeof m === 'string') return translateError(m, fallback);
    if (Array.isArray(m)) {
      return m
        .map((i: unknown) => {
          if (typeof i === 'string') return translateError(i, fallback);
          if (!i || typeof i !== 'object') return fallback;
          const { path, message } = i as { path?: unknown; message?: unknown };
          const label = typeof path === 'string' ? FIELD_LABELS[path] : undefined;
          const text = typeof message === 'string' ? translateError(message, fallback) : fallback;
          return label ? `${label}: ${text}` : text;
        })
        .join('; ');
    }
  }
  return fallback;
}

// Single entry point for API calls. Adds the bearer token and turns non-2xx into ApiError.
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useSession.getState().accessToken;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) {
      useSession.getState().clear();
      // Read once by the login page to explain why the user was sent there.
      try { sessionStorage.setItem(EXPIRED_KEY, '1'); } catch { /* storage blocked: redirect still happens */ }
    }
    throw new ApiError(res.status, messageFrom(body, res.status));
  }
  return body as T;
}

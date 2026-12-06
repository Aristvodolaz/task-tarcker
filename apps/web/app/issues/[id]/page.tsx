'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import {
  ArrowLeftIcon,
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  Input,
  LoadError,
  PriorityLabel,
  Select,
  Textarea,
} from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import {
  Issue,
  PRIORITIES,
  PRIORITY_LABEL,
  Priority,
  Status,
  STATUS_LABEL,
  formatDay,
  invalidateIssueViews,
  issueApiPath,
  issueHref,
  issueKey,
  OVERDUE_REFRESH,
} from '@/lib/issues';
import { useMembers } from '@/lib/members';

interface Project {
  id: string;
  key: string;
}

const FIELD_LABEL: Record<string, string> = {
  title: 'Название задачи',
  description: 'Описание',
  status: 'Статус',
  priority: 'Приоритет',
  assigneeId: 'Исполнитель',
  dueDate: 'Срок',
};

interface Comment {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string };
}

interface Activity {
  id: string;
  kind: 'CREATED' | 'UPDATED';
  changes: Record<string, { from: unknown; to: unknown }>;
  createdAt: string;
  actor: { name: string };
}

const commentSchema = z.object({ body: z.string().trim().min(1, 'Комментарий не может быть пустым').max(5000, 'Не более 5000 символов') });

interface TimePage<T> {
  items: T[];
  nextCursor: string | null;
}

const NO_COMMENTS: Comment[] = [];
const NO_ACTIVITY: Activity[] = [];

const editSchema = z.object({
  title: z.string().trim().min(1, 'Название не может быть пустым').max(200, 'Не более 200 символов'),
  description: z.string().max(20000, 'Не более 20000 символов'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  // Пустая строка из поля даты означает «без срока»; сервер проверяет формат.
  dueDate: z.string().refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Некорректная дата'),
});
type EditValues = z.infer<typeof editSchema>;

export default function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <AppShell>
      <IssueView issueRef={id} />
    </AppShell>
  );
}

function IssueView({ issueRef }: { issueRef: string }) {
  const qc = useQueryClient();
  const members = useMembers();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const issue = useQuery({
    queryKey: ['issue', issueRef.toUpperCase()],
    queryFn: () => api<Issue>(issueApiPath(issueRef)),
    ...OVERDUE_REFRESH,
  });
  const issueId = issue.data?.id;
  const comments = useInfiniteQuery({
    queryKey: ['comments', issueId],
    enabled: Boolean(issueId),
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : '';
      return api<TimePage<Comment>>(`/issues/${issueId}/comments${qs}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const activity = useInfiniteQuery({
    queryKey: ['activity', issueId],
    enabled: Boolean(issueId),
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : '';
      return api<TimePage<Activity>>(`/issues/${issueId}/activity${qs}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const commentItems = useMemo(
    () => comments.data?.pages.flatMap((page) => page.items) ?? NO_COMMENTS,
    [comments.data],
  );
  const activityItems = useMemo(
    () => activity.data?.pages.flatMap((page) => page.items) ?? NO_ACTIVITY,
    [activity.data],
  );

  const form = useForm({ resolver: zodResolver(commentSchema), defaultValues: { body: '' } });

  const project = useQuery({
    queryKey: ['project', issue.data?.projectId],
    queryFn: () => api<Project>(`/projects/${issue.data?.projectId}`),
    enabled: Boolean(issue.data?.projectId),
  });

  const [editing, setEditing] = useState(false);
  const edit = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: { title: '', description: '', priority: 'MEDIUM', dueDate: '' },
  });

  const save = useMutation({
    mutationFn: ({ dueDate, ...rest }: EditValues) =>
      api<Issue>(`/issues/${issueId}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...rest, dueDate: dueDate === '' ? null : dueDate, expectedVersion: issue.data?.version }),
      }),
    onSuccess: (updated) => {
      setEditing(false);
      invalidateIssueViews(qc, updated);
    },
  });

  const startEditing = () => {
    if (!issue.data) return;
    edit.reset({
      title: issue.data.title,
      description: issue.data.description,
      priority: issue.data.priority,
      dueDate: issue.data.dueDate ?? '',
    });
    save.reset();
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    save.reset();
  };

  const update = useMutation({
    mutationFn: (patch: Partial<Pick<Issue, 'status' | 'assigneeId'>>) =>
      api<Issue>(`/issues/${issueId}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...patch, expectedVersion: issue.data?.version }),
      }),
    onSuccess: (updated) => {
      setError(null);
      invalidateIssueViews(qc, updated);
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Не удалось обновить задачу'),
  });

  const addComment = useMutation({
    mutationFn: (v: z.infer<typeof commentSchema>) =>
      api<Comment>(`/issues/${issueId}/comments`, { method: 'POST', body: JSON.stringify(v) }),
    onSuccess: () => {
      form.reset({ body: '' });
      void qc.invalidateQueries({ queryKey: ['comments', issueId] });
    },
  });

  const nameOf = (userId: string | null | undefined) =>
    members.data?.find((m) => m.userId === userId)?.name ?? (userId ? 'Неизвестный участник' : 'Не назначен');

  const describe = (field: string, value: unknown) => {
    if (field === 'status') return STATUS_LABEL[value as Status] ?? String(value);
    if (field === 'priority') return PRIORITY_LABEL[value as Priority] ?? '—';
    if (field === 'dueDate') return formatDay(value as string | null);
    if (field === 'assigneeId') return nameOf(value as string | null);
    return value === '' || value === null || value === undefined ? '—' : String(value);
  };

  if (issue.isError) {
    if (issue.error instanceof ApiError && issue.error.status === 404) {
      return <p role="alert" className="text-[var(--color-danger)]">Задача не найдена</p>;
    }
    return <LoadError message="Не удалось загрузить задачу" onRetry={() => void issue.refetch()} />;
  }

  return (
    <div className="flex flex-col gap-6">
      {issue.data ? (
        <Link
          href={`/projects/${issue.data.projectId}`}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-[var(--color-text-2)] hover:text-[var(--color-text)]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          К проекту
        </Link>
      ) : null}

      <div className="min-w-0">
        {issue.data ? (
          <div className="flex flex-wrap items-center gap-2">
            {project.data ? (
              <Link
                href={issueHref(project.data.key, issue.data.number)}
                className="font-mono text-xs text-[var(--color-text-3)] hover:text-[var(--color-accent)] hover:underline"
              >
                {issueKey(project.data.key, issue.data.number)}
              </Link>
            ) : (
              <p className="font-mono text-xs text-[var(--color-text-3)]">#{issue.data.number}</p>
            )}
            {project.data ? (
              <Button
                type="button"
                variant="ghost"
                className="h-8 px-2 text-xs"
                onClick={() => {
                  const p = project.data;
                  const i = issue.data;
                  if (!p || !i) return;
                  const url = `${window.location.origin}${issueHref(p.key, i.number)}`;
                  void navigator.clipboard.writeText(url).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  });
                }}
              >
                Скопировать ссылку
              </Button>
            ) : null}
            {copied ? (
              <span role="status" className="text-xs text-[var(--color-ok)]">
                Ссылка скопирована
              </span>
            ) : null}
          </div>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
          {issue.data ? issue.data.title : 'Загрузка…'}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[var(--color-text)]">Описание</h2>
              {issue.data && !editing ? (
                <Button variant="secondary" onClick={startEditing}>
                  Изменить задачу
                </Button>
              ) : null}
            </div>
            {editing ? (
              <form
                className="mt-4 flex flex-col gap-4"
                onSubmit={edit.handleSubmit((v) => save.mutate(v))}
                noValidate
              >
                <Field label="Название задачи" error={edit.formState.errors.title?.message}>
                  <Input {...edit.register('title')} />
                </Field>
                <Field label="Описание" error={edit.formState.errors.description?.message}>
                  <Textarea rows={8} {...edit.register('description')} />
                </Field>
                <Field label="Приоритет">
                  <Select {...edit.register('priority')}>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABEL[p]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Срок" error={edit.formState.errors.dueDate?.message}>
                  <Input type="date" {...edit.register('dueDate')} />
                </Field>
                {save.isError ? (
                  <LoadError
                    message={save.error instanceof ApiError ? save.error.message : 'Не удалось сохранить задачу'}
                    onRetry={() => void edit.handleSubmit((v) => save.mutate(v))()}
                  />
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={cancelEditing} disabled={save.isPending}>
                    Отмена
                  </Button>
                  <Button type="submit" disabled={save.isPending}>
                    Сохранить
                  </Button>
                </div>
              </form>
            ) : (
              <p className="mt-3 whitespace-pre-wrap text-sm text-[var(--color-text)]">
                {issue.data?.description || 'Описания нет.'}
              </p>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-[var(--color-text)]">Комментарии</h2>
            {comments.isLoading ? <p className="mt-2 text-sm text-[var(--color-text-2)]">Загрузка комментариев…</p> : null}
            {comments.isError ? (
              <LoadError className="mt-2" message="Не удалось загрузить комментарии" onRetry={() => void comments.refetch()} />
            ) : null}
            {comments.isSuccess && commentItems.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-2)]">Комментариев пока нет.</p>
            ) : null}
            <ul className="mt-4 flex flex-col gap-4">
              {commentItems.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar name={c.author.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-medium text-[var(--color-text)]">{c.author.name}</span>{' '}
                      <time className="text-xs text-[var(--color-text-3)]" dateTime={c.createdAt}>
                        {new Date(c.createdAt).toLocaleString('ru-RU')}
                      </time>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-text)]">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            {comments.hasNextPage ? (
              <Button
                type="button"
                variant="secondary"
                className="mt-4"
                disabled={comments.isFetchingNextPage}
                onClick={() => void comments.fetchNextPage()}
              >
                Показать ещё
              </Button>
            ) : null}
            <form
              className="mt-5 flex flex-col gap-3 border-t border-[var(--color-border)] pt-5"
              onSubmit={form.handleSubmit((v) => addComment.mutate(v))}
              noValidate
            >
              <Field label="Добавить комментарий" error={form.formState.errors.body?.message}>
                <Textarea rows={3} {...form.register('body')} />
              </Field>
              {addComment.isError ? (
                <LoadError
                  message={`${addComment.error instanceof ApiError ? addComment.error.message : 'Не удалось отправить комментарий'}. Текст сохранён.`}
                  onRetry={() => void form.handleSubmit((v) => addComment.mutate(v))()}
                />
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" disabled={addComment.isPending}>
                  Отправить комментарий
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-[var(--color-text)]">История изменений</h2>
            {activity.isLoading ? <p className="mt-2 text-sm text-[var(--color-text-2)]">Загрузка истории…</p> : null}
            {activity.isError ? (
              <LoadError className="mt-2" message="Не удалось загрузить историю" onRetry={() => void activity.refetch()} />
            ) : null}
            {activity.isSuccess && activityItems.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-2)]">Изменений пока нет.</p>
            ) : null}
            <ol className="mt-4 flex flex-col gap-4 border-l border-[var(--color-border)] pl-5 text-sm">
              {activityItems.map((a) => (
                <li key={a.id} className="relative">
                  <span
                    aria-hidden
                    className="absolute -left-[1.4rem] top-1.5 h-2 w-2 rounded-full bg-[var(--color-border-strong)]"
                  />
                  <p className="text-[var(--color-text-2)]">
                    <span className="font-medium text-[var(--color-text)]">{a.actor.name}</span>{' '}
                    {a.kind === 'CREATED' ? (
                      <span>создал(а) задачу</span>
                    ) : (
                      Object.entries(a.changes).map(([field, ch]) => (
                        <span key={field} className="mr-3">
                          изменил(а) {FIELD_LABEL[field] ?? field}: {describe(field, ch.from)} → {describe(field, ch.to)}
                        </span>
                      ))
                    )}
                  </p>
                  <time className="text-xs text-[var(--color-text-3)]" dateTime={a.createdAt}>
                    {new Date(a.createdAt).toLocaleString('ru-RU')}
                  </time>
                </li>
              ))}
            </ol>
            {activity.hasNextPage ? (
              <Button
                type="button"
                variant="secondary"
                className="mt-4"
                disabled={activity.isFetchingNextPage}
                onClick={() => void activity.fetchNextPage()}
              >
                Показать ещё
              </Button>
            ) : null}
          </Card>
        </div>

        {issue.data ? (
          <aside className="flex flex-col gap-4">
            <Card className="flex flex-col gap-4">
              <h2 className="text-sm font-semibold text-[var(--color-text)]">Подробности</h2>
              <Field label="Статус">
                <Select
                  aria-label="Статус задачи"
                  value={issue.data.status}
                  onChange={(e) => update.mutate({ status: e.target.value as Status })}
                >
                  {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Исполнитель">
                <Select
                  aria-label="Исполнитель задачи"
                  value={issue.data.assigneeId ?? ''}
                  onChange={(e) => update.mutate({ assigneeId: e.target.value || null })}
                >
                  <option value="">Не назначен</option>
                  {members.data?.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--color-text-2)]">Приоритет</span>
                <PriorityLabel priority={issue.data.priority} />
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-[var(--color-text-2)]">Срок</span>
                <span className="flex flex-wrap items-center justify-end gap-2">
                  <span className="text-[var(--color-text)]">{formatDay(issue.data.dueDate)}</span>
                  {issue.data.isOverdue ? <Badge tone="danger">Просрочено</Badge> : null}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--color-text-2)]">Статус</span>
                <Badge tone={issue.data.status === 'DONE' ? 'ok' : issue.data.status === 'IN_PROGRESS' ? 'warn' : 'neutral'}>
                  {STATUS_LABEL[issue.data.status]}
                </Badge>
              </div>
              {error ? (
                <p role="alert" className="text-sm text-[var(--color-danger)]">
                  {error}
                </p>
              ) : null}
            </Card>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

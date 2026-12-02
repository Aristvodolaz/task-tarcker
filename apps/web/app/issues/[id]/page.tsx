'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useState } from 'react';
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
  PriorityLabel,
  Select,
  Textarea,
} from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useMembers } from '@/lib/members';

type Status = 'TODO' | 'IN_PROGRESS' | 'DONE';
const STATUS_LABEL: Record<Status, string> = { TODO: 'К выполнению', IN_PROGRESS: 'В работе', DONE: 'Готово' };
const FIELD_LABEL: Record<string, string> = {
  title: 'Название задачи',
  description: 'Описание',
  status: 'Статус',
  priority: 'Приоритет',
  assigneeId: 'Исполнитель',
};

interface Issue {
  id: string;
  number: number;
  title: string;
  status: Status;
  priority: string;
  assigneeId: string | null;
  projectId: string;
}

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

export default function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <AppShell>
      <IssueView issueId={id} />
    </AppShell>
  );
}

function IssueView({ issueId }: { issueId: string }) {
  const qc = useQueryClient();
  const members = useMembers();
  const [error, setError] = useState<string | null>(null);

  const issue = useQuery({ queryKey: ['issue', issueId], queryFn: () => api<Issue>(`/issues/${issueId}`) });
  const comments = useQuery({
    queryKey: ['comments', issueId],
    queryFn: () => api<Comment[]>(`/issues/${issueId}/comments`),
  });
  const activity = useQuery({
    queryKey: ['activity', issueId],
    queryFn: () => api<Activity[]>(`/issues/${issueId}/activity`),
  });

  const form = useForm({ resolver: zodResolver(commentSchema), defaultValues: { body: '' } });

  const update = useMutation({
    mutationFn: (patch: Partial<Pick<Issue, 'status' | 'assigneeId'>>) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: () => {
      setError(null);
      void qc.invalidateQueries({ queryKey: ['issue', issueId] });
      void qc.invalidateQueries({ queryKey: ['activity', issueId] });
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
    if (field === 'priority') return ({ LOW: 'Низкий', MEDIUM: 'Средний', HIGH: 'Высокий', URGENT: 'Срочный' } as Record<string, string>)[String(value)] ?? '—';
    if (field === 'assigneeId') return nameOf(value as string | null);
    return value === '' || value === null || value === undefined ? '—' : String(value);
  };

  if (issue.isError) {
    return (
      <p role="alert" className="text-[var(--color-danger)]">
        {issue.error instanceof ApiError && issue.error.status === 404 ? 'Задача не найдена' : 'Не удалось загрузить задачу'}
      </p>
    );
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
          <p className="font-mono text-xs text-[var(--color-text-3)]">#{issue.data.number}</p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
          {issue.data ? issue.data.title : 'Загрузка…'}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <h2 className="text-base font-semibold text-[var(--color-text)]">Комментарии</h2>
            {comments.data && comments.data.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-2)]">Комментариев пока нет.</p>
            ) : null}
            <ul className="mt-4 flex flex-col gap-4">
              {comments.data?.map((c) => (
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
            <form
              className="mt-5 flex flex-col gap-3 border-t border-[var(--color-border)] pt-5"
              onSubmit={form.handleSubmit((v) => addComment.mutate(v))}
              noValidate
            >
              <Field label="Добавить комментарий" error={form.formState.errors.body?.message}>
                <Textarea rows={3} {...form.register('body')} />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" disabled={addComment.isPending}>
                  Отправить комментарий
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-[var(--color-text)]">История изменений</h2>
            {activity.data && activity.data.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-2)]">Изменений пока нет.</p>
            ) : null}
            <ol className="mt-4 flex flex-col gap-4 border-l border-[var(--color-border)] pl-5 text-sm">
              {activity.data?.map((a) => (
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

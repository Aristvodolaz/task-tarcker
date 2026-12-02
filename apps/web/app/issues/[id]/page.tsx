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
const STATUS_LABEL: Record<Status, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' };
const FIELD_LABEL: Record<string, string> = {
  title: 'Title',
  description: 'Description',
  status: 'Status',
  priority: 'Priority',
  assigneeId: 'Assignee',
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

const commentSchema = z.object({ body: z.string().trim().min(1, 'Comment cannot be empty').max(5000) });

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
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Could not update issue'),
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
    members.data?.find((m) => m.userId === userId)?.name ?? (userId ? 'Unknown' : 'Unassigned');

  const describe = (field: string, value: unknown) => {
    if (field === 'status') return STATUS_LABEL[value as Status] ?? String(value);
    if (field === 'assigneeId') return nameOf(value as string | null);
    return value === '' || value === null || value === undefined ? '—' : String(value);
  };

  if (issue.isError) {
    return (
      <p role="alert" className="text-[var(--color-danger)]">
        {issue.error instanceof ApiError && issue.error.status === 404 ? 'Issue not found' : 'Could not load issue'}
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
          Back to project
        </Link>
      ) : null}

      <div className="min-w-0">
        {issue.data ? (
          <p className="font-mono text-xs text-[var(--color-text-3)]">#{issue.data.number}</p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
          {issue.data ? issue.data.title : 'Loading…'}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <h2 className="text-base font-semibold text-[var(--color-text)]">Comments</h2>
            {comments.data && comments.data.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-2)]">No comments yet.</p>
            ) : null}
            <ul className="mt-4 flex flex-col gap-4">
              {comments.data?.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar name={c.author.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-medium text-[var(--color-text)]">{c.author.name}</span>{' '}
                      <time className="text-xs text-[var(--color-text-3)]" dateTime={c.createdAt}>
                        {new Date(c.createdAt).toLocaleString()}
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
              <Field label="Add a comment" error={form.formState.errors.body?.message}>
                <Textarea rows={3} {...form.register('body')} />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" disabled={addComment.isPending}>
                  Comment
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-[var(--color-text)]">Activity</h2>
            {activity.data && activity.data.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-2)]">No activity yet.</p>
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
                      <span>created the issue</span>
                    ) : (
                      Object.entries(a.changes).map(([field, ch]) => (
                        <span key={field} className="mr-3">
                          changed {FIELD_LABEL[field] ?? field}: {describe(field, ch.from)} → {describe(field, ch.to)}
                        </span>
                      ))
                    )}
                  </p>
                  <time className="text-xs text-[var(--color-text-3)]" dateTime={a.createdAt}>
                    {new Date(a.createdAt).toLocaleString()}
                  </time>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        {issue.data ? (
          <aside className="flex flex-col gap-4">
            <Card className="flex flex-col gap-4">
              <h2 className="text-sm font-semibold text-[var(--color-text)]">Details</h2>
              <Field label="Status">
                <Select
                  aria-label="Issue status"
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
              <Field label="Assignee">
                <Select
                  aria-label="Issue assignee"
                  value={issue.data.assigneeId ?? ''}
                  onChange={(e) => update.mutate({ assigneeId: e.target.value || null })}
                >
                  <option value="">Unassigned</option>
                  {members.data?.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--color-text-2)]">Priority</span>
                <PriorityLabel priority={issue.data.priority} />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--color-text-2)]">Status</span>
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

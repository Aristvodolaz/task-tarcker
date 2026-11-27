'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Button, Card, Field, Input, Select } from '@/components/ui';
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
        <Link href={`/projects/${issue.data.projectId}`} className="text-sm text-[var(--color-accent)] hover:underline">
          ← Back to project
        </Link>
      ) : null}
      <h1 className="text-xl font-semibold text-[var(--color-text)]">
        {issue.data ? (
          <>
            <span className="mr-2 font-mono text-sm text-[var(--color-text-muted)]">#{issue.data.number}</span>
            {issue.data.title}
          </>
        ) : (
          'Loading…'
        )}
      </h1>

      {issue.data ? (
        <Card className="flex flex-wrap gap-4">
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
          {error ? (
            <p role="alert" className="w-full text-sm text-[var(--color-danger)]">
              {error}
            </p>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-3 text-base font-semibold text-[var(--color-text)]">Comments</h2>
        {comments.data && comments.data.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">No comments yet.</p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {comments.data?.map((c) => (
            <li key={c.id} className="text-sm">
              <span className="font-medium text-[var(--color-text)]">{c.author.name}</span>{' '}
              <span className="text-[var(--color-text-muted)]">{new Date(c.createdAt).toLocaleString()}</span>
              <p className="whitespace-pre-wrap text-[var(--color-text)]">{c.body}</p>
            </li>
          ))}
        </ul>
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={form.handleSubmit((v) => addComment.mutate(v))}
          noValidate
        >
          <div className="flex-1">
            <Field label="Add a comment" error={form.formState.errors.body?.message}>
              <Input {...form.register('body')} />
            </Field>
          </div>
          <Button type="submit" disabled={addComment.isPending}>
            Comment
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-semibold text-[var(--color-text)]">Activity</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {activity.data?.map((a) => (
            <li key={a.id}>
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
              <span className="ml-2 text-[var(--color-text-muted)]">{new Date(a.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

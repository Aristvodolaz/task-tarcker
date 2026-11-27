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

type Status = 'TODO' | 'IN_PROGRESS' | 'DONE';
const STATUSES: Status[] = ['TODO', 'IN_PROGRESS', 'DONE'];
const STATUS_LABEL: Record<Status, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' };

interface Project {
  id: string;
  key: string;
  name: string;
}

interface Issue {
  id: string;
  number: number;
  title: string;
  status: Status;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assigneeId: string | null;
}

interface Member {
  userId: string;
  name: string;
}

const createIssueSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  assigneeId: z.string(),
});

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <AppShell>
      <ProjectView projectId={id} />
    </AppShell>
  );
}

function ProjectView({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | Status>('ALL');

  const project = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });

  const issues = useQuery({
    queryKey: ['issues', projectId, filter],
    queryFn: () =>
      api<Issue[]>(`/projects/${projectId}/issues${filter === 'ALL' ? '' : `?status=${filter}`}`),
  });

  const members = useQuery({ queryKey: ['members'], queryFn: () => api<Member[]>('/members') });

  const form = useForm({
    resolver: zodResolver(createIssueSchema),
    defaultValues: { title: '', assigneeId: '' },
  });

  const createIssue = useMutation({
    mutationFn: (v: z.infer<typeof createIssueSchema>) =>
      api<Issue>(`/projects/${projectId}/issues`, {
        method: 'POST',
        body: JSON.stringify({ title: v.title, assigneeId: v.assigneeId || null }),
      }),
    onSuccess: () => {
      form.reset();
      void qc.invalidateQueries({ queryKey: ['issues', projectId] });
    },
  });

  const setAssignee = useMutation({
    mutationFn: ({ issueId, assigneeId }: { issueId: string; assigneeId: string | null }) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify({ assigneeId }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['issues', projectId] }),
  });

  const setStatus = useMutation({
    mutationFn: ({ issueId, status }: { issueId: string; status: Status }) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['issues', projectId] }),
  });

  if (project.isError) {
    return (
      <p role="alert" className="text-[var(--color-danger)]">
        {project.error instanceof ApiError && project.error.status === 404
          ? 'Project not found'
          : 'Could not load project'}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/projects" className="text-sm text-[var(--color-accent)] hover:underline">
            ← Projects
          </Link>
          <h1 className="text-xl font-semibold text-[var(--color-text)]">
            {project.data ? (
              <>
                <span className="mr-2 font-mono text-sm text-[var(--color-text-muted)]">{project.data.key}</span>
                {project.data.name}
              </>
            ) : (
              'Loading…'
            )}
          </h1>
        </div>
        <Field label="Status">
          <Select value={filter} onChange={(e) => setFilter(e.target.value as 'ALL' | Status)}>
            <option value="ALL">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Card>
        {issues.isPending ? <p className="text-[var(--color-text-muted)]">Loading issues…</p> : null}
        {issues.data && issues.data.length === 0 ? (
          <p className="text-[var(--color-text-muted)]">No issues match this view.</p>
        ) : null}
        {issues.data && issues.data.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="text-[var(--color-text-muted)]">
              <tr>
                <th className="py-2 font-medium">Key</th>
                <th className="py-2 font-medium">Title</th>
                <th className="py-2 font-medium">Priority</th>
                <th className="py-2 font-medium">Assignee</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {issues.data.map((i) => (
                <tr key={i.id}>
                  <td className="py-2 font-mono text-xs text-[var(--color-text-muted)]">
                    {project.data?.key}-{i.number}
                  </td>
                  <td className="py-2">
                    <Link href={`/issues/${i.id}`} className="text-[var(--color-accent)] hover:underline">
                      {i.title}
                    </Link>
                  </td>
                  <td className="py-2">{i.priority}</td>
                  <td className="py-2">
                    <Select
                      aria-label={`Assignee of ${i.title}`}
                      value={i.assigneeId ?? ''}
                      onChange={(e) => setAssignee.mutate({ issueId: i.id, assigneeId: e.target.value || null })}
                    >
                      <option value="">Unassigned</option>
                      {members.data?.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="py-2">
                    <Select
                      aria-label={`Status of ${i.title}`}
                      value={i.status}
                      onChange={(e) => setStatus.mutate({ issueId: i.id, status: e.target.value as Status })}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {setStatus.isError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
            Could not update status
          </p>
        ) : null}
      </Card>

      <Card>
        <h2 className="mb-4 text-base font-semibold text-[var(--color-text)]">New issue</h2>
        <form
          className="flex flex-col gap-4 sm:flex-row sm:items-end"
          onSubmit={form.handleSubmit((v) => createIssue.mutate(v))}
          noValidate
        >
          <div className="flex-1">
            <Field label="Title" error={form.formState.errors.title?.message}>
              <Input {...form.register('title')} />
            </Field>
          </div>
          <Field label="Assignee">
            <Select {...form.register('assigneeId')}>
              <option value="">Unassigned</option>
              {members.data?.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" disabled={createIssue.isPending}>
            Add issue
          </Button>
        </form>
        {createIssue.isError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
            {createIssue.error instanceof ApiError ? createIssue.error.message : 'Could not create issue'}
          </p>
        ) : null}
      </Card>
    </div>
  );
}

'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import Link from 'next/link';
import { use, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Button, Card, Field, Input, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { Issue, Status, STATUSES, STATUS_LABEL } from '@/lib/issues';
import { useMembers } from '@/lib/members';

interface Project {
  id: string;
  key: string;
  name: string;
}

const createIssueSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  assigneeId: z.string(),
});

const col = createColumnHelper<Issue>();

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
  const [sorting, setSorting] = useState<SortingState>([{ id: 'number', desc: false }]);
  const [search, setSearch] = useState('');

  const project = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });

  const issues = useQuery({
    queryKey: ['issues', projectId, filter],
    queryFn: () =>
      api<Issue[]>(`/projects/${projectId}/issues${filter === 'ALL' ? '' : `?status=${filter}`}`),
  });

  const members = useMembers();
  const key = project.data?.key ?? '';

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

  const columns = useMemo(
    () => [
      col.accessor('number', {
        header: 'Key',
        cell: (c) => <span className="font-mono text-xs text-[var(--color-text-muted)]">{key}-{c.getValue()}</span>,
      }),
      col.accessor('title', {
        header: 'Title',
        cell: (c) => (
          <Link href={`/issues/${c.row.original.id}`} className="text-[var(--color-accent)] hover:underline">
            {c.getValue()}
          </Link>
        ),
      }),
      col.accessor('priority', { header: 'Priority' }),
      col.accessor('assigneeId', {
        header: 'Assignee',
        enableSorting: false,
        cell: (c) => (
          <Select
            aria-label={`Assignee of ${c.row.original.title}`}
            value={c.getValue() ?? ''}
            onChange={(e) => setAssignee.mutate({ issueId: c.row.original.id, assigneeId: e.target.value || null })}
          >
            <option value="">Unassigned</option>
            {members.data?.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </Select>
        ),
      }),
      col.accessor('status', {
        header: 'Status',
        cell: (c) => (
          <Select
            aria-label={`Status of ${c.row.original.title}`}
            value={c.getValue()}
            onChange={(e) => setStatus.mutate({ issueId: c.row.original.id, status: e.target.value as Status })}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        ),
      }),
    ],
    [key, members.data],
  );

  const table = useReactTable({
    data: issues.data ?? [],
    columns,
    state: { sorting, globalFilter: search },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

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

  if (project.isError) {
    return (
      <p role="alert" className="text-[var(--color-danger)]">
        {project.error instanceof ApiError && project.error.status === 404
          ? 'Project not found'
          : 'Could not load project'}
      </p>
    );
  }

  const rows = table.getRowModel().rows;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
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
          <nav className="mt-2 flex gap-4 text-sm">
            <span className="font-medium text-[var(--color-text)]">List</span>
            <Link href={`/projects/${projectId}/board`} className="text-[var(--color-accent)] hover:underline">
              Board
            </Link>
          </nav>
        </div>
        <div className="flex gap-3">
          <Field label="Search">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title" />
          </Field>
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
      </div>

      <Card>
        {issues.isPending ? <p className="text-[var(--color-text-muted)]">Loading issues…</p> : null}
        {issues.data && issues.data.length === 0 ? (
          <p className="text-[var(--color-text-muted)]">No issues match this view.</p>
        ) : null}
        {issues.data && issues.data.length > 0 && rows.length === 0 ? (
          <p className="text-[var(--color-text-muted)]">No issues match the search.</p>
        ) : null}
        {rows.length > 0 ? (
          // Wide tables scroll inside their own box so the page itself never scrolls sideways on phones.
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[var(--color-text-muted)]">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th
                      key={h.id}
                      scope="col"
                      className="py-2 font-medium"
                      aria-sort={
                        h.column.getIsSorted() === 'asc' ? 'ascending' : h.column.getIsSorted() === 'desc' ? 'descending' : undefined
                      }
                    >
                      {h.column.getCanSort() ? (
                        <button
                          type="button"
                          className="font-medium hover:underline"
                          onClick={h.column.getToggleSortingHandler()}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {h.column.getIsSorted() === 'asc' ? ' ▲' : h.column.getIsSorted() === 'desc' ? ' ▼' : ''}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="py-2">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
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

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
import {
  ArrowLeftIcon,
  Badge,
  Button,
  Card,
  Field,
  Input,
  PriorityLabel,
  SearchIcon,
  Select,
  SortIcon,
} from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { formatDay, Issue, OVERDUE_REFRESH, Status, STATUSES, STATUS_LABEL } from '@/lib/issues';
import { useMembers } from '@/lib/members';

interface Project {
  id: string;
  key: string;
  name: string;
}

const createIssueSchema = z.object({
  title: z.string().trim().min(1, 'Введите название задачи').max(200, 'Не более 200 символов'),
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

// Stable empty array: a fresh [] on every render makes TanStack Table see new data each time.
const NO_ISSUES: Issue[] = [];

function ProjectView({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | Status>('ALL');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'number', desc: false }]);
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const project = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });

  const issues = useQuery({
    queryKey: ['issues', projectId, filter, overdueOnly],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filter !== 'ALL') params.set('status', filter);
      if (overdueOnly) params.set('overdue', 'true');
      const qs = params.toString();
      return api<Issue[]>(`/projects/${projectId}/issues${qs ? `?${qs}` : ''}`);
    },
    ...OVERDUE_REFRESH,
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
        header: 'Ключ',
        cell: (c) => <span className="font-mono text-xs text-[var(--color-text-3)]">{key}-{c.getValue()}</span>,
      }),
      col.accessor('title', {
        header: 'Название задачи',
        cell: (c) => (
          <Link
            href={`/issues/${c.row.original.id}`}
            className="font-medium text-[var(--color-text)] hover:text-[var(--color-accent)] hover:underline"
          >
            {c.getValue()}
          </Link>
        ),
      }),
      col.accessor('priority', { header: 'Приоритет', cell: (c) => <PriorityLabel priority={c.getValue()} /> }),
      col.accessor('dueDate', {
        header: 'Срок',
        cell: (c) => (
          <span className="flex flex-wrap items-center gap-2">
            <span className="whitespace-nowrap">{formatDay(c.getValue())}</span>
            {c.row.original.isOverdue ? <Badge tone="danger">Просрочено</Badge> : null}
          </span>
        ),
      }),
      col.accessor('assigneeId', {
        header: 'Исполнитель',
        enableSorting: false,
        cell: (c) => (
          <Select
            aria-label={`Исполнитель задачи ${c.row.original.title}`}
            className="w-40"
            value={c.getValue() ?? ''}
            onChange={(e) => setAssignee.mutate({ issueId: c.row.original.id, assigneeId: e.target.value || null })}
          >
            <option value="">Не назначен</option>
            {members.data?.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </Select>
        ),
      }),
      col.accessor('status', {
        header: 'Статус',
        cell: (c) => (
          <Select
            aria-label={`Статус задачи ${c.row.original.title}`}
            className="w-36"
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
    data: issues.data ?? NO_ISSUES,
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
          ? 'Проект не найден'
          : 'Не удалось загрузить проект'}
      </p>
    );
  }

  const rows = table.getRowModel().rows;
  // "Нет задач" только без фильтров: при фильтре пустой результат — это «не найдено», а не пустой проект.
  const filtering = filter !== 'ALL' || overdueOnly || search !== '';
  const emptyProject = issues.data !== undefined && issues.data.length === 0 && !filtering;
  const noMatches = issues.data !== undefined && !emptyProject && rows.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Link
          href="/projects"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-[var(--color-text-2)] hover:text-[var(--color-text)]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Проекты
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight text-[var(--color-text)]">
              {project.data ? (
                <>
                  <span className="rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] px-2 py-0.5 font-mono text-sm text-[var(--color-accent)]">
                    {project.data.key}
                  </span>
                  {project.data.name}
                </>
              ) : (
                'Загрузка…'
              )}
            </h1>
          </div>
          <nav aria-label="Представления проекта" className="flex gap-1 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-1 text-sm">
            <span aria-current="page" className="rounded-[var(--radius-md)] bg-[var(--color-surface)] px-3 py-1.5 font-medium text-[var(--color-text)] shadow-[var(--color-shadow)]">
              Список
            </span>
            <Link
              href={`/projects/${projectId}/board`}
              className="rounded-[var(--radius-md)] px-3 py-1.5 font-medium text-[var(--color-text-2)] hover:text-[var(--color-text)]"
            >
              Доска
            </Link>
          </nav>
        </div>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-[var(--color-text)]">Новая задача</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
          onSubmit={form.handleSubmit((v) => createIssue.mutate(v))}
          noValidate
        >
          <Field label="Название задачи" error={form.formState.errors.title?.message}>
            <Input placeholder="Что нужно сделать?" {...form.register('title')} />
          </Field>
          <Field label="Исполнитель">
            <Select {...form.register('assigneeId')}>
              <option value="">Не назначен</option>
              {members.data?.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" disabled={createIssue.isPending}>
            Добавить задачу
          </Button>
        </form>
        {createIssue.isError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
            {createIssue.error instanceof ApiError ? createIssue.error.message : 'Не удалось создать задачу'}
          </p>
        ) : null}
      </Card>

      <div className="flex flex-wrap items-end gap-3">
        <div className="relative w-full sm:w-72">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-[var(--color-text)]">Поиск</span>
            <span className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-3)]" />
              <Input
                type="search"
                placeholder="Поиск по названию"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          </label>
        </div>
        <Field label="Статус" className="w-44">
          <Select value={filter} onChange={(e) => setFilter(e.target.value as 'ALL' | Status)}>
            <option value="ALL">Все статусы</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex h-10 items-center gap-2 text-sm text-[var(--color-text)]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--color-accent)]"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
          />
          Только просроченные
        </label>
      </div>

      <Card className="overflow-hidden p-0">
        {issues.isPending ? <p className="p-5 text-sm text-[var(--color-text-2)]">Загрузка задач…</p> : null}
        {emptyProject ? (
          <p className="p-5 text-sm text-[var(--color-text-2)]">В этом представлении задач пока нет. Добавьте задачу выше.</p>
        ) : null}
        {noMatches ? (
          <p className="p-5 text-sm text-[var(--color-text-2)]">По вашему запросу задачи не найдены.</p>
        ) : null}
        {rows.length > 0 ? (
          <div className="overflow-x-auto" role="region" aria-label="Список задач" tabIndex={0}>
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-[var(--color-surface-2)] text-xs font-medium text-[var(--color-text-2)]">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((h) => {
                      const dir = h.column.getIsSorted() || null;
                      return (
                        <th
                          key={h.id}
                          scope="col"
                          className="px-4 py-2.5 font-medium"
                          aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                        >
                          {h.column.getCanSort() ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 rounded-sm hover:text-[var(--color-text)]"
                              onClick={h.column.getToggleSortingHandler()}
                            >
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              <SortIcon direction={dir} />
                            </button>
                          ) : (
                            flexRender(h.column.columnDef.header, h.getContext())
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-[var(--color-surface-2)]">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3 align-middle">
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
          <p role="alert" className="border-t border-[var(--color-border)] px-5 py-3 text-sm text-[var(--color-danger)]">
            Не удалось изменить статус
          </p>
        ) : null}
      </Card>
    </div>
  );
}

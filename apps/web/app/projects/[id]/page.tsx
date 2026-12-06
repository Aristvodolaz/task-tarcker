'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, use, useMemo, useState } from 'react';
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
  LoadError,
  PriorityLabel,
  SearchIcon,
  Select,
  SortIcon,
} from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { formatDay, Issue, IssuePage, issueHref, issueKey, OVERDUE_REFRESH, Status, STATUSES, STATUS_LABEL } from '@/lib/issues';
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
      <Suspense fallback={<p className="text-sm text-[var(--color-text-2)]">Загрузка…</p>}>
        <ProjectView projectId={id} />
      </Suspense>
    </AppShell>
  );
}

// Stable empty array: a fresh [] on every render makes TanStack Table see new data each time.
const NO_ISSUES: Issue[] = [];

const SORTS = ['number', 'title', 'priority', 'dueDate', 'status'] as const;
type SortId = (typeof SORTS)[number];

function filtersFrom(params: { get(name: string): string | null }) {
  const statusParam = params.get('status');
  const sortParam = params.get('sort');
  return {
    filter: (statusParam && STATUSES.includes(statusParam as Status) ? statusParam : 'ALL') as 'ALL' | Status,
    sort: (SORTS.includes(sortParam as SortId) ? sortParam : 'number') as SortId,
    dir: params.get('dir') === 'desc' ? 'desc' as const : 'asc' as const,
    search: params.get('q') ?? '',
    overdueOnly: params.get('overdue') === 'true',
  };
}

function ProjectView({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const params = useSearchParams();
  const pathname = usePathname();
  // Local state updates in the same event as the click. The URL is updated without a Next navigation,
  // so a checkbox stays checked and a reload still restores the list.
  const [filters, setFilters] = useState(() => filtersFrom(params));
  const { filter, sort, dir, search, overdueOnly } = filters;
  const sorting = useMemo<SortingState>(() => [{ id: sort, desc: dir === 'desc' }], [sort, dir]);

  const writeParams = (patch: Partial<Record<'status' | 'sort' | 'dir' | 'q' | 'overdue', string>>) => {
    setFilters((current) => {
      const next = new URLSearchParams();
      const status = patch.status !== undefined ? patch.status : current.filter === 'ALL' ? '' : current.filter;
      const sortValue = patch.sort !== undefined ? patch.sort : current.sort === 'number' ? '' : current.sort;
      const dirValue = patch.dir !== undefined ? patch.dir : current.dir === 'desc' ? 'desc' : '';
      const q = patch.q !== undefined ? patch.q : current.search;
      const overdue = patch.overdue !== undefined ? patch.overdue : current.overdueOnly ? 'true' : '';
      if (status) next.set('status', status);
      if (sortValue) next.set('sort', sortValue);
      if (dirValue) next.set('dir', dirValue);
      if (q) next.set('q', q);
      if (overdue) next.set('overdue', overdue);
      const qs = next.toString();
      window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
      return filtersFrom(next);
    });
  };

  const project = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });

  const issues = useInfiniteQuery({
    queryKey: ['issues', projectId, filter, overdueOnly, search, sort, dir],
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ projectId, sort, dir, limit: '50' });
      if (filter !== 'ALL') query.set('status', filter);
      if (overdueOnly) query.set('overdue', 'true');
      if (search) query.set('q', search);
      if (pageParam) query.set('cursor', pageParam);
      return api<IssuePage>(`/issues?${query.toString()}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    ...OVERDUE_REFRESH,
  });

  const members = useMembers();
  const key = project.data?.key ?? '';

  const setAssignee = useMutation({
    mutationFn: ({ issueId, assigneeId, expectedVersion }: { issueId: string; assigneeId: string | null; expectedVersion: number }) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify({ assigneeId, expectedVersion }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['issues', projectId] }),
  });

  const setStatus = useMutation({
    mutationFn: ({ issueId, status, expectedVersion }: { issueId: string; status: Status; expectedVersion: number }) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify({ status, expectedVersion }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['issues', projectId] }),
  });

  const columns = useMemo(
    () => [
      col.accessor('number', {
        header: 'Ключ',
        cell: (c) => {
          const href = key ? issueHref(key, c.getValue()) : `/issues/${c.row.original.id}`;
          return (
            <Link href={href} className="font-mono text-xs text-[var(--color-text-3)] hover:text-[var(--color-accent)] hover:underline">
              {key ? issueKey(key, c.getValue()) : `#${c.getValue()}`}
            </Link>
          );
        },
      }),
      col.accessor('title', {
        header: 'Название задачи',
        cell: (c) => (
          <Link
            href={key ? issueHref(key, c.row.original.number) : `/issues/${c.row.original.id}`}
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
            onChange={(e) =>
              setAssignee.mutate({
                issueId: c.row.original.id,
                assigneeId: e.target.value || null,
                expectedVersion: c.row.original.version,
              })
            }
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
            onChange={(e) =>
              setStatus.mutate({
                issueId: c.row.original.id,
                status: e.target.value as Status,
                expectedVersion: c.row.original.version,
              })
            }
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

  const flat = useMemo(() => issues.data?.pages.flatMap((page) => page.items) ?? NO_ISSUES, [issues.data]);

  const table = useReactTable({
    data: flat,
    columns,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      const column = next[0];
      if (!column || !SORTS.includes(column.id as SortId)) {
        writeParams({ sort: '', dir: '' });
        return;
      }
      writeParams({
        sort: column.id === 'number' && !column.desc ? '' : column.id,
        dir: column.desc ? 'desc' : '',
      });
    },
    manualSorting: true,
    manualFiltering: true,
    getCoreRowModel: getCoreRowModel(),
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
  const emptyProject = issues.isSuccess && flat.length === 0 && !filtering;
  const noMatches = issues.isSuccess && flat.length === 0 && filtering;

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
          <LoadError
            className="mt-3"
            message={createIssue.error instanceof ApiError ? createIssue.error.message : 'Не удалось создать задачу'}
            onRetry={() => void form.handleSubmit((v) => createIssue.mutate(v))()}
          />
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
                placeholder="Ключ, название или описание"
                className="pl-9"
                value={search}
                onChange={(e) => writeParams({ q: e.target.value })}
              />
            </span>
          </label>
        </div>
        <Field label="Статус" className="w-44">
          <Select
            value={filter}
            onChange={(e) => writeParams({ status: e.target.value === 'ALL' ? '' : e.target.value })}
          >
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
            onChange={(e) => writeParams({ overdue: e.target.checked ? 'true' : '' })}
          />
          Только просроченные
        </label>
      </div>

      <Card className="overflow-hidden p-0">
        {issues.isPending ? <p className="p-5 text-sm text-[var(--color-text-2)]">Загрузка задач…</p> : null}
        {issues.isError ? (
          <LoadError className="p-5" message="Не удалось загрузить задачи" onRetry={() => void issues.refetch()} />
        ) : null}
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
        {issues.hasNextPage ? (
          <div className="border-t border-[var(--color-border)] px-5 py-3">
            <Button type="button" variant="secondary" disabled={issues.isFetchingNextPage} onClick={() => void issues.fetchNextPage()}>
              Показать ещё
            </Button>
          </div>
        ) : null}
        {setStatus.isError && setStatus.variables ? (
          <LoadError
            className="border-t border-[var(--color-border)] px-5 py-3"
            message="Не удалось изменить статус"
            onRetry={() => setStatus.mutate(setStatus.variables!)}
          />
        ) : null}
        {setAssignee.isError && setAssignee.variables ? (
          <LoadError
            className="border-t border-[var(--color-border)] px-5 py-3"
            message="Не удалось назначить исполнителя"
            onRetry={() => setAssignee.mutate(setAssignee.variables!)}
          />
        ) : null}
      </Card>
    </div>
  );
}

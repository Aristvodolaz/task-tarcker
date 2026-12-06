'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { Badge, Button, Card, Field, Input, LoadError, PageHeader, PriorityLabel, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import {
  formatDay,
  Issue,
  IssuePage,
  issueHref,
  OVERDUE_REFRESH,
  STATUS_LABEL,
  type Priority,
  type Status,
} from '@/lib/issues';
import { useMembers } from '@/lib/members';
import { useSession } from '@/lib/session-store';

const PRESETS = [
  { id: '', label: 'Все' },
  { id: 'assigned', label: 'Назначены мне' },
  { id: 'created', label: 'Созданные мной' },
  { id: 'unassigned', label: 'Без исполнителя' },
  { id: 'overdue', label: 'Просроченные' },
] as const;

const COLUMNS = ['key', 'title', 'priority', 'dueDate', 'status', 'assignee'] as const;
type ColumnId = (typeof COLUMNS)[number];

const COLUMN_LABEL: Record<ColumnId, string> = {
  key: 'Ключ',
  title: 'Название',
  priority: 'Приоритет',
  dueDate: 'Срок',
  status: 'Статус',
  assignee: 'Исполнитель',
};

const SORTS = [
  { id: 'number', label: 'Номер' },
  { id: 'title', label: 'Название' },
  { id: 'priority', label: 'Приоритет' },
  { id: 'dueDate', label: 'Срок' },
  { id: 'status', label: 'Статус' },
  { id: 'createdAt', label: 'Создана' },
] as const;

type SortId = (typeof SORTS)[number]['id'];
const DEFAULT_COLUMNS: ColumnId[] = ['key', 'title', 'priority', 'dueDate', 'status'];

interface SavedView {
  id: string;
  name: string;
  visibility: 'PERSONAL' | 'SHARED';
  sort: string;
  dir: string;
  columns: unknown;
  canEdit: boolean;
  favorite: boolean;
}

function presetOf(value: string | null): string {
  return PRESETS.some((item) => item.id === value) ? (value ?? '') : '';
}

// A preset button is rebound to the signed-in user. The stored view keeps that concrete id.
function filterFor(preset: string, userId: string): Record<string, unknown> {
  if (preset === 'assigned') return { assigneeId: userId };
  if (preset === 'created') return { creatorId: userId };
  if (preset === 'unassigned') return { assigneeId: 'none' };
  if (preset === 'overdue') return { overdue: true };
  return {};
}

function asColumns(value: unknown): ColumnId[] {
  if (!Array.isArray(value)) return DEFAULT_COLUMNS;
  const cols = value.filter((item): item is ColumnId => COLUMNS.includes(item as ColumnId));
  return cols.some((item) => item === 'key' || item === 'title') ? cols : DEFAULT_COLUMNS;
}

function asSort(value: string): SortId {
  return SORTS.some((item) => item.id === value) ? (value as SortId) : 'number';
}

export default function MyIssuesPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-sm text-[var(--color-text-2)]">Загрузка…</p>}>
        <MyIssues />
      </Suspense>
    </AppShell>
  );
}

function MyIssues() {
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const preset = presetOf(params.get('preset'));
  const savedId = params.get('saved');
  const members = useMembers();

  const views = useQuery({
    queryKey: ['saved-views'],
    queryFn: () => api<SavedView[]>('/saved-views'),
  });
  const open = views.data?.find((view) => view.id === savedId) ?? null;

  const issues = useInfiniteQuery({
    queryKey: ['queue', savedId ?? '', preset],
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ limit: '50' });
      if (pageParam) query.set('cursor', pageParam);
      if (savedId) return api<IssuePage>(`/saved-views/${savedId}/issues?${query}`);
      if (preset) query.set('view', preset);
      return api<IssuePage>(`/issues?${query}`);
    },
    getNextPageParam: (page) => page.nextCursor,
    ...OVERDUE_REFRESH,
  });

  const rows = issues.data?.pages.flatMap((page) => page.items) ?? [];
  const first = issues.data?.pages[0];
  const countLabel = first ? (first.countCapped ? '1000+' : String(first.matchCount)) : null;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['saved-views'] });
    void qc.invalidateQueries({ queryKey: ['queue'] });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Мои задачи" description="Очередь по всему пространству и сохранённые виды." />
      <nav aria-label="Виды очереди" className="flex flex-wrap gap-2">
        {PRESETS.map((item) => {
          const href = item.id ? `/issues?preset=${item.id}` : '/issues';
          const active = !savedId && preset === item.id;
          return (
            <Link
              key={item.id || 'all'}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`rounded-[var(--radius-md)] px-3 py-1.5 text-sm font-medium ${
                active
                  ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                  : 'text-[var(--color-text-2)] hover:bg-[var(--color-surface-2)]'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--color-text)]">Сохранённые виды</h2>
        {views.isError ? (
          <LoadError
            message={views.error instanceof ApiError ? views.error.message : 'Не удалось загрузить виды'}
            onRetry={refresh}
          />
        ) : (
          <ul className="flex flex-col gap-1">
            {(views.data ?? []).map((view) => (
              <li key={view.id}>
                <Link
                  href={`/issues?saved=${view.id}`}
                  aria-current={savedId === view.id ? 'page' : undefined}
                  className="text-sm text-[var(--color-accent)] hover:underline"
                >
                  {view.favorite ? '★ ' : ''}
                  {view.name}
                  {view.visibility === 'SHARED' ? ' (общий)' : ''}
                </Link>
              </li>
            ))}
            {views.data?.length === 0 ? (
              <li className="text-sm text-[var(--color-text-2)]">Сохранённых видов нет.</li>
            ) : null}
          </ul>
        )}
        {me ? (
          <ViewForm
            userId={me.id}
            preset={savedId ? '' : preset}
            open={open}
            onCreated={(id) => router.push(`/issues?saved=${id}`)}
            onClosed={() => router.push('/issues')}
            onChanged={refresh}
          />
        ) : null}
      </Card>

      {issues.isError ? (
        <LoadError
          message={issues.error instanceof ApiError ? issues.error.message : 'Не удалось загрузить задачи'}
          onRetry={() => void issues.refetch()}
        />
      ) : (
        <section className="flex flex-col gap-3">
          {countLabel ? <p className="text-sm text-[var(--color-text-2)]">Найдено: {countLabel}</p> : null}
          {issues.isSuccess && rows.length === 0 ? (
            <p className="text-sm text-[var(--color-text-2)]">
              {preset || savedId ? 'По вашему запросу задачи не найдены.' : 'Задач пока нет.'}
            </p>
          ) : null}
          {rows.length > 0 ? (
            <IssueTable
              rows={rows}
              columns={open ? asColumns(open.columns) : DEFAULT_COLUMNS}
              memberName={(id) => members.data?.find((member) => member.userId === id)?.name ?? 'Назначен'}
            />
          ) : null}
          {issues.hasNextPage ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => void issues.fetchNextPage()}
              disabled={issues.isFetchingNextPage}
            >
              Показать ещё
            </Button>
          ) : null}
        </section>
      )}
    </div>
  );
}

function IssueTable({
  rows,
  columns,
  memberName,
}: {
  rows: Issue[];
  columns: ColumnId[];
  memberName: (id: string) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)]">
      <table className="w-full text-left text-sm">
        <thead className="bg-[var(--color-surface-2)] text-[var(--color-text-2)]">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2 font-medium">
                {COLUMN_LABEL[column]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((issue) => (
            <tr key={issue.id} className="border-t border-[var(--color-border)]">
              {columns.map((column) => (
                <td key={column} className="px-3 py-2">
                  <IssueCell issue={issue} column={column} memberName={memberName} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IssueCell({
  issue,
  column,
  memberName,
}: {
  issue: Issue;
  column: ColumnId;
  memberName: (id: string) => string;
}) {
  const href = issue.projectKey ? issueHref(issue.projectKey, issue.number) : `/issues/${issue.id}`;
  if (column === 'key' || column === 'title') {
    const text = column === 'key' && issue.projectKey ? `${issue.projectKey}-${issue.number}` : issue.title;
    return (
      <Link href={href} className="text-[var(--color-accent)] hover:underline">
        {text}
      </Link>
    );
  }
  if (column === 'priority') return <PriorityLabel priority={issue.priority as Priority} />;
  if (column === 'status') return STATUS_LABEL[issue.status as Status];
  if (column === 'dueDate') {
    return (
      <span className="flex items-center gap-2">
        {formatDay(issue.dueDate)}
        {issue.isOverdue ? <Badge tone="danger">Просрочено</Badge> : null}
      </span>
    );
  }
  return issue.assigneeId ? memberName(issue.assigneeId) : 'Не назначен';
}

function ViewForm({
  userId,
  preset,
  open,
  onCreated,
  onClosed,
  onChanged,
}: {
  userId: string;
  preset: string;
  open: SavedView | null;
  onCreated: (id: string) => void;
  onClosed: () => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [sort, setSort] = useState<SortId>('number');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  const [columns, setColumns] = useState<ColumnId[]>(DEFAULT_COLUMNS);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = !open || open.canEdit;

  useEffect(() => {
    setConfirmDelete(false);
    setError(null);
    if (!open) {
      setName('');
      setShared(false);
      setSort('number');
      setDir('asc');
      setColumns(DEFAULT_COLUMNS);
      return;
    }
    setName(open.name);
    setShared(open.visibility === 'SHARED');
    setSort(asSort(open.sort));
    setDir(open.dir === 'desc' ? 'desc' : 'asc');
    setColumns(asColumns(open.columns));
  }, [open?.id]);

  const body = {
    name: name.trim(),
    visibility: shared ? 'SHARED' : 'PERSONAL',
    sort,
    dir,
    columns: COLUMNS.filter((id) => columns.includes(id)),
  };

  const save = useMutation({
    mutationFn: () =>
      open?.canEdit
        ? api<SavedView>(`/saved-views/${open.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        : api<SavedView>('/saved-views', {
            method: 'POST',
            body: JSON.stringify({ ...body, filter: filterFor(preset, userId) }),
          }),
    onSuccess: (view) => {
      setError(null);
      onChanged();
      if (!open?.canEdit) onCreated(view.id);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Не удалось сохранить вид'),
  });

  const copy = useMutation({
    mutationFn: () => api<SavedView>(`/saved-views/${open?.id}/copy`, { method: 'POST' }),
    onSuccess: (view) => {
      onChanged();
      onCreated(view.id);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Не удалось скопировать вид'),
  });

  const star = useMutation({
    mutationFn: () => api(`/saved-views/${open?.id}/favorite`, { method: open?.favorite ? 'DELETE' : 'POST' }),
    onSuccess: onChanged,
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Не удалось изменить избранное'),
  });

  const remove = useMutation({
    mutationFn: () => api(`/saved-views/${open?.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      onChanged();
      onClosed();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Не удалось удалить вид'),
  });

  const toggleColumn = (id: ColumnId) => {
    setColumns((current) => {
      if (!current.includes(id)) return [...current, id];
      const next = current.filter((item) => item !== id);
      return next.includes('key') || next.includes('title') ? next : current;
    });
  };

  return (
    <form
      className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (editable) save.mutate();
      }}
    >
      <Field label="Название вида">
        <Input value={name} onChange={(event) => setName(event.target.value)} required={editable} disabled={!editable} maxLength={80} />
      </Field>
      <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
        <input
          type="checkbox"
          checked={shared}
          disabled={!editable}
          onChange={(event) => setShared(event.target.checked)}
        />
        Общий для пространства
      </label>
      <div className="flex flex-wrap gap-3">
        <Field label="Сортировка" className="min-w-40">
          <Select value={sort} disabled={!editable} onChange={(event) => setSort(event.target.value as SortId)}>
            {SORTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Порядок" className="min-w-40">
          <Select value={dir} disabled={!editable} onChange={(event) => setDir(event.target.value as 'asc' | 'desc')}>
            <option value="asc">По возрастанию</option>
            <option value="desc">По убыванию</option>
          </Select>
        </Field>
      </div>
      <fieldset className="flex flex-wrap gap-3" disabled={!editable}>
        <legend className="text-sm font-medium text-[var(--color-text)]">Колонки</legend>
        {COLUMNS.map((id) => (
          <label key={id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={columns.includes(id)} onChange={() => toggleColumn(id)} />
            {COLUMN_LABEL[id]}
          </label>
        ))}
      </fieldset>
      {error ? <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {editable ? (
          <Button type="submit" disabled={save.isPending || name.trim().length === 0}>
            {open?.canEdit ? 'Сохранить изменения' : 'Сохранить вид'}
          </Button>
        ) : null}
        {open ? (
          <Button type="button" variant="secondary" onClick={() => copy.mutate()} disabled={copy.isPending}>
            Копировать
          </Button>
        ) : null}
        {open ? (
          <Button type="button" variant="secondary" onClick={() => star.mutate()} disabled={star.isPending}>
            {open.favorite ? 'Убрать из избранного' : 'В избранное'}
          </Button>
        ) : null}
        {open?.canEdit && !confirmDelete ? (
          <Button type="button" variant="danger" onClick={() => setConfirmDelete(true)}>
            Удалить
          </Button>
        ) : null}
        {open?.canEdit && confirmDelete ? (
          <>
            <Button type="button" variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
              Удалить навсегда
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
              Отмена
            </Button>
          </>
        ) : null}
      </div>
    </form>
  );
}

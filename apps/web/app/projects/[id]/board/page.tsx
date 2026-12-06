'use client';

import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { ArrowLeftIcon, Badge, GripIcon, LoadError, PriorityLabel, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { Issue, issueHref, issueKey, Status, STATUSES, STATUS_LABEL } from '@/lib/issues';
import { useMembers } from '@/lib/members';

interface Project {
  id: string;
  key: string;
  name: string;
}

// Top accent per column. Text labels carry the meaning too, so colour is not the only cue.
const COLUMN_ACCENT: Record<Status, string> = {
  TODO: 'bg-[var(--color-text-3)]',
  IN_PROGRESS: 'bg-[var(--color-warn)]',
  DONE: 'bg-[var(--color-ok)]',
};

export default function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <AppShell>
      <BoardView projectId={id} />
    </AppShell>
  );
}

function BoardView({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const boardKey = ['board', projectId];

  const project = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<Project>(`/projects/${projectId}`),
  });
  const issues = useQuery({
    queryKey: boardKey,
    queryFn: () => api<Issue[]>(`/projects/${projectId}/issues`),
  });
  const members = useMembers();

  // Pointer sensor with a 5px threshold so a plain click on a card's select does not start a drag.
  // Keyboard users change status with the select on each card; that is the accessible path.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const move = useMutation({
    mutationFn: ({ issueId, status, expectedVersion }: { issueId: string; status: Status; expectedVersion: number }) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify({ status, expectedVersion }) }),
    // Optimistic: the card moves at once; on failure the previous board is restored.
    onMutate: async ({ issueId, status }) => {
      await qc.cancelQueries({ queryKey: boardKey });
      const previous = qc.getQueryData<Issue[]>(boardKey);
      qc.setQueryData<Issue[]>(boardKey, (old) => old?.map((i) => (i.id === issueId ? { ...i, status } : i)));
      setError(null);
      return { previous };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(boardKey, ctx.previous);
      setError(e instanceof ApiError ? `Не удалось переместить задачу: ${e.message}` : 'Не удалось переместить задачу. Изменение отменено.');
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['board', projectId] });
      void qc.invalidateQueries({ queryKey: ['issues', projectId] });
    },
  });

  function onDragEnd(event: DragEndEvent) {
    const issueId = String(event.active.id);
    const target = event.over?.id as Status | undefined;
    const card = issues.data?.find((i) => i.id === issueId);
    if (target && card && target !== card.status) {
      move.mutate({ issueId, status: target, expectedVersion: card.version });
    }
  }

  const byStatus = (s: Status) => (issues.data ?? []).filter((i) => i.status === s);
  const nameOf = (id: string | null) => members.data?.find((m) => m.userId === id)?.name;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Link
          href={`/projects/${projectId}`}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-[var(--color-text-2)] hover:text-[var(--color-text)]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          К списку
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-[var(--color-text-3)]">{project.data?.key ?? ''}</p>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
              {project.data ? project.data.name : 'Доска'}
            </h1>
          </div>
          <nav aria-label="Представления проекта" className="flex gap-1 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-1 text-sm">
            <Link
              href={`/projects/${projectId}`}
              className="rounded-[var(--radius-md)] px-3 py-1.5 font-medium text-[var(--color-text-2)] hover:text-[var(--color-text)]"
            >
              Список
            </Link>
            <span aria-current="page" className="rounded-[var(--radius-md)] bg-[var(--color-surface)] px-3 py-1.5 font-medium text-[var(--color-text)] shadow-[var(--color-shadow)]">
              Доска
            </span>
          </nav>
        </div>
      </div>

      {project.isError ? (
        <p role="alert" className="text-[var(--color-danger)]">
          {project.error instanceof ApiError && project.error.status === 404 ? 'Проект не найден' : 'Не удалось загрузить проект'}
        </p>
      ) : null}
      {error && move.variables ? (
        <LoadError
          className="rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] px-4 py-3"
          message={error}
          onRetry={() => move.mutate(move.variables!)}
        />
      ) : null}
      {issues.isError ? (
        <LoadError message="Не удалось загрузить задачи" onRetry={() => void issues.refetch()} />
      ) : null}

      <DndContext sensors={sensors} onDragEnd={onDragEnd} accessibility={{
        screenReaderInstructions: { draggable: 'Для изменения статуса задачи используйте список статусов на карточке.' },
        announcements: {
          onDragStart: () => 'Начато перемещение задачи.',
          onDragOver: ({ over }) => over ? `Задача над колонкой «${STATUS_LABEL[over.id as Status]}».` : 'Задача вне колонок.',
          onDragEnd: ({ over }) => over ? `Задача отпущена в колонке «${STATUS_LABEL[over.id as Status]}».` : 'Перемещение отменено.',
          onDragCancel: () => 'Перемещение отменено.',
        },
      }}>
        <div className="grid gap-4 md:grid-cols-3">
          {STATUSES.map((s) => (
            <Column key={s} status={s} title={STATUS_LABEL[s]} count={byStatus(s).length}>
              {byStatus(s).length === 0 ? (
                <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] px-3 py-6 text-center text-xs text-[var(--color-text-2)]">
                  Задач пока нет. Перетащите задачу сюда.
                </p>
              ) : null}
              {byStatus(s).map((i) => (
                <IssueCard
                  key={i.id}
                  issue={i}
                  keyPrefix={project.data?.key ?? ''}
                  assignee={nameOf(i.assigneeId)}
                  onStatus={(status) => move.mutate({ issueId: i.id, status, expectedVersion: i.version })}
                />
              ))}
            </Column>
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function Column({
  status,
  title,
  count,
  children,
}: {
  status: Status;
  title: string;
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${title} (${count})`}
      className={`flex min-h-48 flex-col gap-3 overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--color-surface-2)] p-3 transition-colors ${
        isOver ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]' : 'border-[var(--color-border)]'
      }`}
    >
      <span aria-hidden className={`-mx-3 -mt-3 mb-1 h-1 ${COLUMN_ACCENT[status]}`} />
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold text-[var(--color-text)]">{title}</h2>
        <Badge>{count}</Badge>
      </div>
      {children}
    </section>
  );
}

function IssueCard({
  issue,
  keyPrefix,
  assignee,
  onStatus,
}: {
  issue: Issue;
  keyPrefix: string;
  assignee: string | undefined;
  onStatus: (status: Status) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: issue.id, attributes: { roleDescription: 'перетаскиваемая задача' } });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm shadow-[var(--color-shadow)] transition-shadow ${
        isDragging ? 'opacity-70 shadow-lg' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {keyPrefix ? (
          <Link href={issueHref(keyPrefix, issue.number)} className="font-mono text-xs text-[var(--color-text-3)] hover:text-[var(--color-accent)] hover:underline">
            {issueKey(keyPrefix, issue.number)}
          </Link>
        ) : (
          <span className="font-mono text-xs text-[var(--color-text-3)]">#{issue.number}</span>
        )}
        {/* Drag handle only: keeps the card a plain article with a link and a select inside. */}
        <button
          type="button"
          aria-label={`Перетащить ${issue.title}`}
          title="Перетащите для перемещения"
          className="-my-2 -mr-2 flex min-h-11 min-w-11 touch-none cursor-grab items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text-3)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)]"
          {...attributes}
          {...listeners}
        >
          <GripIcon />
        </button>
      </div>
      <Link
        href={keyPrefix ? issueHref(keyPrefix, issue.number) : `/issues/${issue.id}`}
        className="font-medium leading-snug text-[var(--color-text)] hover:text-[var(--color-accent)] hover:underline"
      >
        {issue.title}
      </Link>
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-2)]">
        <PriorityLabel priority={issue.priority} />
        <span className="truncate">{assignee ?? 'Не назначен'}</span>
      </div>
      <Select
        aria-label={`Статус задачи ${issue.title}`}
        value={issue.status}
        onChange={(e) => onStatus(e.target.value as Status)}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </Select>
    </article>
  );
}

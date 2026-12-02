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
import { Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { Issue, Status, STATUSES, STATUS_LABEL } from '@/lib/issues';
import { useMembers } from '@/lib/members';

interface Project {
  id: string;
  key: string;
  name: string;
}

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
    mutationFn: ({ issueId, status }: { issueId: string; status: Status }) =>
      api<Issue>(`/issues/${issueId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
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
      setError(e instanceof ApiError ? `Move failed: ${e.message}` : 'Move failed. The change was reverted.');
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['board', projectId] });
      void qc.invalidateQueries({ queryKey: ['issues', projectId] });
    },
  });

  function onDragEnd(event: DragEndEvent) {
    const issueId = String(event.active.id);
    const target = event.over?.id as Status | undefined;
    const current = issues.data?.find((i) => i.id === issueId)?.status;
    if (target && current && target !== current) move.mutate({ issueId, status: target });
  }

  const byStatus = (s: Status) => (issues.data ?? []).filter((i) => i.status === s);
  const nameOf = (id: string | null) => members.data?.find((m) => m.userId === id)?.name;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/projects/${projectId}`} className="text-sm text-[var(--color-accent)] hover:underline">
          ← Back to list
        </Link>
        <h1 className="text-xl font-semibold text-[var(--color-text)]">
          {project.data ? project.data.name : 'Board'}
        </h1>
        <nav className="mt-2 flex gap-4 text-sm">
          <Link href={`/projects/${projectId}`} className="text-[var(--color-accent)] hover:underline">
            List
          </Link>
          <span className="font-medium text-[var(--color-text)]">Board</span>
        </nav>
      </div>

      {project.isError ? (
        <p role="alert" className="text-[var(--color-danger)]">
          {project.error instanceof ApiError && project.error.status === 404 ? 'Project not found' : 'Could not load project'}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
      {issues.isError ? (
        <p role="alert" className="text-[var(--color-danger)]">
          Could not load issues
        </p>
      ) : null}

      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="grid gap-4 md:grid-cols-3">
          {STATUSES.map((s) => (
            <Column key={s} status={s} title={`${STATUS_LABEL[s]} (${byStatus(s).length})`}>
              {byStatus(s).length === 0 ? <p className="text-xs text-[var(--color-text-muted)]">No issues. Drop here to move.</p> : null}
              {byStatus(s).map((i) => (
                <IssueCard
                  key={i.id}
                  issue={i}
                  keyPrefix={project.data?.key ?? ''}
                  assignee={nameOf(i.assigneeId)}
                  onStatus={(status) => move.mutate({ issueId: i.id, status })}
                />
              ))}
            </Column>
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function Column({ status, title, children }: { status: Status; title: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={title}
      className={`flex min-h-40 flex-col gap-3 rounded-lg border p-3 ${
        isOver ? 'border-[var(--color-accent)]' : 'border-[var(--color-border)]'
      } bg-[var(--color-surface-muted)]`}
    >
      <h2 className="text-sm font-semibold text-[var(--color-text)]">{title}</h2>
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
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: issue.id });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`flex flex-col gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm ${
        isDragging ? 'opacity-70 shadow-lg' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-[var(--color-text-muted)]">
          {keyPrefix}-{issue.number}
        </span>
        {/* Drag handle only: keeps the card a plain article with a link and a select inside. */}
        <button
          type="button"
          aria-label={`Drag ${issue.title}`}
          title="Drag to move"
          className="-my-2 -mr-2 flex min-h-11 min-w-11 touch-none cursor-grab items-center justify-center rounded text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
      </div>
      <Link href={`/issues/${issue.id}`} className="font-medium text-[var(--color-accent)] hover:underline">
        {issue.title}
      </Link>
      <span className="text-xs text-[var(--color-text-muted)]">
        {issue.priority} · {assignee ?? 'Unassigned'}
      </span>
      <Select
        aria-label={`Status of ${issue.title}`}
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

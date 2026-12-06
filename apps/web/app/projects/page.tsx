'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Badge, Button, Card, ChevronRightIcon, Field, Input, LoadError, PageHeader } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useMyRole } from '@/lib/members';

interface Project {
  id: string;
  key: string;
  name: string;
}

const createSchema = z.object({
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, 'От 2 до 10 латинских букв или цифр, первый символ — буква'),
  name: z.string().trim().min(1, 'Заполните поле').max(120, 'Не более 120 символов'),
});

export default function ProjectsPage() {
  return (
    <AppShell>
      <ProjectsView />
    </AppShell>
  );
}

function ProjectsView() {
  const qc = useQueryClient();
  const role = useMyRole();
  const projects = useQuery({ queryKey: ['projects'], queryFn: () => api<Project[]>('/projects') });
  const form = useForm({
    resolver: zodResolver(createSchema),
    defaultValues: { key: '', name: '' },
  });

  const create = useMutation({
    mutationFn: (values: z.infer<typeof createSchema>) =>
      api<Project>('/projects', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: () => {
      form.reset();
      void qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  const canCreate = role === 'OWNER' || role === 'ADMIN';

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Проекты" description="Проекты объединяют задачи. Каждая задача получает номер, например KMS-12." />

      <Card className="p-0">
        {projects.isPending ? <p className="p-5 text-sm text-[var(--color-text-2)]">Загрузка проектов…</p> : null}
        {projects.isError ? (
          <LoadError
            className="p-5"
            message={projects.error instanceof ApiError ? projects.error.message : 'Не удалось загрузить проекты'}
            onRetry={() => void projects.refetch()}
          />
        ) : null}
        {projects.data && projects.data.length === 0 ? (
          <p className="p-5 text-sm text-[var(--color-text-2)]">
            Проектов пока нет.{canCreate ? ' Создайте первый проект ниже.' : ' Попросите владельца или администратора создать проект.'}
          </p>
        ) : null}
        {projects.data && projects.data.length > 0 ? (
          <ul className="divide-y divide-[var(--color-border)]">
            {projects.data.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/projects/${p.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--color-surface-2)]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Badge tone="accent" className="font-mono">
                      {p.key}
                    </Badge>
                    <span className="truncate font-medium text-[var(--color-text)]">{p.name}</span>
                  </span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-[var(--color-text-3)]" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {canCreate ? (
        <Card>
          <h2 className="text-base font-semibold text-[var(--color-text)]">Новый проект</h2>
          <p className="mb-5 mt-1 text-sm text-[var(--color-text-2)]">
            Ключ — код из 2–10 латинских букв или цифр, который используется в начале номера задачи.
          </p>
          <form
            className="grid gap-4 sm:grid-cols-[9rem_1fr_auto] sm:items-end"
            onSubmit={form.handleSubmit((v) => create.mutate(v))}
            noValidate
          >
            <Field label="Ключ" error={form.formState.errors.key?.message}>
              <Input className="uppercase" {...form.register('key')} />
            </Field>
            <Field label="Название" error={form.formState.errors.name?.message}>
              <Input {...form.register('name')} />
            </Field>
            <Button type="submit" disabled={create.isPending}>
              Создать проект
            </Button>
          </form>
          {create.isError ? (
            <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
              {create.error instanceof ApiError ? create.error.message : 'Не удалось создать проект'}
            </p>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

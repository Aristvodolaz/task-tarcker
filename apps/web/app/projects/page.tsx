'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Button, Card, Field, Input } from '@/components/ui';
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
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, '2-10 letters or digits, starting with a letter'),
  name: z.string().trim().min(1, 'Name is required').max(120),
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

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-[var(--color-text)]">Projects</h1>

      <Card>
        {projects.isPending ? <p className="text-[var(--color-text-muted)]">Loading projects…</p> : null}
        {projects.isError ? (
          <p role="alert" className="text-[var(--color-danger)]">
            {projects.error instanceof ApiError ? projects.error.message : 'Could not load projects'}
          </p>
        ) : null}
        {projects.data && projects.data.length === 0 ? (
          <p className="text-[var(--color-text-muted)]">No projects yet. Create the first one below.</p>
        ) : null}
        {projects.data && projects.data.length > 0 ? (
          <ul className="divide-y divide-[var(--color-border)]">
            {projects.data.map((p) => (
              <li key={p.id} className="py-3">
                <Link href={`/projects/${p.id}`} className="font-medium text-[var(--color-accent)] hover:underline">
                  <span className="mr-2 font-mono text-xs text-[var(--color-text-muted)]">{p.key}</span>
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {role === 'OWNER' || role === 'ADMIN' ? (
      <Card>
        <h2 className="mb-4 text-base font-semibold text-[var(--color-text)]">New project</h2>
        <form
          className="grid gap-4 sm:grid-cols-[8rem_1fr_auto] sm:items-end"
          onSubmit={form.handleSubmit((v) => create.mutate(v))}
          noValidate
        >
          <Field label="Key" error={form.formState.errors.key?.message}>
            <Input className="uppercase" {...form.register('key')} />
          </Field>
          <Field label="Name" error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} />
          </Field>
          <Button type="submit" disabled={create.isPending}>
            Create project
          </Button>
        </form>
        {create.isError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
            {create.error instanceof ApiError ? create.error.message : 'Could not create project'}
          </p>
        ) : null}
      </Card>
      ) : null}
    </div>
  );
}

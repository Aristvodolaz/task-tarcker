'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { use, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Card, Field, Input } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session-store';

interface Preview {
  email: string;
  role: 'ADMIN' | 'MEMBER';
  workspaceName: string;
}

interface Session {
  accessToken: string;
  user: { id: string; email: string; name: string };
  tenant: { id: string; slug: string };
}

// Name is only needed for a new account; the server enforces it and explains when missing.
const schema = z.object({
  name: z.string().trim().max(100),
  password: z.string().min(1, 'Password is required'),
});

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const preview = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api<Preview>(`/invitations/by-token/${token}`),
    retry: false,
  });

  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', password: '' } });

  const accept = useMutation({
    mutationFn: (v: z.infer<typeof schema>) =>
      api<Session>('/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token, name: v.name || undefined, password: v.password }),
      }),
    onSuccess: (s) => {
      setSession(s);
      router.replace('/projects');
    },
    onError: (e) => setServerError(e instanceof ApiError ? e.message : 'Could not accept invitation'),
  });

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <h1 className="mb-4 text-2xl font-semibold text-[var(--color-text)]">Join a workspace</h1>
      <Card>
        {preview.isPending ? <p className="text-[var(--color-text-muted)]">Checking invitation…</p> : null}
        {preview.isError ? (
          <p role="alert" className="text-[var(--color-danger)]">
            This invitation is invalid, has already been used, or has expired.
          </p>
        ) : null}
        {preview.data ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((v) => {
              setServerError(null);
              accept.mutate(v);
            })}
            noValidate
          >
            <p className="text-sm text-[var(--color-text-muted)]">
              You were invited to <strong className="text-[var(--color-text)]">{preview.data.workspaceName}</strong> as{' '}
              {preview.data.role === 'ADMIN' ? 'an admin' : 'a member'}, using {preview.data.email}.
              If you already have an account with this email, enter its password. Otherwise choose a password
              for a new account.
            </p>
            <Field label="Your name (new accounts only)" error={form.formState.errors.name?.message}>
              <Input autoComplete="name" {...form.register('name')} />
            </Field>
            <Field label="Password" error={form.formState.errors.password?.message}>
              <Input type="password" autoComplete="new-password" {...form.register('password')} />
            </Field>
            {serverError ? (
              <p role="alert" className="text-sm text-[var(--color-danger)]">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" disabled={accept.isPending}>
              Join workspace
            </Button>
          </form>
        ) : null}
      </Card>
    </main>
  );
}

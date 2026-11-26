'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session-store';
import { Button, Card, Field, Input } from '@/components/ui';

const loginSchema = z.object({
  workspaceSlug: z.string().trim().min(1, 'Workspace is required'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  workspaceName: z.string().trim().min(2, 'At least 2 characters').max(80),
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(10, 'At least 10 characters'),
});

type Session = {
  accessToken: string;
  user: { id: string; email: string; name: string };
  tenant: { id: string; slug: string };
};

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [serverError, setServerError] = useState<string | null>(null);
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { workspaceSlug: '', email: '', password: '' },
  });
  const registerForm = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { workspaceName: '', name: '', email: '', password: '' },
  });

  async function submitLogin(values: z.infer<typeof loginSchema>) {
    setServerError(null);
    try {
      const s = await api<Session>('/auth/login', { method: 'POST', body: JSON.stringify(values) });
      setSession(s);
      router.replace('/projects');
    } catch (e) {
      setServerError(e instanceof ApiError ? e.message : 'Could not sign in');
    }
  }

  async function submitRegister(values: z.infer<typeof registerSchema>) {
    setServerError(null);
    try {
      const s = await api<Session>('/auth/register', { method: 'POST', body: JSON.stringify(values) });
      setSession(s);
      router.replace('/projects');
    } catch (e) {
      setServerError(e instanceof ApiError ? e.message : 'Could not create workspace');
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <h1 className="mb-4 text-2xl font-semibold text-[var(--color-text)]">Komus Track</h1>
      <Card>
        <div role="tablist" className="mb-4 flex gap-2">
          <Button
            role="tab"
            aria-selected={mode === 'login'}
            variant={mode === 'login' ? 'primary' : 'ghost'}
            onClick={() => setMode('login')}
          >
            Sign in
          </Button>
          <Button
            role="tab"
            aria-selected={mode === 'register'}
            variant={mode === 'register' ? 'primary' : 'ghost'}
            onClick={() => setMode('register')}
          >
            Create workspace
          </Button>
        </div>

        {mode === 'login' ? (
          <form className="flex flex-col gap-4" onSubmit={loginForm.handleSubmit(submitLogin)} noValidate>
            <Field label="Workspace" error={loginForm.formState.errors.workspaceSlug?.message}>
              <Input autoComplete="organization" {...loginForm.register('workspaceSlug')} />
            </Field>
            <Field label="Email" error={loginForm.formState.errors.email?.message}>
              <Input type="email" autoComplete="email" {...loginForm.register('email')} />
            </Field>
            <Field label="Password" error={loginForm.formState.errors.password?.message}>
              <Input type="password" autoComplete="current-password" {...loginForm.register('password')} />
            </Field>
            {serverError ? (
              <p role="alert" className="text-sm text-[var(--color-danger)]">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" disabled={loginForm.formState.isSubmitting}>
              Sign in
            </Button>
          </form>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={registerForm.handleSubmit(submitRegister)}
            noValidate
          >
            <Field label="Workspace name" error={registerForm.formState.errors.workspaceName?.message}>
              <Input {...registerForm.register('workspaceName')} />
            </Field>
            <Field label="Your name" error={registerForm.formState.errors.name?.message}>
              <Input autoComplete="name" {...registerForm.register('name')} />
            </Field>
            <Field label="Email" error={registerForm.formState.errors.email?.message}>
              <Input type="email" autoComplete="email" {...registerForm.register('email')} />
            </Field>
            <Field label="Password" error={registerForm.formState.errors.password?.message}>
              <Input type="password" autoComplete="new-password" {...registerForm.register('password')} />
            </Field>
            {serverError ? (
              <p role="alert" className="text-sm text-[var(--color-danger)]">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" disabled={registerForm.formState.isSubmitting}>
              Create workspace
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}

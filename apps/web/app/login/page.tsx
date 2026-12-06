'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthFrame } from '@/components/auth-frame';
import { Button, Field, Input } from '@/components/ui';
import { api, ApiError, EXPIRED_KEY } from '@/lib/api';
import { useSession } from '@/lib/session-store';

const loginSchema = z.object({
  workspaceSlug: z.string().trim().min(1, 'Укажите рабочее пространство'),
  email: z.string().trim().email('Введите корректный адрес электронной почты'),
  password: z.string().min(1, 'Введите пароль'),
});

const registerSchema = z.object({
  workspaceName: z.string().trim().min(2, 'Не менее 2 символов').max(80, 'Не более 80 символов'),
  name: z.string().trim().min(1, 'Заполните поле').max(100, 'Не более 100 символов'),
  email: z.string().trim().email('Введите корректный адрес электронной почты'),
  password: z.string().min(10, 'Не менее 10 символов'),
});

type Session = {
  accessToken: string;
  user: { id: string; email: string; name: string };
  tenant: { id: string; slug: string };
};

const TAB_BASE = 'flex-1 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [serverError, setServerError] = useState<string | null>(null);
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(EXPIRED_KEY)) {
        sessionStorage.removeItem(EXPIRED_KEY);
        setServerError('Сессия истекла. Войдите снова.');
      }
    } catch {
      /* storage blocked: no notice */
    }
  }, []);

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
      setServerError(e instanceof ApiError ? e.message : 'Не удалось войти');
    }
  }

  async function submitRegister(values: z.infer<typeof registerSchema>) {
    setServerError(null);
    try {
      const s = await api<Session>('/auth/register', { method: 'POST', body: JSON.stringify(values) });
      setSession(s);
      router.replace('/projects');
    } catch (e) {
      setServerError(e instanceof ApiError ? e.message : 'Не удалось создать пространство');
    }
  }

  return (
    <AuthFrame title="Komus Track">
      <div role="tablist" className="mb-5 flex gap-1 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-1">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={`${TAB_BASE} ${
            mode === 'login'
              ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--color-shadow)]'
              : 'text-[var(--color-text-2)] hover:text-[var(--color-text)]'
          }`}
          onClick={() => setMode('login')}
        >
          Войти
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={`${TAB_BASE} ${
            mode === 'register'
              ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--color-shadow)]'
              : 'text-[var(--color-text-2)] hover:text-[var(--color-text)]'
          }`}
          onClick={() => setMode('register')}
        >
          Создать пространство
        </button>
      </div>

      {mode === 'login' ? (
        <form className="flex flex-col gap-4" onSubmit={loginForm.handleSubmit(submitLogin)} noValidate>
          <Field label="Рабочее пространство" error={loginForm.formState.errors.workspaceSlug?.message}>
            <Input autoComplete="organization" {...loginForm.register('workspaceSlug')} />
          </Field>
          <Field label="Электронная почта" error={loginForm.formState.errors.email?.message}>
            <Input type="email" autoComplete="email" {...loginForm.register('email')} />
          </Field>
          <Field label="Пароль" error={loginForm.formState.errors.password?.message}>
            <Input type="password" autoComplete="current-password" {...loginForm.register('password')} />
          </Field>
          {serverError ? (
            <p role="alert" className="text-sm text-[var(--color-danger)]">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" className="mt-1 w-full" disabled={loginForm.formState.isSubmitting}>
            Войти
          </Button>
        </form>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={registerForm.handleSubmit(submitRegister)} noValidate>
          <Field label="Название пространства" error={registerForm.formState.errors.workspaceName?.message}>
            <Input {...registerForm.register('workspaceName')} />
          </Field>
          <Field label="Ваше имя" error={registerForm.formState.errors.name?.message}>
            <Input autoComplete="name" {...registerForm.register('name')} />
          </Field>
          <Field label="Электронная почта" error={registerForm.formState.errors.email?.message}>
            <Input type="email" autoComplete="email" {...registerForm.register('email')} />
          </Field>
          <Field label="Пароль" error={registerForm.formState.errors.password?.message}>
            <Input type="password" autoComplete="new-password" {...registerForm.register('password')} />
          </Field>
          {serverError ? (
            <p role="alert" className="text-sm text-[var(--color-danger)]">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" className="mt-1 w-full" disabled={registerForm.formState.isSubmitting}>
            Создать пространство
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}

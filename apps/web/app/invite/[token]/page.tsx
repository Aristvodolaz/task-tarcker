'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { use, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthFrame } from '@/components/auth-frame';
import { Button, Field, Input } from '@/components/ui';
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
  name: z.string().trim().max(100, 'Не более 100 символов'),
  password: z.string().min(1, 'Введите пароль'),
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
    onError: (e) => setServerError(e instanceof ApiError ? e.message : 'Не удалось принять приглашение'),
  });

  return (
    <AuthFrame title="Присоединиться к пространству">
      {preview.isPending ? <p className="text-sm text-[var(--color-text-2)]">Проверка приглашения…</p> : null}
      {preview.isError ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          Приглашение недействительно, уже использовано или срок его действия истёк.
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
          <p className="rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm text-[var(--color-text-2)]">
            Вас пригласили в <strong className="text-[var(--color-text)]">{preview.data.workspaceName}</strong> в роли{' '}
            {preview.data.role === 'ADMIN' ? 'администратора' : 'участника'}. Адрес: {preview.data.email}. Если у вас уже
            есть аккаунт с этим адресом, введите его пароль. Иначе придумайте пароль для нового аккаунта.
          </p>
          <Field label="Ваше имя (для нового аккаунта)" error={form.formState.errors.name?.message}>
            <Input autoComplete="name" {...form.register('name')} />
          </Field>
          <Field label="Пароль" error={form.formState.errors.password?.message}>
            <Input type="password" autoComplete="new-password" {...form.register('password')} />
          </Field>
          {serverError ? (
            <p role="alert" className="text-sm text-[var(--color-danger)]">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" className="mt-1 w-full" disabled={accept.isPending}>
            Присоединиться
          </Button>
        </form>
      ) : null}
    </AuthFrame>
  );
}

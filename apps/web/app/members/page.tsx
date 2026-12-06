'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Avatar, Badge, Button, Card, Field, Input, LoadError, PageHeader, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useMembers, useMyRole, type Member } from '@/lib/members';
import { useSession } from '@/lib/session-store';

interface PendingInvitation {
  id: string;
  email: string;
  role: 'ADMIN' | 'MEMBER';
  expiresAt: string;
}

interface CreatedInvitation extends PendingInvitation {
  token: string;
}

const inviteSchema = z.object({
  email: z.string().trim().email('Введите корректный адрес электронной почты'),
  role: z.enum(['ADMIN', 'MEMBER']),
});

const ROLE_TONE: Record<Member['role'], 'accent' | 'warn' | 'neutral'> = {
  OWNER: 'accent',
  ADMIN: 'warn',
  MEMBER: 'neutral',
};

export default function MembersPage() {
  return (
    <AppShell>
      <MembersView />
    </AppShell>
  );
}

// Mirrors the server rule (members.service.ts): owner manages non-owners, admin manages members.
// The server still enforces it; this only decides which controls to show.
function canManage(actorRole: Member['role'] | undefined, actorId: string | undefined, target: Member) {
  if (target.userId === actorId) return false;
  if (actorRole === 'OWNER') return target.role !== 'OWNER';
  return actorRole === 'ADMIN' && target.role === 'MEMBER';
}

function MembersView() {
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const myRole = useMyRole();
  const members = useMembers();
  const [link, setLink] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const canInvite = myRole === 'OWNER' || myRole === 'ADMIN';

  const pending = useQuery({
    queryKey: ['invitations'],
    queryFn: () => api<PendingInvitation[]>('/invitations'),
    enabled: canInvite,
  });

  const form = useForm({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: 'MEMBER' as const },
  });

  const invite = useMutation({
    mutationFn: (v: z.infer<typeof inviteSchema>) =>
      api<CreatedInvitation>('/invitations', { method: 'POST', body: JSON.stringify(v) }),
    onSuccess: (inv) => {
      setLink(`${window.location.origin}/invite/${inv.token}`);
      form.reset({ email: '', role: 'MEMBER' });
      void qc.invalidateQueries({ queryKey: ['invitations'] });
    },
  });

  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: 'ADMIN' | 'MEMBER' }) =>
      api<Member>(`/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['members'] });
    },
    onError: (e) => setActionError(e instanceof ApiError ? e.message : 'Не удалось изменить роль'),
  });

  const remove = useMutation({
    mutationFn: (userId: string) => api<null>(`/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['members'] });
    },
    onError: (e) => setActionError(e instanceof ApiError ? e.message : 'Не удалось удалить участника'),
  });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Участники" description="Участники рабочего пространства и их роли." />

      <Card className="overflow-hidden p-0">
        {members.isPending ? <p className="p-5 text-sm text-[var(--color-text-2)]">Загрузка участников…</p> : null}
        {members.isError ? (
          <LoadError className="p-5" message="Не удалось загрузить участников" onRetry={() => void members.refetch()} />
        ) : null}
        {actionError ? (
          <p role="alert" className="border-b border-[var(--color-border)] px-5 py-3 text-sm text-[var(--color-danger)]">
            {actionError}
          </p>
        ) : null}
        {members.data ? (
          <div className="overflow-x-auto" role="region" aria-label="Список участников" tabIndex={0}>
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="bg-[var(--color-surface-2)] text-xs uppercase tracking-wide text-[var(--color-text-2)]">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">Имя</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Электронная почта</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Роль</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {members.data.map((m) => {
                  const manageable = canManage(myRole, me?.id, m);
                  return (
                    <tr key={m.userId} className="hover:bg-[var(--color-surface-2)]">
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={m.name} />
                          <span className="font-medium text-[var(--color-text)]">{m.name}</span>
                        </span>
                      </td>
                      <td className="break-all px-5 py-3 text-[var(--color-text-2)]">{m.email}</td>
                      <td className="px-5 py-3">
                        {manageable && myRole === 'OWNER' ? (
                          <Select
                            aria-label={`Роль участника ${m.name}`}
                            className="w-36"
                            value={m.role}
                            onChange={(e) =>
                              changeRole.mutate({ userId: m.userId, role: e.target.value as 'ADMIN' | 'MEMBER' })
                            }
                          >
                            <option value="MEMBER">Участник</option>
                            <option value="ADMIN">Администратор</option>
                          </Select>
                        ) : (
                          <Badge tone={ROLE_TONE[m.role]}>{m.role === 'OWNER' ? 'Владелец' : m.role === 'ADMIN' ? 'Администратор' : 'Участник'}</Badge>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {manageable ? (
                          <Button
                            variant="danger"
                            className="h-9 px-3"
                            onClick={() => {
                              if (window.confirm(`Удалить участника ${m.name} из рабочего пространства?`)) remove.mutate(m.userId);
                            }}
                          >
                            Удалить
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>

      {canInvite ? (
        <Card>
          <h2 className="text-base font-semibold text-[var(--color-text)]">Пригласить участника</h2>
          <p className="mb-5 mt-1 text-sm text-[var(--color-text-2)]">
            Одноразовая ссылка-приглашение действует 7 дней.
          </p>
          <form
            className="grid gap-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end"
            onSubmit={form.handleSubmit((v) => invite.mutate(v))}
            noValidate
          >
            <Field label="Электронная почта" error={form.formState.errors.email?.message}>
              <Input type="email" {...form.register('email')} />
            </Field>
            <Field label="Роль">
              <Select {...form.register('role')}>
                <option value="MEMBER">Участник</option>
                <option value="ADMIN">Администратор</option>
              </Select>
            </Field>
            <Button type="submit" disabled={invite.isPending}>
              Создать приглашение
            </Button>
          </form>
          {invite.isError ? (
            <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
              {invite.error instanceof ApiError ? invite.error.message : 'Не удалось создать приглашение'}
            </p>
          ) : null}
          {link ? (
            <div className="mt-5 flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] p-4">
              <p className="text-sm text-[var(--color-text)]">
                Отправьте эту ссылку участнику. Она действует один раз в течение 7 дней и больше не будет показана.
              </p>
              <Input readOnly aria-label="Ссылка-приглашение" value={link} onFocus={(e) => e.currentTarget.select()} />
            </div>
          ) : null}

          <h3 className="mb-2 mt-6 text-sm font-semibold text-[var(--color-text)]">Ожидающие приглашения</h3>
          {pending.isError ? (
            <LoadError message="Не удалось загрузить приглашения" onRetry={() => void pending.refetch()} />
          ) : null}
          {pending.data && pending.data.length === 0 ? (
            <p className="text-sm text-[var(--color-text-2)]">Нет приглашений.</p>
          ) : null}
          {pending.data && pending.data.length > 0 ? (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {pending.data.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-[var(--color-text)]">{p.email}</span>
                  <span className="flex items-center gap-2 text-[var(--color-text-2)]">
                    <Badge>{p.role === 'ADMIN' ? 'Администратор' : 'Участник'}</Badge>
                    Действует до {new Date(p.expiresAt).toLocaleDateString('ru-RU')}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

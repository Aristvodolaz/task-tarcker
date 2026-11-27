'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Button, Card, Field, Input, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session-store';

interface Member {
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
}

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
  email: z.string().trim().email('Enter a valid email'),
  role: z.enum(['ADMIN', 'MEMBER']),
});

export default function MembersPage() {
  return (
    <AppShell>
      <MembersView />
    </AppShell>
  );
}

function MembersView() {
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const [link, setLink] = useState<string | null>(null);

  const members = useQuery({ queryKey: ['members'], queryFn: () => api<Member[]>('/members') });
  const myRole = members.data?.find((m) => m.userId === me?.id)?.role;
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

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-[var(--color-text)]">Members</h1>

      <Card>
        {members.isPending ? <p className="text-[var(--color-text-muted)]">Loading members…</p> : null}
        {members.data ? (
          <table className="w-full text-left text-sm">
            <thead className="text-[var(--color-text-muted)]">
              <tr>
                <th className="py-2 font-medium">Name</th>
                <th className="py-2 font-medium">Email</th>
                <th className="py-2 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {members.data.map((m) => (
                <tr key={m.userId}>
                  <td className="py-2 text-[var(--color-text)]">{m.name}</td>
                  <td className="py-2 break-all">{m.email}</td>
                  <td className="py-2">{m.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      {canInvite ? (
        <Card>
          <h2 className="mb-4 text-base font-semibold text-[var(--color-text)]">Invite someone</h2>
          <form
            className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
            onSubmit={form.handleSubmit((v) => invite.mutate(v))}
            noValidate
          >
            <Field label="Email" error={form.formState.errors.email?.message}>
              <Input type="email" {...form.register('email')} />
            </Field>
            <Field label="Role">
              <Select {...form.register('role')}>
                <option value="MEMBER">Member</option>
                <option value="ADMIN">Admin</option>
              </Select>
            </Field>
            <Button type="submit" disabled={invite.isPending}>
              Create invitation
            </Button>
          </form>
          {invite.isError ? (
            <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
              {invite.error instanceof ApiError ? invite.error.message : 'Could not create invitation'}
            </p>
          ) : null}
          {link ? (
            <div className="mt-4 flex flex-col gap-2">
              <p className="text-sm text-[var(--color-text-muted)]">
                Send this link to the person. It works once and expires in 7 days. It will not be shown again.
              </p>
              <Input readOnly aria-label="Invitation link" value={link} onFocus={(e) => e.currentTarget.select()} />
            </div>
          ) : null}

          <h3 className="mb-2 mt-6 text-sm font-semibold text-[var(--color-text)]">Pending invitations</h3>
          {pending.data && pending.data.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">None.</p>
          ) : null}
          {pending.data && pending.data.length > 0 ? (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {pending.data.map((p) => (
                <li key={p.id} className="py-2">
                  {p.email} — {p.role === 'ADMIN' ? 'Admin' : 'Member'}, expires{' '}
                  {new Date(p.expiresAt).toLocaleDateString()}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

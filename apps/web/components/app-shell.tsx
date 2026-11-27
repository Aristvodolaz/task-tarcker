'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useSession } from '@/lib/session-store';
import { Button } from './ui';

// Client-side gate for protected pages. The API enforces the real check on every call.
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const token = useSession((s) => s.accessToken);
  const user = useSession((s) => s.user);
  const tenant = useSession((s) => s.tenant);
  const clear = useSession((s) => s.clear);

  useEffect(() => {
    if (!token) router.replace('/login');
  }, [token, router]);

  if (!token) return null;

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 sm:px-6">
        <nav className="flex items-center gap-4">
          <Link href="/projects" className="font-semibold text-[var(--color-text)]">
            Komus Track
          </Link>
          <Link href="/members" className="text-sm text-[var(--color-accent)] hover:underline">
            Members
          </Link>
          {tenant ? <span className="text-sm text-[var(--color-text-muted)]">{tenant.slug}</span> : null}
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-[var(--color-text-muted)] sm:inline">{user?.name}</span>
          <Button
            variant="ghost"
            onClick={() => {
              clear();
              router.replace('/login');
            }}
          >
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

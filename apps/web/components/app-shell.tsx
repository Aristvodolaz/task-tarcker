'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useSession } from '@/lib/session-store';
import { Avatar, Badge, Button } from './ui';

// Client-side gate for protected pages. The API enforces the real check on every call.
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = useSession((s) => s.accessToken);
  const user = useSession((s) => s.user);
  const tenant = useSession((s) => s.tenant);
  const clear = useSession((s) => s.clear);
  // During hydration the store reports its server snapshot (no token), which would redirect a valid
  // session on every reload. Redirect only after mount, when the stored token is visible.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !token) router.replace('/login');
  }, [mounted, token, router]);

  if (!token) return null;

  const navLink = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`rounded-[var(--radius-md)] px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
          : 'text-[var(--color-text-2)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)]'
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link href="/projects" className="flex items-center gap-2 font-semibold text-[var(--color-text)]">
              <span
                aria-hidden
                className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent)] text-xs font-bold text-[var(--color-accent-contrast)]"
              >
                K
              </span>
              Komus Track
            </Link>
            <nav aria-label="Основная навигация" className="flex items-center gap-1">
              {navLink('/projects', 'Проекты', pathname.startsWith('/projects'))}
              {navLink('/issues', 'Мои задачи', pathname === '/issues')}
              {navLink('/members', 'Участники', pathname.startsWith('/members'))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {tenant ? <Badge className="hidden sm:inline-flex">{tenant.slug}</Badge> : null}
            {user ? (
              <span className="flex items-center gap-2 text-sm text-[var(--color-text-2)]">
                <Avatar name={user.name} />
                <span className="hidden md:inline">{user.name}</span>
              </span>
            ) : null}
            <Button
              variant="ghost"
              className="h-9 px-3"
              onClick={() => {
                clear();
                router.replace('/login');
              }}
            >
              Выйти
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

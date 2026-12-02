import type { ReactNode } from 'react';

// Centred frame for pages outside the app shell (sign in, invitation).
export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-accent)] text-base font-bold text-[var(--color-accent-contrast)]"
          >
            K
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text)]">{title}</h1>
        </div>
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--color-shadow)]">
          {children}
        </div>
      </div>
    </main>
  );
}

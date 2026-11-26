# ADR-0006: Frontend stack (Next.js App Router, Tailwind 4, TanStack Query, Zustand, RHF + Zod)

- Status: Accepted; design-system and table/DnD libraries are deferred (see TASKS.md)
- Date: 2026-11-26

## Context
The product needs a fast, accessible SPA-like app with server-side API calls, optimistic updates later, and forms with validation shared in spirit with the API.

## Decision
- Next.js 15 App Router. Pages that read user data are client components behind an `AppShell` gate; the API is the authority.
- Tailwind 4 with CSS variables for tokens; light, dark (`prefers-color-scheme` and `data-theme`).
- TanStack Query for server state. Zustand (persisted) for session. React Hook Form + Zod for forms, with `@hookform/resolvers`.
- Not yet adopted: Radix/shadcn primitives, TanStack Table and Virtual, dnd-kit, Tiptap. These are planned per TASKS.md. The current controls are small hand-written components in `components/ui.tsx`.

## Consequences
- Small bundle and fast first slice.
- Accessibility of custom controls must be checked explicitly before Phase 3 (Radix primitives would give that for free).

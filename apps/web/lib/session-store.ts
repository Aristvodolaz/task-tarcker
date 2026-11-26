'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

export interface SessionState {
  accessToken: string | null;
  user: SessionUser | null;
  tenant: { id: string; slug: string } | null;
  setSession: (s: { accessToken: string; user: SessionUser; tenant: { id: string; slug: string } }) => void;
  clear: () => void;
}

// Per-browser convenience only. The server re-checks membership on every request, so a
// stale or copied token gains nothing once the membership is removed.
export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      tenant: null,
      setSession: (s) => set({ accessToken: s.accessToken, user: s.user, tenant: s.tenant }),
      clear: () => set({ accessToken: null, user: null, tenant: null }),
    }),
    { name: 'komus-session', storage: createJSONStorage(() => localStorage) },
  ),
);

'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useSession } from './session-store';

export interface Member {
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
}

export function useMembers() {
  return useQuery({ queryKey: ['members'], queryFn: () => api<Member[]>('/members') });
}

// Current user's role in this workspace; undefined until the member list has loaded.
export function useMyRole() {
  const me = useSession((s) => s.user);
  const members = useMembers();
  return members.data?.find((m) => m.userId === me?.id)?.role;
}

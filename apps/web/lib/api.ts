import { useSession } from './session-store';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message;
    if (typeof m === 'string') return m;
    if (Array.isArray(m)) {
      return m
        .map((i: { path?: string; message?: string }) => (i.path ? `${i.path}: ${i.message}` : i.message))
        .join('; ');
    }
  }
  return `Request failed (${status})`;
}

// Single entry point for API calls. Adds the bearer token and turns non-2xx into ApiError.
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useSession.getState().accessToken;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) useSession.getState().clear();
    throw new ApiError(res.status, messageFrom(body, res.status));
  }
  return body as T;
}

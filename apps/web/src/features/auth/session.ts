import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'didban_session';
export const AUTH_API_URL = (process.env.API_URL ?? 'http://localhost:3001/api').replace(/\/$/, '');

export interface AuthUser { id: string; username: string; }

export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const response = await fetch(`${AUTH_API_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Authentication service unavailable');
  return response.json() as Promise<AuthUser>;
}

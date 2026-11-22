'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_API_URL, SESSION_COOKIE } from './session';

export interface AuthState { error: string; }

export async function loginAction(_previous: AuthState, form: FormData): Promise<AuthState> {
  const username = String(form.get('username') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!username || username.length > 100 || !password || password.length > 256) {
    return { error: 'نام کاربری و رمز عبور معتبر وارد کنید.' };
  }

  try {
    const response = await fetch(`${AUTH_API_URL}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) return { error: 'نام کاربری یا رمز عبور نادرست است.' };
    if (response.status === 429) return { error: 'تعداد تلاش‌ها بیش از حد مجاز است. یک دقیقه دیگر تلاش کنید.' };
    if (!response.ok) return { error: 'ورود انجام نشد. دوباره تلاش کنید.' };
    const session = await response.json() as { accessToken: string; expiresAt: string };
    (await cookies()).set(SESSION_COOKIE, session.accessToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/', expires: new Date(session.expiresAt),
    });
  } catch {
    return { error: 'ارتباط با سرور برقرار نشد. کمی بعد دوباره تلاش کنید.' };
  }
  redirect('/dashboard');
}

export async function logoutAction(_previous: AuthState, _form: FormData): Promise<AuthState> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      const response = await fetch(`${AUTH_API_URL}/auth/logout`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store', signal: AbortSignal.timeout(8000),
      });
      if (!response.ok && response.status !== 401) return { error: 'خروج انجام نشد. دوباره تلاش کنید.' };
    } catch { return { error: 'ارتباط با سرور برقرار نشد. برای خروج دوباره تلاش کنید.' }; }
  }
  store.delete(SESSION_COOKIE);
  redirect('/login');
}

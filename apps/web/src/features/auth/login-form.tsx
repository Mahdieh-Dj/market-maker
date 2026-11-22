'use client';

import { useActionState, useState } from 'react';
import { loginAction } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { error: '' });
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="login-form" aria-busy={pending}>
      <div className="input-group">
        <label htmlFor="username">نام کاربری</label>
        <input id="username" name="username" className="field" autoComplete="username" autoCapitalize="none"
          spellCheck={false} placeholder="نام کاربری خود را وارد کنید" required maxLength={100}
          aria-describedby={state.error ? 'login-error' : undefined} />
      </div>
      <div className="input-group">
        <label htmlFor="password">رمز عبور</label>
        <div className="password-wrap">
          <input id="password" name="password" className="field" type={showPassword ? 'text' : 'password'}
            autoComplete="current-password" placeholder="رمز عبور خود را وارد کنید" required maxLength={256}
            aria-describedby={state.error ? 'login-error' : undefined} />
          <button className="eye" type="button" onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'} aria-pressed={showPassword}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
              {showPassword && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
      </div>
      <div id="login-error" className="form-error" role="alert" aria-live="polite">{state.error}</div>
      <button className="primary login-submit" type="submit" disabled={pending}>
        {pending ? 'در حال ورود…' : 'ورود به پنل'}<span aria-hidden="true">←</span>
      </button>
      <p className="login-help">برای ورود از اطلاعات حساب کاربری خود استفاده کنید.</p>
    </form>
  );
}

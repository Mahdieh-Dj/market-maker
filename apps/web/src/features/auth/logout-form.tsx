'use client';

import { useActionState } from 'react';
import { logoutAction } from './actions';

export function LogoutForm() {
  const [state, action, pending] = useActionState(logoutAction, { error: '' });
  return (
    <form action={action}>
      <button className="primary" disabled={pending}>{pending ? 'در حال خروج…' : 'خروج از حساب'}</button>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
    </form>
  );
}

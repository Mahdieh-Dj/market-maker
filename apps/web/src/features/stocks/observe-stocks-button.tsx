'use client';

import { useActionState } from 'react';
import { observeStocksAction } from './actions';

export function ObserveStocksButton() {
  const [state, action, pending] = useActionState(observeStocksAction, { error: '', success: '' });
  return <div className="stock-observation">
    <form action={action} aria-busy={pending}>
      <button className="secondary" type="submit" disabled={pending}>
        <span aria-hidden="true">↻</span>{pending ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی قیمت و حباب'}
      </button>
    </form>
    <span className="stock-observation-result" role={state.error ? 'alert' : 'status'} aria-atomic="true">
      {pending ? 'در حال دریافت اطلاعات سهام فعال…' : state.error || state.success}
    </span>
  </div>;
}

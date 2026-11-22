'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button className="secondary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
    <span aria-hidden="true">↻</span>{pending ? 'در حال بارگذاری…' : 'بازخوانی فهرست'}
  </button>;
}

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getObservations } from '@/features/stocks/api';
import { ObservationTable, observationHref } from '@/features/stocks/observation-table';
import { RefreshButton } from '@/features/stocks/refresh-button';

export const metadata: Metadata = { title: 'تاریخچه پایش' };

export default async function ObservationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const query = await searchParams;
  const requested = typeof query.page === 'string' ? Number(query.page) : 1;
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 1000000 ? requested : 1;
  const data = await getObservations(page);
  if (page > Math.max(1, data.totalPages)) redirect(observationHref(Math.max(1, data.totalPages)));

  return <main className="content">
    <div className="page-title"><div><h1>تاریخچه پایش</h1><p>نتیجه پایش‌های ثبت‌شده و پیام‌های هشدار؛ به وقت تهران.</p></div><RefreshButton /></div>
    <ObservationTable data={data} />
  </main>;
}

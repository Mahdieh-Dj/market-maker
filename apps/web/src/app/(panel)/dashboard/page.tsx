import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getStocks } from '@/features/stocks/api';
import { StockTable, dashboardHref, formatNumber, inRange } from '@/features/stocks/stock-table';
import { RefreshButton } from '@/features/stocks/refresh-button';

export const metadata: Metadata = { title: 'دیده‌بان سهام' };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ page?: string; search?: string }> }) {
  const query = await searchParams;
  const requested = typeof query.page === 'string' ? Number(query.page) : 1;
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 1000000 ? requested : 1;
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
  const data = await getStocks(page, search);
  if (page > Math.max(1, data.totalPages)) redirect(dashboardHref(Math.max(1, data.totalPages), search));
  const loadedAt = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }).format(new Date());

  return <main className="content">
    <div className="page-title"><div><h1>دیده‌بان سهام</h1><p>قیمت‌ها، حباب‌ها و فرصت‌های بازار؛ همه در یک قاب.</p></div><RefreshButton /></div>
    {/* <section className="stats" aria-label="خلاصه سهام">
      <article className="stat"><div className="stat-label"><span className="stat-icon">▤</span>{search ? 'سهام یافت‌شده' : 'سهام تحت پایش'}</div><div className="stat-value">{formatNumber(data.total)} <small>سهم</small></div><div className="stat-foot">{search ? 'مطابق جست‌وجوی شما' : 'در فهرست دیده‌بان شما'}</div></article>
      <article className="stat highlight"><div className="stat-label"><span className="stat-icon">↗</span>در محدوده‌ حباب</div><div className="stat-value">{formatNumber(data.items.filter(inRange).length)} <small>سهم</small></div><div className="stat-foot"><span className="green">در این صفحه از فهرست</span></div></article>
      <article className="stat"><div className="stat-label"><span className="stat-icon">◷</span>آخرین بارگذاری فهرست</div><div className="stat-value">{loadedAt}</div><div className="stat-foot">به وقت تهران</div></article>
    </section> */}
    <StockTable data={data} search={search} />
    <div className="footnote"><span>قیمت‌ها به ریال و حباب‌ها به درصد نمایش داده می‌شوند. علامت «—» به معنی نبود داده است.</span><span className="footer-brand">دیدبان / پایش آربیتراژ</span></div>
  </main>;
}

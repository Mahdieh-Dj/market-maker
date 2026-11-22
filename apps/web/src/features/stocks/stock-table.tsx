import Link from 'next/link';
import type { Stock, StockList } from './api';
import { CreateStockForm, EditStockForm, StockFormProvider } from './create-stock-form';
import { ObserveStocksButton } from './observe-stocks-button';

const numbers = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
export const formatNumber = (value: number | string) => numbers.format(Number(value));
export const inRange = (stock: Stock) => stock.lastBubble !== null && Number(stock.lastBubble) >= Number(stock.minBubbleRange) && Number(stock.lastBubble) <= Number(stock.maxBubbleRange);
export const dashboardHref = (page: number, search: string) => `/dashboard?${new URLSearchParams({ page: String(page), ...(search ? { search } : {}) })}`;

export function StockTable({ data, search }: { data: StockList; search: string }) {
  const start = data.items.length ? (data.page - 1) * data.pageSize + 1 : 0;
  const end = data.items.length ? start + data.items.length - 1 : 0;
  return <StockFormProvider><section className="table-card" aria-label="فهرست سهام">
    <div className="stock-create-toolbar"><CreateStockForm /><ObserveStocksButton /></div>
    <div className="table-toolbar"><div className="table-title">فهرست سهام <span className="count">{formatNumber(data.total)} سهم</span></div>
      <form className="stock-search" action="/dashboard" method="get" role="search">
        <label className="sr-only" htmlFor="stock-search">جست‌وجوی نام یا کد سهم</label>
        <input id="stock-search" type="search" name="search" defaultValue={search} maxLength={100} placeholder="جست‌وجوی نام یا کد سهم…" />
        <button type="submit">جست‌وجو</button>{search && <Link href={dashboardHref(1, '')}>پاک کردن</Link>}
      </form>
    </div>
    <div className="table-scroll"><table><caption className="sr-only">قیمت و محدوده‌ حباب سهام؛ قیمت‌ها به ریال و حباب‌ها به درصد هستند.</caption>
      <thead><tr><th scope="col">نام سهم</th><th scope="col">کد سهم</th><th scope="col">حداقل حباب (%)</th><th scope="col">حداکثر حباب (%)</th><th scope="col">آخرین قیمت</th><th scope="col">آخرین حباب (%)</th><th scope="col">وضعیت</th><th scope="col">عملیات</th></tr></thead>
      <tbody>{data.items.map(stock => <tr key={stock.id}>
        <td><div className="stock-name"><span className="stock-icon" aria-hidden="true">{stock.name.charAt(0)}</span><span>{stock.name}</span></div></td>
        <td><bdi className="code">{stock.code}</bdi></td>
        <td className="numeric range"><bdi>{formatNumber(stock.minBubbleRange)}</bdi></td>
        <td className="numeric range"><bdi>{formatNumber(stock.maxBubbleRange)}</bdi></td>
        <td className="numeric">{stock.lastPrice === null ? <span className="muted">—</span> : <>{formatNumber(stock.lastPrice)}<span className="price-unit">ریال</span></>}</td>
        <td>{stock.lastBubble === null ? <span className="muted" aria-label="داده موجود نیست">—</span> : <span className={`bubble ${inRange(stock) ? 'in' : 'out'}`} aria-label={`${inRange(stock) ? 'در محدوده' : 'خارج از محدوده'}: ${formatNumber(stock.lastBubble)} درصد`}><bdi>{formatNumber(stock.lastBubble)}٪</bdi></span>}</td>
        <td><span className={`stock-status ${stock.isActive ? 'active' : 'inactive'}`}>{stock.isActive ? 'فعال' : 'غیرفعال'}</span></td>
        <td><EditStockForm stock={stock} /></td>
      </tr>)}</tbody>
    </table></div>
    {!data.items.length && <div className="empty"><strong>{search ? 'سهمی با این نام یا کد پیدا نشد.' : 'هنوز سهمی ثبت نشده است.'}</strong><p>{search ? 'عبارت دیگری را جست‌وجو کنید یا فیلتر را پاک کنید.' : 'پس از افزودن سهام به پایگاه داده، فهرست در این بخش نمایش داده می‌شود.'}</p></div>}
    <div className="table-footer"><span>نمایش {formatNumber(start)} تا {formatNumber(end)} از {formatNumber(data.total)} سهم</span>
      <div className="legend"><span><i />در محدوده</span><span><i className="outside" />خارج از محدوده</span></div>
    </div>
    <nav className="pagination" aria-label="صفحه‌بندی سهام">
      <span>۱۰ سهم در هر صفحه</span><div className="pagination-controls">
        {data.page > 1 ? <Link href={dashboardHref(data.page - 1, search)} rel="prev">→ قبلی</Link> : <span aria-disabled="true">→ قبلی</span>}
        <span aria-current="page">صفحه‌ {formatNumber(data.page)} از {formatNumber(Math.max(1, data.totalPages))}</span>
        {data.page < data.totalPages ? <Link href={dashboardHref(data.page + 1, search)} rel="next">بعدی ←</Link> : <span aria-disabled="true">بعدی ←</span>}
      </div>
    </nav>
  </section></StockFormProvider>;
}

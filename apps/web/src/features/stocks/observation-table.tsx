import Link from 'next/link';
import type { ObservationList as ObservationListData } from './api';
import { formatNumber } from './stock-table';

const dates = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'long', day: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Tehran',
});

export const observationHref = (page: number) => `/dashboard/observations?${new URLSearchParams({ page: String(page) })}`;

export function ObservationTable({ data }: { data: ObservationListData }) {
  const start = data.items.length ? (data.page - 1) * data.pageSize + 1 : 0;
  const end = data.items.length ? start + data.items.length - 1 : 0;

  return <section id="observations" className="table-card observation-history" aria-labelledby="observations-title">
    <div className="table-toolbar">
      <h2 id="observations-title" className="table-title">تاریخچه پایش <span className="count">{formatNumber(data.total)} گزارش</span></h2>
      <p className="observation-note">زمان‌ها به وقت تهران هستند. پیام‌های ثبت‌شده به معنی تأیید ارسال نیستند.</p>
    </div>
    <div className="table-scroll"><table className="observation-table">
      <caption className="sr-only">نتیجه پایش‌ها؛ جدیدترین گزارش در ابتدای جدول است.</caption>
      <thead><tr><th scope="col">تاریخ و زمان (تهران)</th><th scope="col">به‌روزشده</th><th scope="col">ناموفق</th><th scope="col">ردشده</th><th scope="col">پیام‌ها</th></tr></thead>
      <tbody>{data.items.map(item => <tr key={item.id}>
        <td><time dateTime={item.createdAt}>{dates.format(new Date(item.createdAt))}</time></td>
        <td className="numeric">{formatNumber(item.updated)}</td>
        <td className="numeric"><span className={item.failed > 0 ? 'bubble out' : ''}>{formatNumber(item.failed)}</span></td>
        <td className="numeric">{formatNumber(item.skipped)}</td>
        <td className="observation-message-cell">{item.messages.length ? <details className="observation-messages">
          <summary>مشاهده پیام‌ها ({formatNumber(item.messages.length)})</summary>
          {item.messages.map((message, index) => <p key={index}>{message}</p>)}
        </details> : <span>پیام هشداری ثبت نشده است.</span>}</td>
      </tr>)}</tbody>
    </table></div>
    {!data.items.length && <div className="empty"><strong>هنوز گزارشی ثبت نشده است.</strong><p>پس از اجرای پایش، نتیجه در این بخش نمایش داده می‌شود.</p></div>}
    <div className="table-footer">نمایش {formatNumber(start)} تا {formatNumber(end)} از {formatNumber(data.total)} گزارش</div>
    <nav className="pagination" aria-label="صفحه‌بندی تاریخچه پایش">
      <span>۱۰ گزارش در هر صفحه</span><div className="pagination-controls">
        {data.page > 1 ? <Link href={observationHref(data.page - 1)} rel="prev">→ قبلی</Link> : <span aria-disabled="true">→ قبلی</span>}
        <span aria-current="page">صفحه‌ {formatNumber(data.page)} از {formatNumber(Math.max(1, data.totalPages))}</span>
        {data.page < data.totalPages ? <Link href={observationHref(data.page + 1)} rel="next">بعدی ←</Link> : <span aria-disabled="true">بعدی ←</span>}
      </div>
    </nav>
  </section>;
}

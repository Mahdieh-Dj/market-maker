'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="scaffold"><h1>ارتباط با سرور برقرار نشد</h1>
    <p>لطفاً کمی بعد دوباره تلاش کنید.</p>
    <button className="primary" onClick={reset}>تلاش دوباره</button>
  </main>;
}

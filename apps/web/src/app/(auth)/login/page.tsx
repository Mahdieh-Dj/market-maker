import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/features/auth/login-form';
import { getCurrentUser } from '@/features/auth/session';

export const metadata: Metadata = { title: 'ورود' };

export default async function LoginPage() {
  // Allow login/retry when an old cookie exists and the API is temporarily down.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect('/dashboard');
  return (
    <main className="login">
      <section className="login-intro" aria-label="معرفی دیدبان">
        <div className="brand"><span className="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M4 17V9m5 8V5m5 12v-6m5 6V3" /></svg></span>دیدبان</div>
        <div className="intro-main">
          <div className="eyebrow">DIDBAN / MARKET MONITOR</div>
          <h1>نگاهی دقیق‌تر،<br /><span>تصمیمی آگاهانه‌تر.</span></h1>
          <p>قیمت‌ها و حباب سهام را در یک نگاه ببینید و فاصله‌ آن‌ها را با محدوده‌ موردنظر خود دنبال کنید.</p>
          <div className="market-art">
            <div className="art-heading"><span>نمایی از پایش بازار</span><strong>نبض فرصت‌ها ↗</strong></div>
            <svg viewBox="0 0 360 100" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#c9eaa6" stopOpacity=".18" /><stop offset="1" stopColor="#c9eaa6" stopOpacity="0" /></linearGradient></defs>
              <path d="M0 87H360M0 45H360M0 5H360" stroke="#ffffff0c" />
              <path d="M0 86 25 78 43 82 65 58 86 65 111 47 131 55 150 41 170 48 195 23 215 35 236 21 252 29 275 8 300 17 320 9 340 15 360 2V100H0Z" fill="url(#fade)" />
              <path d="m0 86 25-8 18 4 22-24 21 7 25-18 20 8 19-14 20 7 25-25 20 12 21-14 16 8 23-21 25 9 20-8 20 6 20-13" fill="none" stroke="#c9eaa6" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
        <div className="intro-footer">پنل پایش آربیتراژ سهام<br />ساده، متمرکز و همیشه در یک نگاه.</div>
      </section>
      <section className="login-main" aria-labelledby="login-title">
        <span className="login-top">پنل اختصاصی پایش بازار</span>
        <div className="login-box"><span className="small-tag"><i />به دیدبان خوش آمدید</span>
          <h2 id="login-title">ورود به حساب کاربری</h2>
          <p>برای مشاهده‌ فهرست سهام، وارد پنل خود شوید.</p>
          <LoginForm />
        </div>
        <span className="login-bottom">دیدبان · پنل پایش آربیتراژ سهام</span>
      </section>
    </main>
  );
}

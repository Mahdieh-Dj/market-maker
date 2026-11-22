import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/features/auth/session";
import { DashboardNavigation, DashboardBreadcrumb } from "@/components/dashboard-navigation";
import { LogoutForm } from "@/features/auth/logout-form";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const today = new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Tehran",
  }).format(new Date());
  return (
    <div className="app">
      <aside className="sidebar">
        <div>
          <div className="brand">
            <span className="brand-mark">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 17V9m5 8V5m5 12v-6m5 6V3" />
              </svg>
            </span>
            دیدبان
          </div>
          <div className="eyebrow"></div>
        </div>
        <div className="nav-label">فضای کاری</div>
        <DashboardNavigation />
        <div className="sidebar-note">
          <strong>هر فرصت، از یک نگاه شروع می‌شود.</strong>محدوده‌ حباب هر سهم
          را در کنار آخرین قیمت آن بررسی کنید.
        </div>
        <div className="sidebar-bottom">
          <div className="profile">
            <span className="avatar" aria-hidden="true">
              {user.username.charAt(0).toUpperCase()}
            </span>
            <div className="profile-name">
              {user.username}
              <br />
              <small>حساب کاربری</small>
            </div>
          </div>
          <LogoutForm />
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <DashboardBreadcrumb />
          <div className="topbar-left">
            <time>{today}</time>
            <span className="demo-pill">پایش سهام</span>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

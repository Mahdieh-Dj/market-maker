'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const sections = [
  { href: '/dashboard', label: 'دیده‌بان سهام', icon: '▤' },
  { href: '/dashboard/observations', label: 'تاریخچه پایش', icon: '◷' },
];

export function DashboardNavigation() {
  const pathname = usePathname();
  return <nav className="dashboard-nav" aria-label="منوی داشبورد">
    {sections.map(section => <Link key={section.href} className="nav-item" href={section.href}
      aria-current={pathname === section.href ? 'page' : undefined}>
      <span aria-hidden="true">{section.icon}</span>{section.label}
    </Link>)}
  </nav>;
}

export function DashboardBreadcrumb() {
  const pathname = usePathname();
  const current = sections.find(section => section.href === pathname) ?? sections[0]!;
  return <div className="breadcrumb">فضای کاری <span>／</span><strong>{current.label}</strong></div>;
}

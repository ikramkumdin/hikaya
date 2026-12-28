'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { keepStorage } from '@/lib/backup';

const TABS = [
  { href: '/', label: 'Library', icon: <path d="M4 5h6v14H4zM14 5h6v14h-6z" /> },
  { href: '/map', label: 'Map', icon: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.3 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.3-3.8-8.5s1.2-6.1 3.8-8.5z" /></> },
  { href: '/new', label: 'New', icon: <path d="M12 5v14M5 12h14" />, main: true },
  { href: '/combine', label: 'Combine', icon: <path d="M4 6h10v12H4zM10 3h10v12h-4" /> },
  { href: '/templates', label: 'Designs', icon: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /> },
];

/** Bottom tab bar on phones. The editor has its own bar, so it is hidden there. */
export function TabBar() {
  const path = usePathname();
  if (path.startsWith('/journal')) return null;
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={`${t.main ? 'main' : ''} ${path === t.href ? 'on' : ''}`} aria-current={path === t.href ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{t.icon}</svg>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Asks the browser to keep this app's journals and photos (they live only on this device). */
export function StorageGuard() {
  useEffect(() => {
    keepStorage();
  }, []);
  return null;
}

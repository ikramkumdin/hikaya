'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ic } from '@/components/Icons';

const LINKS = [
  { href: '/map', label: 'Map', icon: 'globe' },
  { href: '/', label: 'Trips', icon: 'plane' },
  { href: '/journals', label: 'Journals', icon: 'book' },
  { href: '/templates', label: 'Designs', icon: 'sparkle' },
];

/** The top menu, with the page you're on marked. */
export function NavLinks() {
  const path = usePathname();
  const on = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  return (
    <nav className="nav-pills">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={on(l.href) ? 'on' : ''} aria-current={on(l.href) ? 'page' : undefined}>
          <Ic n={l.icon} size={18} /> {l.label}
        </Link>
      ))}
    </nav>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { ProfileMenu } from '@/components/ProfileMenu';
import './globals.css';

export const metadata: Metadata = {
  title: 'Travel Journal: every journey has a story',
  description: 'Write about your trips, add photos, choose a book design and export a print-ready PDF.',
};

const FONTS =
  'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..500&family=Inter:wght@300;400;500;600&family=Noto+Serif+Ethiopic:wght@300;400;500&family=Noto+Sans+Ethiopic:wght@300;400;500;600&display=swap';

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONTS} />
      </head>
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark">✦</span> Travel Journal
          </Link>
          <nav>
            <Link href="/">Library</Link>
            <Link href="/templates">Templates</Link>
          </nav>
          <span className="spacer" />
          <Link href="/new" className="btn small primary">＋ New journey</Link>
          <ProfileMenu />
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}

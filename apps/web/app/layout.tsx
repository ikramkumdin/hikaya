import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { ProfileMenu } from '@/components/ProfileMenu';
import { StorageGuard, TabBar } from '@/components/AppChrome';
import { CloudSync } from '@/components/CloudSync';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hikaya: every journey has a story',
  description: 'Write about your trips, add photos, choose a book design and keep it as a print-ready PDF.',
  applicationName: 'Hikaya',
  appleWebApp: { title: 'Hikaya', statusBarStyle: 'default' },
  icons: { icon: '/icons/favicon-32.png?v=2', apple: '/icons/apple-touch-icon.png?v=2' },
  openGraph: { title: 'Hikaya', description: 'Every journey has a story.', images: ['/brand/hikaya-logo.webp'] },
};

export const viewport: Viewport = {
  themeColor: '#F8F3E9',
  viewportFit: 'cover',
};

const FONTS =
  'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..500&family=Inter:wght@300;400;500;600&family=Cinzel:wght@500;600&family=Noto+Serif+Ethiopic:wght@300;400;500&family=Noto+Sans+Ethiopic:wght@300;400;500;600&display=swap';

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
          <Link href="/" className="brand" aria-label="Hikaya, home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/hikaya-mark.png" alt="" className="brand-icon" />
            <span className="brand-word">HIKAYA</span>
          </Link>
          <nav>
            <Link href="/">Library</Link>
            <Link href="/map">Map</Link>
            <Link href="/combine">Combine</Link>
            <Link href="/templates">Designs</Link>
          </nav>
          <span className="spacer" />
          <Link href="/new" className="btn small primary new-btn">＋ New journey</Link>
          <ProfileMenu />
        </header>
        <main>{children}</main>
        <TabBar />
        <StorageGuard />
        <CloudSync />
      </body>
    </html>
  );
}

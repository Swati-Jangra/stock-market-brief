import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';

export const metadata = { title: 'Market Brief | Market overview', description: 'A clear daily overview of your imported stock market data.' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="app-header">
          <Link href="/" className="app-brand"><span className="brand-mark" aria-hidden="true">M</span><span><strong>Market Brief</strong><small>PERSONAL MARKET INTELLIGENCE</small></span></Link>
          <nav className="app-nav" aria-label="Main navigation"><Link href="/" className="nav-link nav-link-current">Overview</Link><Link href="/import" className="nav-link">Import data <span aria-hidden="true">↑</span></Link><Link href="/watchlist" className="nav-link">Watchlist <span aria-hidden="true">↗</span></Link></nav>
        </header>
        <main className="app-main">{children}</main>
      </body>
    </html>
  );
}

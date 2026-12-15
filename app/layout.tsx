import type { Metadata, Viewport } from 'next';
import { Nunito } from 'next/font/google';
import Nav from '@/components/Nav';
import { APPEARANCE_SCRIPT } from '@/lib/appearance';
import './globals.css';

// UI_V3 "Soft": one font everywhere, headings in its heavier weights.
const nunito = Nunito({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'BookVault',
  description: 'BookVault: every book you own, where it lives, and what you thought of it.',
  appleWebApp: { capable: true, title: 'BookVault', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F2F1EE',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The appearance script sets data-theme / data-size before React loads, hence suppressHydrationWarning.
    <html lang="en" className={nunito.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      </head>
      <body>
        <div className="shell">
          <Nav />
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}

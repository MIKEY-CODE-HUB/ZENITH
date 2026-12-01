import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { AmbientProvider } from '@/contexts/AmbientContext';
import { ScenerySurface } from '@/components/ScenerySurface';
import { Navbar } from '@/components/Navbar';
import { SiteFooter } from '@/components/SiteFooter';
import { AmbientDialogs } from '@/components/AmbientDialogs';

export const metadata: Metadata = {
  metadataBase: new URL('https://zenith-dusky-theta.vercel.app'),
  applicationName: 'A Quiet Place to Study',
  title: 'A Quiet Place to Study',
  description: 'Settle into a cozy study space. Set a timer, join a focus room, and make time for what matters.',
  openGraph: {
    type: 'website', siteName: 'A Quiet Place to Study', locale: 'en_US',
    title: 'A Quiet Place to Study',
    description: 'A personal timer, cozy atmospheres and shared study rooms. Make a little room for your best work.',
    images: [{ url: '/scenery/rain.webp', width: 506, height: 335, alt: 'A warm study desk beside a rainy window' }],
  },
  twitter: { card: 'summary_large_image' },
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
    apple: '/favicon.svg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-emerald-500 selection:text-black">
        <a href="#main-content" className="zenith-skip-link">Skip to content</a>
        <AuthProvider>
          <AmbientProvider>
            <ScenerySurface>
              <Navbar />
              <div id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">{children}</div>
              <SiteFooter />
              <AmbientDialogs />
            </ScenerySurface>
          </AmbientProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

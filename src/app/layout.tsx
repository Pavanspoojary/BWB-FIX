import type { Metadata } from 'next';
import { Gabarito } from 'next/font/google';
import './globals.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';

const gabarito = Gabarito({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-gabarito',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'BWB Repair — Recover corrupted MP4, MOV & M4V videos in your browser',
  description:
    'Battery died or recording interrupted? BWB Repair rebuilds corrupted MP4, MOV, and M4V files 100% locally in your browser with free preview before you pay.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={gabarito.variable}>
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}

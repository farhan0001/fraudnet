import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Sidebar from '@/components/layout/Sidebar';
import Providers from '@/components/layout/Providers';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'FraudNet - Financial Fraud Intelligence Platform',
  description: 'Graph-powered fraud detection and investigation platform',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={inter.className}>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 p-8" style={{ marginLeft: 'var(--sidebar-width, 256px)' }}>
            <Providers>{children}</Providers>
          </main>
        </div>
      </body>
    </html>
  );
}

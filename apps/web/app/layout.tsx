import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './styles.css';
import { Geist } from 'next/font/google';
import { cn } from '@/lib/utils';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'Morphism · Local adapter compiler',
  description: 'Compile partner files into deterministic, portable adapters—locally.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={cn('font-sans', geist.variable)}>
      <body>{children}</body>
    </html>
  );
}

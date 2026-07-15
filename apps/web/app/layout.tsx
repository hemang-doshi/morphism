import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';

import './styles.css';
import { createPreferenceInitScript } from '@/features/preferences/preferences';

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' });

export const metadata: Metadata = {
  title: {
    default: 'Morphism · Integration compiler',
    template: '%s · Morphism',
  },
  description:
    'Build, verify, version, and ship production-ready TypeScript Integrations with local-first controls.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
      data-morphism-foundation=""
      data-theme-preference="system"
      data-theme="light"
      data-density="comfortable"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script
          id="morphism-preferences"
          dangerouslySetInnerHTML={{ __html: createPreferenceInitScript() }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}

'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { TooltipProvider } from '@/components/ui/tooltip';
import { PreferencesProvider } from '@/features/preferences/preferences-provider';

import { getQueryClient } from './query-client';

export function ProductProviders({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient();

  useEffect(() => {
    document.documentElement.dataset.productFoundation = 'true';
    return () => {
      delete document.documentElement.dataset.productFoundation;
    };
  }, []);

  return (
    <PreferencesProvider>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user" transition={{ duration: 0.18, ease: 'easeOut' }}>
          <LazyMotion features={domAnimation} strict>
            <TooltipProvider delayDuration={350} skipDelayDuration={150}>
              {children}
            </TooltipProvider>
          </LazyMotion>
        </MotionConfig>
      </QueryClientProvider>
    </PreferencesProvider>
  );
}

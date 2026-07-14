'use client';

import { useEffect } from 'react';

import type { SourceContractArtifact } from '../api/contracts';

export function useSourceProfilePolling({
  artifact,
  get,
  onError,
  onReady,
  onUpdate,
  interval = 700,
}: {
  artifact: SourceContractArtifact | null;
  get: (sourceId: string) => Promise<SourceContractArtifact>;
  onError: (message: string) => void;
  onReady?: (artifact: SourceContractArtifact) => void;
  onUpdate: (artifact: SourceContractArtifact) => void;
  interval?: number;
}) {
  useEffect(() => {
    if (!artifact || artifact.status !== 'pending') return;

    let active = true;
    let inFlight = false;
    let timer: number | undefined;

    const canPoll = () => !document.hidden && navigator.onLine;
    const schedule = (delay = interval) => {
      window.clearTimeout(timer);
      if (!active || !canPoll()) return;
      timer = window.setTimeout(() => void poll(), delay);
    };
    const poll = async () => {
      if (!active || inFlight || !canPoll()) return;
      inFlight = true;
      try {
        const next = await get(artifact.id);
        if (!active) return;
        onUpdate(next);
        if (next.status === 'pending') schedule();
        else if (next.status === 'ready') onReady?.(next);
        else onError(next.error?.message ?? 'Local profiling failed.');
      } catch (reason) {
        if (active) {
          onError(
            reason instanceof Error ? reason.message : 'The profile status could not be loaded.',
          );
        }
      } finally {
        inFlight = false;
      }
    };
    const resume = () => {
      if (canPoll()) schedule(0);
      else window.clearTimeout(timer);
    };

    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    window.addEventListener('offline', resume);
    schedule();
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', resume);
    };
  }, [artifact, get, interval, onError, onReady, onUpdate]);
}

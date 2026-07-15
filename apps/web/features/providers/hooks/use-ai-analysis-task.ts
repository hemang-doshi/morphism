export type PollableTask = { status: string };

const activeStatuses = new Set(['queued', 'preparing_context', 'analyzing', 'retrying']);

export function startVisibleTaskPolling<Task extends PollableTask>({
  load,
  onUpdate,
  onError = () => undefined,
  intervalMs = 700,
}: {
  load: () => Promise<Task>;
  onUpdate: (task: Task) => void;
  onError?: (error: unknown) => void;
  intervalMs?: number;
}) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const available = () =>
    (typeof document === 'undefined' || !document.hidden) &&
    (typeof navigator === 'undefined' || navigator.onLine);
  const clearTimer = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = undefined;
  };
  const schedule = (delay = intervalMs) => {
    clearTimer();
    if (stopped || !available()) return;
    timer = setTimeout(() => {
      timer = undefined;
      void poll();
    }, delay);
  };
  const poll = async () => {
    if (stopped || !available()) return;
    try {
      const task = await load();
      if (stopped) return;
      onUpdate(task);
      if (activeStatuses.has(task.status)) schedule();
    } catch (error) {
      if (stopped) return;
      onError(error);
      schedule();
    }
  };
  const handleAvailabilityChange = () => {
    if (available()) schedule(0);
    else clearTimer();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleAvailabilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleAvailabilityChange);
    window.addEventListener('offline', handleAvailabilityChange);
  }
  schedule();

  return () => {
    stopped = true;
    clearTimer();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleAvailabilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleAvailabilityChange);
      window.removeEventListener('offline', handleAvailabilityChange);
    }
  };
}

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

  const schedule = (delay = intervalMs) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void poll(), delay);
  };
  const poll = async () => {
    if (stopped) return;
    if ((typeof document !== 'undefined' && document.hidden) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      schedule();
      return;
    }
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
  const resume = () => {
    if (!document.hidden && navigator.onLine) schedule(0);
  };

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', resume);
  if (typeof window !== 'undefined') window.addEventListener('online', resume);
  schedule();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', resume);
    if (typeof window !== 'undefined') window.removeEventListener('online', resume);
  };
}

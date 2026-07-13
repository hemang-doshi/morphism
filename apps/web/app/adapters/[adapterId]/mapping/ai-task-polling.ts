type PollingOptions<Task> = {
  load: () => Promise<Task>;
  isActive: (task: Task) => boolean;
  onUpdate: (task: Task) => void;
  onError: (error: unknown) => void;
  intervalMs?: number;
};

export function startAIAnalysisPolling<Task>({
  load,
  isActive,
  onUpdate,
  onError,
  intervalMs = 650,
}: PollingOptions<Task>): () => void {
  let stopped = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (!stopped) timeout = setTimeout(() => void poll(), intervalMs);
  };
  const poll = async () => {
    try {
      const task = await load();
      if (stopped) return;
      onUpdate(task);
      if (isActive(task)) schedule();
    } catch (error) {
      if (stopped) return;
      onError(error);
      schedule();
    }
  };

  schedule();
  return () => {
    stopped = true;
    if (timeout) clearTimeout(timeout);
  };
}

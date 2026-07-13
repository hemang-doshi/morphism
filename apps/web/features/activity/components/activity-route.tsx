'use client';

import { useQuery } from '@tanstack/react-query';

import { activityApi, activityQueryKey } from '../api/activity';
import { ActivityView } from './activity-view';

export function ActivityRoute() {
  const activity = useQuery({
    queryKey: activityQueryKey,
    queryFn: ({ signal }) => activityApi.list({ signal }),
    retry: 1,
    staleTime: 10_000,
  });

  if (activity.isPending) return <ActivityView state={{ kind: 'loading' }} />;
  if (activity.error) {
    return (
      <ActivityView
        state={{
          kind: 'error',
          message: activity.error.message || 'The local activity feed is unavailable.',
          onRetry: () => void activity.refetch(),
        }}
      />
    );
  }
  return (
    <ActivityView
      state={{ kind: 'ready', items: activity.data.items, chainValid: activity.data.chainValid }}
    />
  );
}

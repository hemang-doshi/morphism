import { Search } from 'lucide-react';

import type { IntegrationFilter } from '../model/library';
import styles from './integration-library.module.css';

const filters: Array<{ id: IntegrationFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'ready', label: 'Ready' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'updates', label: 'Updates' },
  { id: 'archived', label: 'Archived' },
];

function filterHref(status: IntegrationFilter, query: string) {
  const params = new URLSearchParams();
  if (status !== 'all') params.set('status', status);
  if (query) params.set('query', query);
  const suffix = params.toString();
  return `/integrations${suffix ? `?${suffix}` : ''}`;
}

export function IntegrationFilterBar({
  active,
  query,
}: {
  active: IntegrationFilter;
  query: string;
}) {
  return (
    <div className={styles.filterBar}>
      <nav aria-label="Filter Integrations by status">
        {filters.map((filter) => (
          <a
            key={filter.id}
            href={filterHref(filter.id, query)}
            aria-current={filter.id === active ? 'page' : undefined}
          >
            {filter.label}
          </a>
        ))}
      </nav>
      <form action="/integrations" method="get" role="search">
        {active !== 'all' ? <input type="hidden" name="status" value={active} /> : null}
        <Search aria-hidden="true" size={15} />
        <input
          type="search"
          name="query"
          aria-label="Search Integrations"
          placeholder="Search Integrations"
          defaultValue={query}
        />
      </form>
    </div>
  );
}

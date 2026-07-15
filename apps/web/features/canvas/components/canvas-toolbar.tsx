import { ExternalLink, Focus, RotateCcw, Search } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import type { CanvasFilter, CanvasGrouping } from '../model/build-canvas-model';
import styles from './canvas.module.css';

const filters: ReadonlyArray<{ value: CanvasFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'open_decisions', label: 'Open decisions' },
  { value: 'risks', label: 'Risks' },
  { value: 'rules', label: 'Rules' },
  { value: 'custom_logic', label: 'Custom logic' },
];

export function CanvasToolbar({
  integrationId,
  query,
  filter,
  grouping,
  selectedDecisionId,
  onQueryChange,
  onFilterChange,
  onGroupingChange,
  onFitView,
  onResetLayout,
}: {
  integrationId: string;
  query: string;
  filter: CanvasFilter;
  grouping: CanvasGrouping;
  selectedDecisionId: string | null;
  onQueryChange: (value: string) => void;
  onFilterChange: (value: CanvasFilter) => void;
  onGroupingChange: (value: CanvasGrouping) => void;
  onFitView: () => void;
  onResetLayout: () => void;
}) {
  return (
    <div className={styles.toolbar} aria-label="Canvas controls">
      <label className={styles.searchField}>
        <Search aria-hidden="true" />
        <span className="sr-only">Search fields</span>
        <Input
          aria-label="Search fields"
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          placeholder="Search fields"
          type="search"
          value={query}
        />
      </label>
      <div aria-label="Show paths" className={styles.filterGroup} role="group">
        {filters.map((item) => (
          <Button
            aria-pressed={filter === item.value}
            key={item.value}
            onClick={() => onFilterChange(item.value)}
            size="sm"
            variant={filter === item.value ? 'secondary' : 'ghost'}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div aria-label="Field grouping" className={styles.grouping} role="group">
        <Button
          aria-pressed={grouping === 'comfortable'}
          onClick={() => onGroupingChange('comfortable')}
          size="sm"
          variant={grouping === 'comfortable' ? 'secondary' : 'ghost'}
        >
          Comfortable
        </Button>
        <Button
          aria-pressed={grouping === 'compact'}
          onClick={() => onGroupingChange('compact')}
          size="sm"
          variant={grouping === 'compact' ? 'secondary' : 'ghost'}
        >
          Compact
        </Button>
      </div>
      <div className={styles.viewportActions}>
        <Button onClick={onFitView} size="sm" variant="outline">
          <Focus aria-hidden="true" /> Fit view
        </Button>
        <Button onClick={onResetLayout} size="sm" variant="outline">
          <RotateCcw aria-hidden="true" /> Reset layout
        </Button>
        {selectedDecisionId ? (
          <Button asChild size="sm">
            <Link
              href={`/integrations/${encodeURIComponent(integrationId)}/decisions?decision=${encodeURIComponent(selectedDecisionId)}`}
            >
              Open selected decision <ExternalLink aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button disabled size="sm">Open selected decision</Button>
        )}
      </div>
    </div>
  );
}

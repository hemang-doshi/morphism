import { List, ScanSearch } from 'lucide-react';

import { Button } from '@/components/ui/button';

import styles from './decisions.module.css';

export function ReviewModeToggle({
  oneByOne,
  fullReview,
  onOneByOneChange,
  onFullReviewChange,
}: {
  oneByOne: boolean;
  fullReview: boolean;
  onOneByOneChange: (value: boolean) => void;
  onFullReviewChange: (value: boolean) => void;
}) {
  return (
    <div className={styles.modeToggle}>
      <Button
        aria-pressed={oneByOne}
        onClick={() => onOneByOneChange(!oneByOne)}
        size="sm"
        type="button"
        variant={oneByOne ? 'secondary' : 'ghost'}
      >
        <ScanSearch aria-hidden="true" />
        One by one
      </Button>
      <Button
        aria-pressed={fullReview}
        onClick={() => onFullReviewChange(!fullReview)}
        size="sm"
        type="button"
        variant={fullReview ? 'secondary' : 'ghost'}
      >
        <List aria-hidden="true" />
        Full review
      </Button>
    </div>
  );
}

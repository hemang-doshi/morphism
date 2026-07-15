'use client';

import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  List,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IntegrationDecision } from '@morphism/domain';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/features/shared/api/client';

import {
  decisionFilters,
  filterDecisions,
  isTypingTarget,
  nextOpenDecision,
  type DecisionFilter,
} from '../model/presentation';
import type { DecisionMutationResult, DecisionResolutionAttempt } from '../model/types';
import { DecisionInspector } from './decision-inspector';
import { DecisionQueue } from './decision-queue';
import { EvidenceDialog } from './evidence-dialog';
import { KeyboardShortcutBar } from './keyboard-shortcut-bar';
import { ReviewModeToggle } from './review-mode-toggle';
import styles from './decisions.module.css';

type ConflictState = {
  attempt: DecisionResolutionAttempt;
  optionLabel: string;
  message: string;
};

export function DecisionWorkspace({
  decisions,
  draftChecksum,
  initialDecisionId,
  onResolve,
  onRefresh,
  onOpenCanvas,
}: {
  decisions: IntegrationDecision[];
  draftChecksum: string | null;
  initialDecisionId?: string | null;
  onResolve: (attempt: DecisionResolutionAttempt) => Promise<DecisionMutationResult>;
  onRefresh: () => void;
  onOpenCanvas: (decisionId: string) => void;
}) {
  const [items, setItems] = useState(decisions);
  const [checksum, setChecksum] = useState(draftChecksum);
  const [activeId, setActiveId] = useState(
    decisions.find((decision) => decision.id === initialDecisionId)?.id ??
      decisions.find((decision) => decision.status === 'open')?.id ??
      decisions[0]?.id ??
      '',
  );
  const [filter, setFilter] = useState<DecisionFilter>('all');
  const [query, setQuery] = useState('');
  const [oneByOne, setOneByOne] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [fullReview, setFullReview] = useState(false);
  const [promoteToRule, setPromoteToRule] = useState(false);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusAfterSelection = useRef(false);

  useEffect(() => {
    setItems(decisions);
    setChecksum(draftChecksum);
    setActiveId((current) =>
      decisions.some((decision) => decision.id === current)
        ? current
        : decisions.find((decision) => decision.status === 'open')?.id ?? decisions[0]?.id ?? '',
    );
  }, [decisions, draftChecksum]);

  useEffect(() => {
    if (initialDecisionId && decisions.some((decision) => decision.id === initialDecisionId)) {
      setActiveId(initialDecisionId);
    }
  }, [decisions, initialDecisionId]);

  useEffect(() => {
    if (!focusAfterSelection.current) return;
    focusAfterSelection.current = false;
    headingRef.current?.focus();
  }, [activeId, queueOpen]);

  const reviewItems = useMemo(
    () => (fullReview ? items : items.filter((decision) => decision.status === 'open')),
    [fullReview, items],
  );
  const visibleItems = useMemo(
    () => filterDecisions(reviewItems, filter, query),
    [filter, query, reviewItems],
  );
  const visibleOpenItems = visibleItems.filter((decision) => decision.status === 'open');
  useEffect(() => {
    if (pending) return;
    if (
      visibleItems.length > 0 &&
      !visibleItems.some((decision) => decision.id === activeId)
    ) {
      setActiveId(visibleItems[0]!.id);
      setPromoteToRule(false);
    }
  }, [activeId, pending, visibleItems]);
  const active =
    items.find((decision) => decision.id === activeId) ??
    visibleItems[0] ??
    items.find((decision) => decision.status === 'open') ??
    items[0];
  const openItems = items.filter((decision) => decision.status === 'open');
  const activeReviewPosition = Math.max(
    0,
    visibleItems.findIndex((decision) => decision.id === active?.id),
  );

  const selectRelative = useCallback(
    (direction: 1 | -1) => {
      if (!active) return;
      const next = nextOpenDecision(visibleItems, active.id, direction);
      if (!next) return;
      focusAfterSelection.current = true;
      setActiveId(next.id);
      setPromoteToRule(false);
    },
    [active, visibleItems],
  );

  const resolveDecision = useCallback(
    async (optionId: string, answer?: unknown) => {
      if (!active || !checksum || pending) return;
      const option = active.options.find((candidate) => candidate.id === optionId);
      const optionLabel = option?.label ?? optionId;
      const attempt: DecisionResolutionAttempt = {
        decisionId: active.id,
        optionId,
        promoteToRule,
        expectedDraftChecksum: checksum,
        ...(answer !== undefined ? { answer } : {}),
      };
      const previous = items;
      setPending(true);
      setConflict(null);
      setError(null);
      setItems((current) =>
        current.map((decision) =>
          decision.id === active.id
            ? { ...decision, status: optionId === 'defer' ? 'open' : 'resolved' }
            : decision,
        ),
      );
      try {
        const result = await onResolve(attempt);
        const updatedDecision =
          result.decision ?? (result.applied ? { ...active, status: 'resolved' as const } : active);
        setItems((current) =>
          current.map((decision) =>
            decision.id === active.id ? updatedDecision : decision,
          ),
        );
        setChecksum(result.draftChecksum);
        if (!result.applied) {
          setActiveId(active.id);
          setAnnouncement('Decision left open. The active draft was not changed.');
          return;
        }
        const updatedItems = previous.map((decision) =>
          decision.id === active.id ? updatedDecision : decision,
        );
        const nextReviewItems = fullReview
          ? updatedItems
          : updatedItems.filter((decision) => decision.status === 'open');
        const next = nextOpenDecision(
          filterDecisions(nextReviewItems, filter, query),
          active.id,
          1,
        );
        if (next) {
          focusAfterSelection.current = true;
          setActiveId(next.id);
        }
        setPromoteToRule(false);
        setAnswers((current) => {
          const next = { ...current };
          delete next[active.id];
          return next;
        });
        setAnnouncement('Decision resolved. The active draft and linked views were updated.');
      } catch (caught) {
        setItems(previous);
        setActiveId(active.id);
        if (caught instanceof ApiError && caught.status === 409) {
          setConflict({
            attempt,
            optionLabel,
            message: caught.message,
          });
          setAnnouncement('This decision was not saved because the active draft changed.');
        } else {
          setError(
            caught instanceof Error
              ? caught.message
              : 'The decision was not saved. The previous server version is still active.',
          );
          setAnnouncement('This decision was not saved.');
        }
      } finally {
        setPending(false);
      }
    },
    [active, checksum, filter, fullReview, items, onResolve, pending, promoteToRule, query],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        evidenceOpen ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isTypingTarget(event.target)
      ) {
        return;
      }
      const key = event.key.toLocaleLowerCase();
      if (key === 'j') {
        event.preventDefault();
        selectRelative(1);
      } else if (key === 'k') {
        event.preventDefault();
        selectRelative(-1);
      } else if (key === 'a' && active?.recommendation) {
        event.preventDefault();
        void resolveDecision(active.recommendation.id);
      } else if (key === 'e' && active) {
        event.preventDefault();
        setEvidenceOpen(true);
      } else if (key === 'c' && active) {
        event.preventDefault();
        onOpenCanvas(active.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, evidenceOpen, onOpenCanvas, resolveDecision, selectRelative]);

  if (!active) {
    return (
      <section className={styles.completeState}>
        <CheckCircle2 aria-hidden="true" />
        <h2>No decisions need review.</h2>
        <p>Morphism can continue with local verification.</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="decisions-heading" className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Exception-first review</p>
          <h2 id="decisions-heading">Decisions</h2>
          <span>
            Review only ambiguity, risk, missing requirements, and consequential assumptions.
          </span>
        </div>
        <ReviewModeToggle
          fullReview={fullReview}
          oneByOne={oneByOne}
          onFullReviewChange={setFullReview}
          onOneByOneChange={setOneByOne}
        />
      </header>

      {!checksum ? (
        <section className={styles.safetyAlert} role="alert">
          <AlertCircle aria-hidden="true" />
          <div>
            <strong>Decision safety check unavailable.</strong>
            <p>
              The server did not provide an active draft checksum. Refresh before resolving a
              decision; the current draft remains unchanged.
            </p>
          </div>
          <Button onClick={onRefresh} size="sm" variant="outline">
            <RefreshCw aria-hidden="true" /> Refresh
          </Button>
        </section>
      ) : null}

      {conflict ? (
        <section className={styles.conflictAlert} role="alert">
          <AlertCircle aria-hidden="true" />
          <div>
            <strong>This decision was not saved.</strong>
            <p>
              The previous server version is still active. Your attempted answer, {conflict.optionLabel},
              is preserved here. Reload the current draft before retrying. {conflict.message}
            </p>
          </div>
          <Button onClick={onRefresh} size="sm" variant="outline">Reload current draft</Button>
        </section>
      ) : null}

      {error ? (
        <section className={styles.conflictAlert} role="alert">
          <AlertCircle aria-hidden="true" />
          <div>
            <strong>This decision was not saved.</strong>
            <p>{error} The previous server version remains active. Retry before leaving.</p>
          </div>
        </section>
      ) : null}

      {announcement.startsWith('Decision resolved.') ? (
        <section className={styles.successNotice} role="status">
          <CheckCircle2 aria-hidden="true" />
          <strong>Decision resolved.</strong>
        </section>
      ) : null}

      {announcement.startsWith('Decision left open.') ? (
        <section className={styles.successNotice} role="status">
          <AlertCircle aria-hidden="true" />
          <strong>Decision left open.</strong>
          <span>The active draft was not changed.</span>
        </section>
      ) : null}

      <div className={styles.filters}>
        <div aria-label="Decision filters" className={styles.filterButtons} role="group">
          {decisionFilters.map((item) => (
            <Button
              aria-pressed={filter === item.value}
              key={item.value}
              onClick={() => setFilter(item.value)}
              size="sm"
              variant={filter === item.value ? 'secondary' : 'ghost'}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <label className={styles.searchField}>
          <Search aria-hidden="true" />
          <span className="sr-only">Search decisions</span>
          <Input
            aria-label="Search decisions"
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Search fields or decisions"
            type="search"
            value={query}
          />
        </label>
      </div>

      <div
        className={styles.reviewLayout}
        data-one-by-one={oneByOne || undefined}
        data-queue-open={queueOpen || undefined}
      >
        <div className={styles.mobileReviewControls}>
          <Button
            aria-controls="decision-queue-panel"
            aria-expanded={queueOpen}
            className={styles.queueToggle}
            onClick={() => setQueueOpen((current) => !current)}
            type="button"
            variant="outline"
          >
            <List aria-hidden="true" />
            {queueOpen ? 'Hide decision queue' : `Show decision queue (${visibleItems.length})`}
          </Button>
          <div aria-label="Decision navigation" role="group">
            <Button
              aria-label="Previous decision"
              disabled={visibleOpenItems.length <= 1}
              onClick={() => {
                setQueueOpen(false);
                selectRelative(-1);
              }}
              size="icon"
              type="button"
              variant="outline"
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              aria-label="Next decision"
              disabled={visibleOpenItems.length <= 1}
              onClick={() => {
                setQueueOpen(false);
                selectRelative(1);
              }}
              size="icon"
              type="button"
              variant="outline"
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
        <aside className={styles.queuePanel} aria-label="Decision queue" id="decision-queue-panel">
          <div className={styles.queueProgress}>
            <strong>{openItems.length} open</strong>
            <span>{items.length - openItems.length} reviewed</span>
          </div>
          <DecisionQueue decisions={visibleItems} activeId={active.id} onSelect={(id) => {
            focusAfterSelection.current = true;
            setActiveId(id);
            setPromoteToRule(false);
            setQueueOpen(false);
          }} />
        </aside>
        <DecisionInspector
          answer={answers[active.id]}
          decision={active}
          disabled={pending || !checksum}
          onAnswerChange={(value) =>
            setAnswers((current) => {
              if (value === undefined) {
                const next = { ...current };
                delete next[active.id];
                return next;
              }
              return { ...current, [active.id]: value };
            })
          }
          onCanvas={() => onOpenCanvas(active.id)}
          onEvidence={() => setEvidenceOpen(true)}
          onPromoteToRuleChange={setPromoteToRule}
          onResolve={(optionId, answer) => void resolveDecision(optionId, answer)}
          position={activeReviewPosition + 1}
          promoteToRule={promoteToRule}
          ref={headingRef}
          total={visibleItems.length || items.length}
        />
      </div>

      <KeyboardShortcutBar />
      <p aria-live="polite" className="sr-only">{announcement}</p>
      <EvidenceDialog decision={active} open={evidenceOpen} onOpenChange={setEvidenceOpen} />

    </section>
  );
}

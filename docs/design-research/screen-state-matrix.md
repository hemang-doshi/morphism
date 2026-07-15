# Production screen and state matrix

Every route must implement the applicable states below before its legacy predecessor is redirected. Skeletons match final geometry; errors retain safe user input; unavailable capabilities are explanatory, never active-looking placeholders. This is a design contract, not evidence that each route is implemented or verified.

## Shared state contract

| State | Required behavior |
|---|---|
| Loading | Layout-matched skeleton; route title remains identifiable; no timer-spam announcement |
| Empty | Explain why it is empty and provide exactly one capability-backed next action |
| Success | Lead with conclusion and consequence; technical evidence is adjacent or disclosed |
| Partial/stale | Render safe available data, label what is stale/missing, and provide retry without discarding edits |
| Error | Plain-language problem, trace/retry disclosure, and preserved recoverable input; never claim success |
| Unauthorized | Explain required role/raw-data permission without revealing protected data; preserve return path |
| Offline | Stop polling, retain draft input, label last known server state, and retry when explicitly requested or online |
| Responsive | 390px minimum; one-column sequence for queue/inspector; 44px targets; no horizontal page overflow |
| Reduced motion | Same ordering, status, and completion meaning with transforms/path animation removed |

## Public, authentication, and onboarding

| Route | Loading/empty | Success | Partial/error/permission | Responsive and motion |
|---|---|---|---|---|
| `/` | Server-rendered structure; CTA resolver may show a brief stable label | Compiler motif, real product claim, one onboarding-aware CTA | If onboarding status is unavailable, CTA remains safe and resolves on destination; no fake workspace state | Contract blocks stack on mobile; one-shot paths become static under reduced motion |
| `/login` | Form is immediately usable | Local sign-in returns to validated `next` or onboarding-aware destination | Inline credential error; unavailable API retains email, clears password; unsafe `next` rejected | Single card; focus first invalid field; no decorative motion |
| `/onboarding/provider` | Provider capabilities load without exposing secrets | Verified current credential revision continues directly to first Integration | Empty means configuration required; failure preserves provider/model/endpoint and clears key; session-key restart requires re-entry | Form sections stack; confirmation sheet becomes full-screen dialog on mobile |

## Integration creation

| Route | Loading/empty | Success | Partial/error/permission | Responsive and motion |
|---|---|---|---|---|
| `/integrations/new` | Recoverable draft skeleton; empty goal input is the intended start | Plain-language goal saves before interpretation | Interpretation failure preserves goal and offers retry/edit; no provider redirects lose the draft | Centered composer becomes edge-to-edge; no chat transcript |
| `/integrations/new/confirm` | Parsed endpoints use contract-block skeletons | User confirms or edits source and destination summaries | Unknown/ambiguous endpoint is visibly unresolved and editable | Blocks stack source then destination; path becomes static line |
| `/integrations/new/source` | Existing draft/source status is restored | Real upload/paste is profiled; summary shows fields, privacy, retention, and fingerprint | Unsupported formats are disclosed; profile failure and sheet choice recover without re-upload where possible; raw detail respects permission | Native input/dropzone remains keyboard/touch usable; progress reflects persisted status |
| `/integrations/new/destination` | Existing target draft is restored | JSON Schema, representative JSON, or visual builder produces a validated target summary | Invalid schema retains input and pinpoints closed-schema errors; unsupported methods are noninteractive disclosures | Builder rows stack with explicit add/remove labels; no giant method grid |
| `/integrations/new/context` | Existing optional context/rules restored | Context is saved or explicitly skipped | Rule interpretation ambiguity becomes confirmation, not silent application | One field group at a time; small state-linked presence transition only |
| `/integrations/new/build` | Reconnects to persistent task; never restarts implicitly | Shows durable stages, counts, privacy boundary, and final readiness; terminal completion routes to Integration | Retryable/nonretryable/cancelled states preserve contracts and task evidence; provider restart explains credential re-entry | Compiler choreography collapses to vertical sequence; meaningful stage announcements only |

## Integration workspace

| Route | Loading/empty | Success | Partial/error/permission | Responsive and motion |
|---|---|---|---|---|
| `/integrations` | Adaptive list skeleton | Returning user sees status, consequence, endpoints, and one `nextAction` per Integration | No Integrations after provider setup routes to creation; no filter match offers Clear filters; stale rows are labeled | Rows become stacked cards without hiding the action; list animation disabled for bulk/filter changes |
| `/integrations/[id]` | Overview geometry and local nav remain stable | Readiness conclusion, endpoints, decisions/tests/version summary, and next action | Missing capability is honest; archived state is read-only; forbidden raw evidence is absent | Summary cards become one column; no animated dashboard counters |
| `/integrations/[id]/decisions` | Queue and inspector skeletons | Only consequential decisions by default; conclusion, evidence, assumptions, consequences, artifacts, and guarded resolution | Empty says no decisions need attention; conflict restores server state and preserves attempted resolution; full review is optional | Queue then inspector; scoped shortcuts disabled in inputs; presence transition respects reduced motion |
| `/integrations/[id]/canvas` | Lazy canvas placeholder includes semantic list immediately | Read-only synchronized source → compiler → destination view with focused decision | Empty/missing contract explains prerequisite; React Flow failure leaves semantic table fully usable | Grouped/fit view at small sizes; no mandatory panning; edges stop animating under reduced motion |
| `/integrations/[id]/tests` | Last persisted run and current invalidation state load | Safe deterministic tests run automatically; failures identify consequence and affected artifacts | No fixtures explains how to add them; stale result is labeled; unauthorized raw evidence is redacted | Summary first, cases disclosed; progress is determinate where possible |
| `/integrations/[id]/rules` | Context and rule revisions restore | Add/edit/disable/remove rules with structured interpretation and impact preview | Ambiguity requires confirmation; invalid closed AST never persists; published snapshot remains immutable | Rule editor becomes sequential sheet; impact list stays readable without hover |
| `/integrations/[id]/versions` | Version history skeleton | Immutable versions, substantive diff, provenance, approval status, drift, checksum, and explicit approval | No approved version explains readiness blockers; checksum conflict requires reload; team policy/role is explicit | History becomes list + detail; diff editor is lazy and horizontally contained |
| `/integrations/[id]/export` | Manifest skeleton | Approved version exposes real downloadable package and CLI instructions | Unapproved draft directs to Versions; GitHub/live delivery is absent without capability; download failure is retryable and audited | Manifest is semantic tree/list; milestone motion is one-shot and optional |

## Workspace-wide surfaces

| Route | Loading/empty | Success | Partial/error/permission | Responsive and motion |
|---|---|---|---|---|
| `/connections` | Capability registry loads | Capability-backed connections appear with usage and safe credential labels | Current file/schema mode shows honest “no connection required” empty state and no dead New Connection action | Cards stack; no marketplace grid |
| `/activity` | Timeline skeleton | Plain-language execution, verification, AI-call metadata, and audit events with technical disclosure | Empty explains when activity appears; chain/problem state is explicit; protected details redacted | Filters become sheet; new events do not reorder while user reads |
| `/activity/executions/[executionId]` | Durable execution state skeleton | Status, checksums, artifacts, cancel, failed-row rerun, expiry, and deletion parity | Missing/expired artifact, cancel race, and deletion constraints are explicit | Table becomes summary plus row disclosure; polling pauses when hidden/offline |
| `/settings` | Preference/provider summaries load independently | Clear links to Providers, Privacy, Preferences, and Workspace & approvals | Partial failure isolates one settings group; no secret value is ever returned | Single-column groups; no motion beyond disclosure |
| `/settings/providers` | Provider status only—never key material—loads | Add/replace/test/delete through explicit external-call preview | Replaced key invalidates verification; session restart requests key again; provider failure is not “verified” | Confirmation dialog becomes full-screen on mobile; production/live labels remain textually explicit |
| `/settings/privacy` | Privacy policy and AI-call metadata load separately | Privacy Preview policy, provider boundaries, history deletion, and raw-data guidance | Redacted actors never receive raw samples/common values/paths; deletion is confirmed and audited | Evidence lists wrap and disclose; no tiny tables |
| `/settings/preferences` | Defaults render immediately | Theme light/dark/system and density comfortable/compact persist without flash | Storage failure keeps in-memory preference and explains reset | Controls are large and preview changes are reduced-motion safe |
| `/settings/workspace` | Team mode and members load without blocking other Settings | Roles, raw-data access, approval policy, portability, and support bundles retain current behavior | Personal-mode empty state explains opt-in; authorization and last-owner constraints are server-enforced | Member table becomes cards; destructive actions remain explicit dialogs |

## Verification fixtures

Browser tests use deterministic seeded data and an implemented in-process provider transport that is available only under test configuration. A staging/production confirmation component may be rendered against a test-only capability fixture; neither fixture is a production provider or connector, and neither can enable an external call or GitHub delivery.

The fixture boundary is recorded in `test-fixture-contract.md`. Production code must never report that a connector, live call, GitHub pull request, provider verification, or test run succeeded unless the backing production operation did. The visual matrix passed 114/114 snapshots with a deterministic rerun, accessibility passed 38/38 with zero serious/critical axe violations and no console/page/hydration errors, and responsive behavior passed 30/30; these results do not substitute for the separate complete end-to-end release gate.

## Canonical state-coverage index

This index makes every master-spec state explicit. `Route` means the detailed row above defines route-specific behavior; `Shared` means the shared contract applies unchanged; `N/A` means the route has no user-editable validation at that level. Theme is light/dark, density is comfortable/compact, responsive is desktop/tablet/mobile, and keyboard includes keyboard-only completion.

| Route | First load | Loading | Empty | Populated | Partial data | Validation error | API/network error | Retrying/background | Stale data | Permission/restriction | Theme | Density | Responsive | Reduced motion | Keyboard |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | Route | Route | N/A | Route | Route | N/A | Route | Shared | Shared | N/A | Shared | Shared | Route | Route | Route |
| `/login` | Route | Route | N/A | Route | Route | Route | Route | Route | Shared | Route | Shared | Shared | Route | Shared | Route |
| `/onboarding/provider` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/new` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/integrations/new/confirm` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/new/source` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/new/destination` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/integrations/new/context` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/new/build` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/[id]` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/integrations/[id]/decisions` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/[id]/canvas` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/[id]/tests` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/[id]/rules` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/integrations/[id]/versions` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/integrations/[id]/export` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/connections` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/activity` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/activity/executions/[executionId]` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/settings` | Route | Route | Route | Route | Route | N/A | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/settings/providers` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Route | Route |
| `/settings/privacy` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |
| `/settings/preferences` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route |
| `/settings/workspace` | Route | Route | Route | Route | Route | Route | Route | Route | Route | Route | Shared | Shared | Route | Shared | Route |

# AI Reliability and Semantic Mapping Design

## Purpose

Make AI-assisted mapping a dependable primary workflow in Morphism. A user who supplies a provider key should be able to start an AI analysis without tuning token counts or request timeouts, observe progress while it runs, receive a useful result or actionable failure, and combine AI reasoning with deterministic evidence.

This design covers Gemini first while preserving provider-neutral interfaces for OpenAI, Anthropic, and compatible endpoints.

## Problem

The current mapping path is a single HTTP request with fixed output and timeout settings. This creates two product failures:

- A provider can need longer than the page request allows, leaving the user with a timeout and no actionable progress state.
- A recursive transform schema is too complex to use as Gemini's native structured-output schema. Removing that schema alone is insufficient: the model still needs a constrained way to express semantic mapping decisions.

The current connection test also fixes its output budget at 32 tokens, which can fail before a mapping call begins. User-visible `maxTokens` and `timeoutMs` fields make reliability the user's responsibility instead of the application's.

## Goals

- Make `Improve with AI` asynchronous, visible, cancellable, and resilient to transient provider failures.
- Remove token and timeout configuration from the normal provider setup flow.
- Query Gemini model capabilities at runtime rather than hard-code provider-model output limits.
- Preserve strict local validation and human approval for every generated mapping.
- Let AI distinguish semantic ambiguity that deterministic matching cannot resolve, including net versus gross monetary amounts and competing business contacts.
- Provide an opt-in live Gemini matrix for CSV, TSV, XLSX, JSON, and NDJSON projects without committing credentials or charging normal CI.

## Non-goals

- Automatic approval, publication, or execution of AI-generated mappings.
- Persisting a plaintext BYOK credential in the database or test fixtures.
- Guaranteeing that an LLM can infer business semantics absent from source/target metadata; uncertain cases must remain clarifications.
- Adding a silent model fallback that changes a user's selected provider or model.

## Considered Approaches

### 1. Longer synchronous requests

Increase the existing HTTP timeout and output budget.

This is small but insufficient. A browser request can still be interrupted, progress is opaque, retries are awkward, and a long-running request ties correctness to the page lifecycle.

### 2. Recommended: API-resident AI job with semantic recipes

Create an in-process task owned by the API server. The task retains the session-only key only in memory, emits persisted non-secret status and audit metadata, exposes polling endpoints, and accepts cancellation. The provider receives a shallow structured semantic recipe that the server converts to the existing closed Morphism transform AST and validates.

This preserves ephemeral BYOK support without passing the key to the separate worker process. When `MORPHISM_MASTER_KEY` is configured, a later enhancement may make queued tasks durable across API restarts.

### 3. Dedicated worker queue immediately

Send AI work through the existing worker queue.

This is not suitable for the first delivery because the worker cannot read a session-only credential safely. It would either force encrypted persistence or duplicate secret transport. It is deferred until encrypted credentials are explicitly available.

## Architecture

### Provider capability resolution

Add a provider capability boundary that returns an internal capability record for a provider/model pair:

```ts
type ModelCapabilities = {
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  supportsStructuredOutput: boolean;
  discoveredAt: string;
  source: 'provider' | 'fallback';
};
```

For Gemini, call the model metadata endpoint with the session key when a provider is saved, tested, or first used. Cache only capability metadata by provider/model; never cache or log the key. Mapping calls use the discovered output capacity internally. The provider form shows model availability and capability status, not editable token or timeout controls.

Other providers retain a provider-specific capability adapter. A temporary conservative internal fallback is allowed only when a provider does not publish model metadata; it is not shown as a user setting and must be reported in diagnostics.

### AI task lifecycle

The API process owns an `AIAnalysisTask` registry keyed by a generated task ID. Each task includes only non-secret identifiers, preview fingerprint, status, attempt count, timestamps, safe error code/message, and result reference. The credential remains in the API process's existing session secret store and is resolved only when an attempt starts.

```
queued → preparing_context → analyzing → retrying → completed
                                      ↘ failed
queued | preparing_context | analyzing | retrying → cancelled
```

`POST /suggestions/ai/run` creates a task and returns `202 { taskId }`. `GET /ai/tasks/:taskId` returns status, stage, elapsed time, attempt count, safe diagnostics, and the completed result when available. `POST /ai/tasks/:taskId/cancel` aborts the active provider request and marks it cancelled.

The Mapping Studio polls the task endpoint while the task is active. It displays a clear status line and animation for each lifecycle state; it preserves the existing privacy approval requirement and disables duplicate submission for the same approved preview.

### Retry and deadline policy

The normal user flow exposes no token or timeout fields.

Each provider attempt has a long internal request deadline. A task has a longer overall deadline and remains cancellable throughout. Transient transport errors, HTTP 408, 429, and 5xx responses retry with bounded exponential backoff and provider retry hints when available. Invalid credentials, invalid models, malformed outputs, privacy mismatches, cancellation, and non-transient 4xx responses fail immediately with a concrete safe message.

Every attempt records safe timing, status class, and provider request ID where available. It never stores response text containing source/target schema names unless it is already part of the approved mapping result.

### Semantic mapping recipe

Gemini receives a shallow native structured schema rather than the recursive transform AST. The recipe includes:

```ts
type SemanticMappingRecipe = {
  proposals: Array<{
    id: string;
    target: string;
    intent:
      | 'direct'
      | 'normalize_text'
      | 'cast'
      | 'parse_date'
      | 'arithmetic'
      | 'currency_amount';
    sourceCandidates: Array<{
      field: string;
      role: 'primary' | 'tax' | 'rate' | 'component';
      semantic: string;
    }>;
    confidence: number;
    evidence: string[];
    assumptions: string[];
    risks: string[];
  }>;
  clarifications: Array<{
    id: string;
    question: string;
    targets: string[];
    sources: string[];
  }>;
};
```

The server validates every referenced source and target, then materializes only supported deterministic transforms. For example, a `currency_amount` recipe may choose `NET_AMT` for a net target; if only gross amount plus tax is available, it can produce a validated arithmetic transform only when the declared operands make the conversion unambiguous. Otherwise it emits a clarification such as “Is AMT net of tax or inclusive of tax?”

This recipe is a proposal, not an instruction. It cannot call tools, access values outside the approved preview, approve mappings, publish a contract, or create an arbitrary expression.

### Deterministic and AI combination

Deterministic matching remains the baseline evidence source. The result screen shows both deterministic score and AI confidence, as well as the semantic evidence and risks. AI may elevate a low-confidence deterministic candidate only when its recipe validates. It may never silently overwrite a reviewed or approved mapping.

The combination layer must preserve the existing human-approval requirement and should flag disagreement between AI and deterministic suggestions for review rather than collapse it into a deceptively high score.

## Error Handling

| Condition | User-visible outcome | Retry |
| --- | --- | --- |
| Valid provider response | Completed result with mapping proposals and clarifications | No |
| Request timeout or network interruption | “Retrying provider request” with attempt count | Yes |
| HTTP 429 | “Provider is rate-limiting this key” with retry timing where supplied | Yes |
| HTTP 5xx | “Provider is temporarily unavailable” | Yes |
| Invalid/revoked key | “The configured Gemini API key is not valid” | No |
| Retired/unknown model | Concrete provider message and recommended supported model selection | No |
| Invalid semantic recipe | “Provider returned an invalid mapping proposal” with task trace ID | No |
| Task deadline exhausted | “AI analysis did not finish before the task deadline” with retry action | No |
| User cancellation | “AI analysis cancelled” | No |

## Security and Privacy

- Provider keys are never committed, printed, attached to an AI task, or included in fixtures.
- Without `MORPHISM_MASTER_KEY`, a key remains session-only and background AI tasks are API-process-local. An API restart invalidates outstanding work safely rather than serializing the secret.
- The existing minimized Privacy Preview remains the exact approval boundary. A task cannot start if its fingerprint differs from the approved preview.
- Synthetic live tests use fictional data and are opt-in through an environment variable. CI skips them when the variable is absent.

## Test Strategy

### Unit and integration tests

- Capability adapters parse successful metadata and classify discovery failures without exposing a key.
- Task lifecycle tests cover completion, cancellation, retryable failure, non-retryable failure, deadline expiry, and duplicate submission control.
- Recipe materialization tests cover direct, normalization, casts, dates, currency/net-vs-gross selection, arithmetic, invalid operands, unknown fields, and clarification fallback.
- API and Mapping Studio tests verify asynchronous task creation, polling, visible state changes, cancellation, and safe error messages.

### Opt-in live matrix

An explicit `MORPHISM_LIVE_GEMINI_KEY` test command runs five isolated synthetic projects:

| Project | Input format | Semantic assertion |
| --- | --- | --- |
| Supplier catalogue | CSV | Net-price target selects `NET_AMT`, not ambiguous `AMT` |
| Customer master | TSV | Billing contact is distinguished from shipping contact |
| Invoice ledger | XLSX | Subtotal, tax, and total targets remain distinct |
| Shipment feed | JSON | Pickup and delivery dates remain distinct |
| Merchant settlements | NDJSON | Gross amount, fee, and net amount remain distinct |

Each project must parse and profile successfully, produce deterministic suggestions, complete an AI task, return a locally validated result, and preserve an audit record without raw values or credentials. A rate-limit response stops the matrix and reports the completed cases, provider response class, and retry-after information.

## Acceptance Criteria

- Provider setup does not require a user to configure token counts or timeouts.
- A slow AI request no longer fails because the original HTTP request reached 30 seconds.
- The Mapping Studio shows observable progress, retrying state, completion, safe failure, and cancellation.
- Gemini can produce a valid semantic recipe for all five synthetic input-format projects.
- The semantic assertions in the live matrix pass when the provider accepts the supplied key and does not rate-limit it.
- All generated transforms validate against the existing closed Morphism contract and require human approval.
- `pnpm check` remains green, and the opt-in live test leaves no credentials, raw samples, or source artifacts in the repository.

## Delivery Sequence

1. Build the provider capability boundary and remove advanced quota controls from the normal UI.
2. Add API-resident task lifecycle, polling, cancellation, retries, and status rendering.
3. Replace Gemini's narrow mapping intent with the semantic recipe and safe AST materializer.
4. Add the five synthetic fixtures and opt-in live Gemini matrix.
5. Run the full local suite and the live matrix with a supplied session-only key.

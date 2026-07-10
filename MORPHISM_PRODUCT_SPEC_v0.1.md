# Morphism — Product Specification Document

**Document version:** 0.1  
**Status:** Proposed for review  
**Date:** 10 July 2026  
**Product stage:** Local-first alpha, controlled-pilot ready  
**Primary audience:** Product owner, implementation agents, software engineers, security reviewers, design engineers  
**Working product name:** Morphism  
**Tagline:** Compile arbitrary partner data into tested, versioned adapters.

---

## 0. Executive decision summary

Morphism is an open-source, local-first, BYOK adapter compiler for turning arbitrary partner data into deterministic, tested, versioned integrations.

The first version is a fully working web application that runs on localhost. A receiving company uploads a partner dataset, defines the target schema its system expects, reviews machine-suggested mappings, resolves ambiguity, runs deterministic transformations, validates the result, publishes an immutable contract version, and exports a standalone TypeScript adapter with tests.

The product does **not** depend on both companies adopting a shared workspace. One company receives full value alone. Partner collaboration is optional and initially supported through exportable clarification packets rather than externally hosted links.

The architectural boundary is deliberate:

- AI proposes semantic mappings, transformations, clarification questions, and edge cases.
- Humans approve business meaning.
- A deterministic engine executes approved rules.
- Contracts, tests, versions, audit history, and generated adapters remain portable.
- Raw data stays on the user’s machine by default.
- Only explicitly approved, minimized AI context may leave the machine.
- Model API keys are supplied by the user and never exposed to browser JavaScript.

The V1 is developer-first and implementation-team friendly. It is not a universal ETL platform, EDI network, data warehouse, or production database writer.

---

# 1. Product identity

## 1.1 Working name

**Morphism**

The name reflects a structure-preserving mapping from one representation to another. It is a working name only. Trademark, package-name, repository-name, and domain availability must be checked before public launch.

## 1.2 Product description

> Morphism is an open-source adapter compiler that converts partner CSV, Excel, and JSON data into deterministic, tested, versioned integrations for a company’s canonical schema.

## 1.3 Primary promise

> Turn a partner file into a reviewed adapter, passing tests, and production-ready output without writing another one-off migration script.

## 1.4 Positioning

Morphism is positioned as:

- an **adapter compiler**, not a generic “AI data tool”;
- a **local-first developer product**, not a required inter-company network;
- a **contract and execution system**, not just a CSV importer;
- an **AI-assisted control plane**, not an AI-powered row-processing engine;
- an **open-source core with optional hosted collaboration**, not a closed SaaS dependency.

AI is present in the product, but it is not the headline. The headline is safe, repeatable partner data onboarding.

## 1.5 First market wedge

The first target user is an **integration or implementation engineer at a B2B software company** that repeatedly receives customer or partner data in inconsistent formats and must map it into one canonical schema.

Initial example domains:

- supplier product catalogues;
- customer account migrations;
- payroll employee imports;
- logistics shipment manifests;
- financial reconciliation exports.

The canonical V1 demo uses **supplier catalogue onboarding into a marketplace product schema** because it contains realistic ambiguity, nested output, unit conversion, enums, monetary fields, validation, and drift without requiring highly sensitive personal data.

---

# 2. Problem statement

When two companies exchange data, they rarely share the same schema, terminology, types, conventions, constraints, or assumptions.

The receiving company usually absorbs the integration cost. Engineers or implementation specialists manually inspect files, write scripts, clarify ambiguous fields, fix malformed values, add validation, rerun imports, and maintain the transformation when the partner changes its export.

Common failure modes include:

- semantically similar fields with different names;
- identical field names with different meanings;
- dates and numbers encoded using different locales;
- enum values that do not align;
- one field needing to be split into several fields;
- several fields needing to be merged;
- source units differing from target units;
- nested target objects built from flat source rows;
- missing target fields;
- unexpected new values;
- schema drift after the original integration;
- one-off scripts with no tests, lineage, ownership, or auditability;
- sensitive data being sent to third-party AI systems without visibility.

The core problem is not moving bytes. The core problem is compiling business meaning into a repeatable adapter that can be inspected, approved, tested, versioned, and rerun.

---

# 3. Product principles

## 3.1 Unilateral value

The receiver must obtain complete value without requiring the sender to create an account, install software, or change its transfer process.

## 3.2 Progressive collaboration

Partner involvement is an optional enhancement:

1. receiver works alone;
2. receiver exports targeted clarification questions;
3. partner answers without learning the full product;
4. hosted collaboration may later provide secure review links.

## 3.3 Deterministic execution

The same approved contract and the same input must produce semantically identical output.

AI must never process each row during normal execution.

## 3.4 Explicit uncertainty

The product must distinguish:

- known;
- inferred;
- ambiguous;
- invalid;
- unresolved.

It must prefer abstention over confident but unsafe mapping.

## 3.5 Portable contracts

A mapping contract must be readable, exportable, versioned independently, executable without the hosted product, and suitable for Git.

## 3.6 Local-first privacy

Raw data stays local by default. External transmission must be visible, minimized, and explicitly approved.

## 3.7 Corrections become rules

Users do not “fix a few cells” inside Morphism. They define reusable transformation or cleaning rules so future files behave consistently.

## 3.8 Open-source honesty

Every capability required for a complete single-user local workflow remains open source. The open-source edition must be genuinely useful, not a demo shell.

## 3.9 Narrow V1, extensible architecture

V1 solves one source dataset to one target record schema. It does not attempt to be a universal data platform.

---

# 4. Goals and success criteria

## 4.1 Product goals

### G-01: Fast first value

A first-time user must be able to create a working adapter from a representative source file and target schema in under 15 minutes.

### G-02: Reduce one-off engineering work

The system must replace manual scripts for common row-level transformations and validation.

### G-03: Preserve human control

No semantically ambiguous mapping is published without explicit approval.

### G-04: Produce portable output

Every published contract can be exported with:

- contract YAML and canonical JSON;
- generated TypeScript adapter;
- standalone runner;
- tests;
- fixtures;
- validation configuration;
- README;
- provenance and checksums.

### G-05: Operate safely with or without AI

The product must remain fully usable in manual mode. AI improves suggestion quality and speed, but is not required to parse, transform, validate, execute, version, or export.

### G-06: Make privacy legible

A user must always know whether data is:

- only in the browser;
- stored on the local instance;
- temporarily processed by the local worker;
- included in an external model request.

### G-07: Detect breaking change

When a later source file differs from the published source profile, Morphism must identify meaningful drift before execution.

## 4.2 V1 proof metrics

V1 deserves further investment if controlled pilots show:

- at least 50% reduction in time to create a tested partner adapter;
- at least 80% of ordinary mappings proposed correctly or abstained from safely;
- no silent acceptance of intentionally ambiguous financial fields in the canonical benchmark;
- users can understand and modify the generated contract without product-team help;
- exported adapters run independently and match internal execution;
- at least three external users voluntarily use Morphism on real files more than once.

## 4.3 Kill criteria

The project should be reconsidered if:

- users prefer writing scripts because reviewing generated contracts takes longer;
- the product only succeeds on clean demo data;
- domain ambiguity requires more manual explanation than the current process;
- privacy controls make useful AI suggestions impossible;
- exported contracts are not trusted or adopted by engineers;
- repeat use does not occur after the first import.

---

# 5. Personas and jobs to be done

## 5.1 Primary persona: Integration engineer

**Context:** Works at a B2B SaaS company and repeatedly imports customer or partner data.

**Jobs:**

- understand an unfamiliar file quickly;
- map it to the company’s canonical schema;
- identify ambiguity before importing;
- create repeatable rules;
- validate and reconcile results;
- hand off a maintainable adapter;
- detect later drift.

**Pain:**

- endless spreadsheets and ad hoc scripts;
- unclear field meaning;
- hidden edge cases;
- customer onboarding delays;
- scripts that only the author understands.

## 5.2 Secondary persona: Implementation specialist

May be less comfortable writing code but understands business fields and customer context.

Needs:

- visual mapping;
- plain-language transformation rules;
- safe previews;
- approval workflow;
- clear error reports.

## 5.3 Secondary persona: Reviewer or data owner

Approves whether business meaning and validation are correct.

Needs:

- focused review;
- evidence;
- mapping diff;
- affected rows;
- explicit assumptions;
- immutable approval record.

## 5.4 Secondary persona: Partner data contact

May only answer questions about fields they own.

In V1, this persona receives an exported clarification packet. In hosted mode, this becomes an accountless secure link.

## 5.5 Buyer

For eventual commercial adoption:

- head of implementation;
- director of integrations;
- engineering manager;
- data operations leader;
- product leader responsible for onboarding.

---

# 6. V1 scope

## 6.1 Included

V1 includes:

1. Local web application.
2. Open-source TypeScript core.
3. Local persistent metadata store.
4. Optional local multi-user team mode.
5. CSV, TSV, XLSX, JSON, and NDJSON source inputs.
6. JSON Schema, sample JSON, or visual target-schema definition.
7. Local schema profiling.
8. Deterministic heuristic matching.
9. BYOK model providers:
   - OpenAI;
   - Anthropic;
   - Gemini;
   - OpenAI-compatible endpoints, including compatible local runtimes.
10. AI-assisted:
    - field mapping;
    - transformation suggestions;
    - ambiguity detection;
    - clarification-question generation;
    - edge-case suggestions.
11. Mapping Studio.
12. Built-in deterministic transformation library.
13. Validation and reconciliation.
14. Preview and failure quarantine.
15. Golden fixtures and generated tests.
16. Draft and published contract versions.
17. Manual source-schema drift detection.
18. Roles and approvals in optional team mode.
19. Audit history.
20. Privacy console.
21. Contract and project export.
22. Standalone TypeScript adapter generation.
23. Minimal CLI for run, validate, compile, and diff.
24. Seeded sample project.
25. Marketing-quality local landing and onboarding experience.

## 6.2 Explicitly excluded

V1 excludes:

- PDF ingestion;
- OCR;
- XML data;
- arbitrary YAML data;
- Parquet, Avro, and ORC;
- EDI standards;
- real-time streaming;
- scheduled recurring ingestion;
- live SFTP or email inbox ingestion;
- direct production database writes;
- database connectors;
- OpenAPI endpoint invocation;
- multi-table joins;
- entity resolution;
- deduplication beyond uniqueness validation;
- one-to-many output fan-out;
- multiple destination schemas in one adapter;
- bidirectional mappings;
- live currency exchange rates;
- arbitrary JavaScript or Python execution;
- spreadsheet-like cell editing;
- externally accessible partner links;
- hosted deployment;
- enterprise SSO or SCIM;
- plugin marketplace;
- compliance certification claims.

---

# 7. Core domain model

## 7.1 Organisation

A tenant boundary containing users, projects, reusable target schemas, mapping memory, policies, and audit history.

Local personal mode creates one implicit organisation and one owner.

## 7.2 Project

Represents one partner or customer relationship.

A project may contain multiple adapters, such as:

- product catalogue;
- inventory feed;
- pricing feed.

## 7.3 Adapter

Represents one source-dataset shape mapped to one target record schema.

V1 adapter constraints:

- one logical source dataset;
- one target schema;
- one output record per accepted source row;
- nested target objects supported;
- target arrays not supported;
- no cross-file joins;
- no row fan-out.

## 7.4 Source artifact

An uploaded file and its associated profile.

A source artifact has:

- checksum;
- format;
- size;
- selected sheet where applicable;
- encoding;
- inferred fields;
- sample policy;
- privacy classifications;
- optional retention status.

## 7.5 Target schema

A reusable target definition imported from JSON Schema, inferred from sample JSON, or created visually.

## 7.6 Mapping contract

The authoritative declarative definition of how a source becomes a target.

The contract contains:

- source and target fingerprints;
- field mappings;
- transformations;
- assumptions;
- validations;
- reconciliation rules;
- test fixtures;
- approvals;
- compatibility metadata;
- AI provenance;
- version.

## 7.7 Contract version

A draft is mutable. A published contract version is immutable and identified by semantic version.

## 7.8 Execution

A deterministic run of one contract version against one source artifact.

## 7.9 Clarification item

A structured question created when business meaning cannot be safely inferred.

## 7.10 Approval

A recorded decision by an authorised reviewer.

---

# 8. User journeys

## 8.1 Journey A: First adapter without AI

1. User opens Morphism.
2. User selects **Try sample** or **Create adapter**.
3. User creates a project.
4. User uploads CSV, TSV, XLSX, JSON, or NDJSON.
5. User selects an Excel sheet if needed.
6. Morphism profiles the source locally.
7. User imports a JSON Schema, pastes sample JSON, or defines a target visually.
8. Morphism runs deterministic name, type, pattern, and sample compatibility heuristics.
9. Mapping Studio shows proposed mappings and unresolved fields.
10. User creates or edits transformation rules.
11. User previews transformed rows.
12. User configures validation and reconciliation.
13. Tests run.
14. User publishes contract version 1.0.0.
15. User executes the full transformation.
16. User downloads output or exports the adapter bundle.

## 8.2 Journey B: First adapter with BYOK AI

Steps 1–8 are identical.

9. User selects **Improve suggestions with AI**.
10. Privacy Preview shows the exact schema metadata and masked samples proposed for transmission.
11. User chooses provider and model.
12. User approves the request.
13. AI returns strictly structured proposals.
14. Morphism validates proposals against supported operations.
15. Mapping Studio displays:
    - proposal;
    - evidence;
    - deterministic compatibility score;
    - model confidence;
    - combined system confidence;
    - unresolved ambiguity.
16. User approves, rejects, or edits mappings.
17. Remaining flow is deterministic.

## 8.3 Journey C: Ambiguous field

1. Source includes `price`.
2. Target includes `listPriceMinor` and `salePriceMinor`.
3. Morphism refuses to select one automatically.
4. It creates a clarification item:
   - “Does `price` represent the standard list price or the currently discounted selling price?”
5. User answers directly or exports a clarification packet.
6. The response becomes an assumption and contract evidence.
7. A mapping is proposed but still requires approval.

## 8.4 Journey D: Team approval

1. Mapper completes a draft.
2. Mapper requests approval.
3. Reviewer sees only:
   - changed mappings;
   - unresolved assumptions;
   - validation changes;
   - sample input/output;
   - reconciliation result;
   - test result.
4. Reviewer approves or rejects with a comment.
5. Once policy requirements are satisfied, an authorised user publishes the immutable version.

## 8.5 Journey E: Drift detection

1. User uploads a later partner file.
2. Morphism compares its profile to the source fingerprint of the latest published contract.
3. Morphism identifies:
   - added fields;
   - removed fields;
   - likely renames;
   - changed types;
   - changed nullability;
   - new enum values;
   - distribution shifts.
4. It creates a new draft version.
5. Existing production version remains unchanged.
6. User resolves drift and publishes a compatible or breaking version.

## 8.6 Journey F: Partner clarification in local V1

1. User selects unresolved questions.
2. Morphism generates an exportable clarification packet:
   - standalone HTML;
   - JSON payload;
   - printable Markdown.
3. Packet contains only selected questions and approved context.
4. Partner answers outside Morphism.
5. User imports the returned JSON or manually enters answers.
6. Answers are stored as evidence.
7. No external Morphism account is required.

---

# 9. Functional requirements

## 9.1 Project and adapter management

### FR-PROJ-001

Users can create, rename, archive, restore, and delete projects.

### FR-PROJ-002

A project can contain multiple adapters.

### FR-PROJ-003

Each adapter has one active draft and zero or more immutable published versions.

### FR-PROJ-004

Deleting a project requires explicit confirmation and creates a deletion audit event.

### FR-PROJ-005

Projects can be exported as portable bundles.

### FR-PROJ-006

Unfinished work autosaves locally.

## 9.2 Source ingestion

### FR-SRC-001

Supported formats:

- `.csv`;
- `.tsv`;
- `.xlsx`;
- `.json`;
- `.ndjson`.

### FR-SRC-002

The system detects:

- delimiter;
- UTF encoding where practical;
- header row;
- malformed rows;
- duplicate headers;
- blank headers.

### FR-SRC-003

For XLSX:

- user chooses one sheet;
- hidden sheets are visible but marked;
- formulas are read as cached values;
- macros are not executed;
- `.xlsm` is rejected.

### FR-SRC-004

V1 processes one logical dataset per adapter.

### FR-SRC-005

ZIP archives are rejected.

### FR-SRC-006

Raw files are not persisted by default.

### FR-SRC-007

If a user opts into retention, the file is encrypted at rest.

### FR-SRC-008

The source profiler identifies:

- inferred type;
- null count and percentage;
- unique count and percentage;
- min, max, median where relevant;
- common values;
- pattern examples;
- candidate enum;
- candidate identifier;
- candidate personally identifiable information;
- candidate secret;
- parse failures;
- likely locale;
- likely timezone where inferable;
- field description supplied by the user.

### FR-SRC-009

Users can override inferred types and classifications.

### FR-SRC-010

Users can mark fields as never shareable with external AI.

### FR-SRC-011

Users can inspect representative, failing, and outlier rows.

### FR-SRC-012

Maximum supported V1 source size:

- 100 MB for CSV, TSV, JSON, and NDJSON;
- 50 MB for XLSX;
- 250,000 rows;
- 500 fields.

The UI must reject larger files before processing and explain the limit.

## 9.3 Target schema definition

### FR-TGT-001

Users can define a target schema by:

- uploading JSON Schema;
- pasting JSON Schema;
- pasting a representative JSON object;
- using a visual schema builder.

### FR-TGT-002

The target supports:

- string;
- integer;
- decimal;
- boolean;
- date;
- timestamp;
- object;
- enum;
- nullable fields;
- required fields;
- defaults;
- patterns;
- minimum and maximum;
- descriptions;
- examples;
- privacy classification.

### FR-TGT-003

Nested target objects are supported.

### FR-TGT-004

Target arrays are not supported in V1, except the outer output collection.

### FR-TGT-005

Target schemas are reusable within an organisation.

### FR-TGT-006

Target schema changes create a new schema version.

### FR-TGT-007

When a target change breaks a draft or published adapter, Morphism identifies affected mappings and requires a new adapter draft.

## 9.4 Mapping suggestions

### FR-MAP-001

Morphism provides deterministic suggestions using:

- normalized name similarity;
- token similarity;
- abbreviations;
- type compatibility;
- sample-pattern compatibility;
- value-domain compatibility;
- target descriptions;
- prior approved mapping memory.

### FR-MAP-002

AI suggestions may use:

- field names;
- descriptions;
- types;
- aggregate statistics;
- masked samples;
- user-supplied business context.

### FR-MAP-003

Every suggestion displays:

- source;
- target;
- mapping type;
- deterministic score;
- model score, if available;
- combined confidence;
- evidence;
- assumptions;
- risks;
- whether human approval is required.

### FR-MAP-004

Combined confidence is computed by Morphism. Model-provided confidence is treated as one weak signal.

### FR-MAP-005

Confidence states:

- **Safe suggestion:** combined confidence at least 0.95 and no semantic conflict;
- **Review suggestion:** 0.70–0.949;
- **Clarification required:** below 0.70 or ambiguity detected;
- **Invalid:** type or rule incompatibility;
- **Unmapped:** no candidate.

Safe suggestions may be preselected but are never published without contract approval.

### FR-MAP-006

Mapping states:

- unmapped;
- suggested;
- approved;
- rejected;
- needs clarification;
- invalid;
- intentionally ignored;
- deprecated.

### FR-MAP-007

Users can lock approved mappings against future suggestion runs.

### FR-MAP-008

Users can intentionally ignore source fields.

A reason is optional for ordinary fields and mandatory for fields classified as restricted, financial, or identifier-like.

### FR-MAP-009

All required target fields must be resolved before execution unless an explicit default satisfies the field.

### FR-MAP-010

Mapping memory is organisation-specific and target-schema-specific.

It stores semantic decisions, aliases, and approved transformations. It does not store raw examples by default.

## 9.5 Transformation operations

V1 supports the following deterministic operations:

1. identity;
2. rename;
3. type cast;
4. trim;
5. uppercase;
6. lowercase;
7. title case;
8. null normalization;
9. fixed default;
10. conditional default;
11. concatenate;
12. split;
13. substring;
14. regex extract;
15. regex replace;
16. enum lookup;
17. user-provided lookup table;
18. parse date;
19. format date;
20. timezone conversion;
21. parse decimal;
22. parse currency string;
23. convert major currency units to minor units;
24. fixed unit conversion;
25. arithmetic;
26. boolean normalization;
27. conditional branch;
28. coalesce;
29. nested-object assignment;
30. safe declarative expression.

### FR-TRN-001

Transformations are represented as a typed abstract syntax tree in the contract.

### FR-TRN-002

Arbitrary JavaScript, Python, shell, SQL, or network access is prohibited in V1.

### FR-TRN-003

The safe expression language can reference only the current row, constants, and approved lookup tables.

### FR-TRN-004

Expressions are resource-limited and deterministic.

### FR-TRN-005

No live network call is permitted during normal transformation execution.

### FR-TRN-006

Live currency exchange is excluded. Currency conversion is limited to parsing and user-defined fixed conversion rules.

### FR-TRN-007

One source field may populate multiple targets.

### FR-TRN-008

Multiple source fields may populate one target.

### FR-TRN-009

Lossy transformations are flagged.

### FR-TRN-010

The system shows whether a mapping is reversible, partially reversible, or non-reversible.

## 9.6 Preview

### FR-PRV-001

Users can preview at least:

- first valid rows;
- failing rows;
- outlier rows;
- rows affected by selected mapping;
- rows affected by selected validation.

### FR-PRV-002

Source and target values appear side by side.

### FR-PRV-003

Each target value exposes lineage:

- source field or fields;
- transformation sequence;
- contract rule identifier.

### FR-PRV-004

Preview defaults to 100 rows and allows paging through up to 1,000 sampled rows.

### FR-PRV-005

Users cannot directly edit cell values.

### FR-PRV-006

A correction creates or modifies a reusable rule.

## 9.7 Validation

Supported validations:

- required;
- type;
- enum;
- pattern;
- minimum;
- maximum;
- length;
- uniqueness;
- cross-field condition;
- row predicate;
- allowed null rate;
- date ordering;
- decimal precision;
- prohibited value.

### FR-VAL-001

Rules can be blocking errors or non-blocking warnings.

### FR-VAL-002

Users choose execution behaviour:

- reject invalid rows;
- quarantine invalid rows;
- fail the whole job.

Default is quarantine.

### FR-VAL-003

Financial values use decimal arithmetic, never binary floating-point.

### FR-VAL-004

Error reports identify row, field, rule, raw value where permitted, and safe remediation guidance.

### FR-VAL-005

Sensitive values are masked in reports unless the current user has raw-data permission.

## 9.8 Reconciliation

Supported checks:

- input row count;
- accepted row count;
- rejected row count;
- null count;
- unique count;
- aggregate sum;
- aggregate minimum and maximum;
- hash of selected identifiers;
- percentage tolerance;
- absolute tolerance.

### FR-REC-001

A reconciliation rule may be blocking or informational.

### FR-REC-002

Exceptions require a reason and approval.

### FR-REC-003

Approved exceptions apply only to one contract version and do not silently carry forward.

## 9.9 Test generation

### FR-TST-001

Every publishable contract contains:

- mapping completeness test;
- deterministic rerun test;
- target schema validation;
- golden input/output fixture;
- configured validation tests;
- configured reconciliation tests.

### FR-TST-002

Fixtures derived from production samples are masked or synthesized by default.

### FR-TST-003

Users can add edge-case fixtures.

### FR-TST-004

AI may suggest edge cases, but generated tests require review.

### FR-TST-005

Golden expected output cannot be silently updated.

A change requires an explicit “accept new expected output” action and audit entry.

### FR-TST-006

All blocking tests must pass before publication.

## 9.10 Execution

### FR-EXE-001

Execution occurs in a local worker process.

### FR-EXE-002

CSV, TSV, and NDJSON processing is streaming where possible.

### FR-EXE-003

Execution preserves input row order among accepted rows.

### FR-EXE-004

Every output record includes optional lineage metadata in a separate sidecar file, not inside the business payload by default.

### FR-EXE-005

Jobs are cancellable.

### FR-EXE-006

Failed jobs retain redacted diagnostics and temporary artifacts until the user deletes them or the retention window expires.

### FR-EXE-007

Users can rerun failed rows after changing a draft contract.

### FR-EXE-008

Supported outputs:

- CSV;
- JSON;
- NDJSON.

XLSX output is deferred.

### FR-EXE-009

Each execution generates:

- machine-readable JSON report;
- human-readable HTML report;
- validation summary;
- reconciliation summary;
- input checksum;
- contract checksum;
- output checksum.

### FR-EXE-010

Each execution references an immutable contract version.

Draft execution is allowed for preview and testing, but its output is marked non-production.

## 9.11 Versioning and drift

### FR-VER-001

Drafts are mutable and autosaved.

### FR-VER-002

Published versions are immutable.

### FR-VER-003

Publication uses semantic versioning:

- patch: rule or metadata change with no output-shape change and no new required input;
- minor: backward-compatible optional additions or non-breaking transformation changes;
- major: removed or renamed required fields, changed semantic meaning, incompatible type changes, or breaking output changes.

### FR-VER-004

Morphism recommends version impact; an authorised human confirms it.

### FR-VER-005

A visual diff distinguishes:

- source schema change;
- target schema change;
- mapping change;
- transformation change;
- validation change;
- test change;
- approval change;
- metadata-only change.

### FR-VER-006

Old versions remain executable.

### FR-VER-007

Manual drift detection runs whenever a new source artifact is associated with an adapter.

### FR-VER-008

Likely renames are suggested, not automatically accepted.

### FR-VER-009

Removed mapped fields and changed types are blocking.

### FR-VER-010

New enum values are blocking when the target enum is closed.

### FR-VER-011

Drift creates a new draft and never modifies the published version.

## 9.12 Approvals and permissions

V1 supports two operating modes.

### Personal mode

- no login required;
- one implicit owner;
- self-approval permitted;
- every self-approval is visibly marked.

### Team mode

- local email and password accounts;
- secure session cookies;
- organisation membership;
- roles and approval policy.

Roles:

- **Owner:** all permissions;
- **Admin:** team, provider, and project administration;
- **Mapper:** upload, map, transform, validate, test;
- **Reviewer:** review and approve;
- **Operator:** execute published contracts and export output;
- **Viewer:** read-only access.

### FR-RBAC-001

Permissions are enforced on the server, never only in the UI.

### FR-RBAC-002

Raw-data access is separate from ordinary project read access.

### FR-RBAC-003

AI-provider configuration is limited to owner and admin.

### FR-RBAC-004

Changing an approved mapping invalidates its approval.

### FR-RBAC-005

Rejection requires a reason.

### FR-RBAC-006

Publishing requires:

- all blocking tests passing;
- no unresolved required mappings;
- all blocking validations configured;
- approval policy satisfied.

### FR-RBAC-007

Default team policy requires one reviewer approval.

### FR-RBAC-008

Optional four-eyes policy prevents the mapping author from being the sole approver.

### FR-RBAC-009

Approval may apply to the entire contract. Individual mapping approvals are recorded as evidence but do not independently publish the contract.

## 9.13 Clarification workflow

### FR-CLR-001

Users can create clarification items manually or through AI suggestions.

### FR-CLR-002

Each item includes:

- question;
- reason;
- affected mapping;
- allowed response format;
- context selected by the receiver;
- sensitivity classification.

### FR-CLR-003

V1 exports clarification packets as:

- standalone HTML;
- Markdown;
- JSON.

### FR-CLR-004

The standalone HTML must work without a server and export the completed answers as JSON.

### FR-CLR-005

Imported answers create suggestions, not automatic mapping changes.

### FR-CLR-006

The exact question, context, answer, author label, and timestamp are stored as evidence.

### FR-CLR-007

Externally hosted accountless links are deferred to the hosted product.

## 9.14 Auditability

Audit events are created for:

- login and logout in team mode;
- project creation, archival, restoration, deletion;
- file upload and deletion;
- retention-policy change;
- schema creation and change;
- AI request approval;
- AI response receipt or failure;
- mapping change;
- validation change;
- test change;
- clarification export and import;
- approval and rejection;
- publication;
- execution;
- export;
- permission change;
- provider-key change;
- security-policy change.

### FR-AUD-001

Audit events are append-only.

### FR-AUD-002

Individual audit events cannot be deleted.

### FR-AUD-003

Complete project deletion may remove project audit data after an explicit destructive flow.

### FR-AUD-004

Audit logs exclude raw values by default and use references, hashes, and masked summaries.

### FR-AUD-005

Audit logs are exportable as JSON and CSV.

---

# 10. AI and BYOK specification

## 10.1 Supported provider model

V1 supports:

- OpenAI;
- Anthropic;
- Gemini;
- OpenAI-compatible base URLs.

OpenAI-compatible support covers compatible gateways and local endpoints where the user explicitly configures them.

Provider support is capability-based. A provider must support structured JSON output reliably enough for the requested task. If it cannot, Morphism validates and repairs only syntax, never semantic meaning.

## 10.2 Provider configuration

Configuration fields:

- provider;
- base URL where applicable;
- model;
- API key;
- organisation or project identifier where applicable;
- maximum tokens;
- timeout;
- optional estimated input/output price;
- privacy warning acknowledgement.

Temperature is not exposed in the primary UI. Morphism uses a low deterministic default. Advanced model settings are available behind an “Advanced” section.

## 10.3 API-key storage

- Keys are submitted to the local server over localhost.
- Keys are never returned to or readable by browser JavaScript after submission.
- Keys may be session-only.
- Persistent key storage requires `MORPHISM_MASTER_KEY`.
- Persisted keys use AES-256-GCM envelope encryption.
- If no master key exists, the UI clearly states that keys will not survive restart.
- Environment-variable configuration is supported.
- Audit events never contain key material.
- Logs redact keys and provider headers.

## 10.4 AI tasks in V1

AI may:

1. propose field mappings;
2. identify semantic ambiguity;
3. propose supported transformation operations;
4. generate concise clarification questions;
5. suggest validation rules;
6. suggest edge-case tests;
7. explain a mapping or failure in plain language.

AI may not:

- approve mappings;
- publish contracts;
- execute arbitrary code;
- access local files directly;
- send network requests other than the configured model call;
- transform rows during production execution;
- modify contracts without a user action;
- infer legal or compliance status.

## 10.5 Privacy Preview

Before every AI request, the UI shows:

- provider;
- model;
- endpoint host;
- fields included;
- descriptions included;
- aggregate statistics included;
- sample values included;
- which values are masked;
- estimated tokens;
- approximate cost if pricing is configured;
- retention warning supplied for the provider configuration.

The user can remove any field or sample before sending.

## 10.6 Default AI payload policy

Default policy:

- include names, types, descriptions, and aggregate statistics;
- include up to five masked samples per field;
- exclude fields marked restricted or never shareable;
- exclude detected secrets;
- replace detected personal values with type tokens;
- include raw values only after an explicit per-request opt-in.

Example:

```json
{
  "field": "phone_number",
  "type": "string",
  "pattern": "INDIAN_PHONE_NUMBER",
  "samples": ["<PHONE>", "<PHONE>"],
  "nullRate": 0.04
}
```

## 10.7 Structured response

Every model response must validate against a strict schema.

Unsupported operations, missing fields, invalid targets, malformed expressions, or inconsistent types are rejected before display.

## 10.8 Confidence

Morphism calculates combined confidence from:

- normalized name similarity;
- type compatibility;
- description similarity;
- pattern compatibility;
- value-domain compatibility;
- mapping memory;
- model proposal;
- ambiguity penalties;
- validation contradictions.

Model self-confidence cannot exceed 20% of the combined score.

## 10.9 Failure behaviour

- Manual mode remains available.
- No automatic provider fallback.
- Users may retry with another provider manually.
- Failed requests show a redacted diagnostic.
- Prompt and response storage is opt-in per organisation.
- When stored, sensitive content is masked.
- AI history can be deleted independently of contract history, while audit events preserve that a call occurred.

## 10.10 Reproducibility

Stored AI provenance includes:

- provider;
- model;
- endpoint host;
- prompt-template version;
- context fingerprint;
- response fingerprint;
- timestamp;
- user;
- accepted and rejected proposal identifiers.

Replaying an AI call is best-effort and is not treated as deterministic.

---

# 11. Portable contract specification

## 11.1 Format

- Human-authored format: YAML.
- Canonical internal format: JSON.
- Formal validation: JSON Schema.
- Specification identifier: `morphism.contract.v1`.
- Contract specification versioning is independent of application versioning.

## 11.2 Authority

The contract is authoritative.

Generated TypeScript is a compiled artifact. It may be regenerated at any time from the contract.

## 11.3 Required contract sections

```yaml
spec: morphism.contract.v1
metadata:
source:
target:
mappings:
validations:
reconciliation:
tests:
approvals:
compatibility:
provenance:
```

## 11.4 Example

```yaml
spec: morphism.contract.v1

metadata:
  name: acme-supplier-catalogue
  version: 1.0.0
  status: published
  description: Maps Acme supplier exports into the canonical marketplace product schema.

source:
  format: xlsx
  sheet: Products
  fingerprint: sha256:SOURCE_FINGERPRINT
  fields:
    item_code:
      type: string
      required: true
    product_name:
      type: string
    mrp:
      type: string
      semantic_hint: currency_amount
    stock_status:
      type: string
      observed_values: [IN_STOCK, OUT, LOW]
    weight:
      type: decimal
    weight_unit:
      type: string

target:
  schema_ref: ./marketplace-product.schema.json
  fingerprint: sha256:TARGET_FINGERPRINT

mappings:
  - id: map_sku
    target: product.sku
    sources: [item_code]
    transform:
      op: trim
      input:
        op: field
        name: item_code
    status: approved
    reversible: true

  - id: map_title
    target: product.title
    sources: [product_name]
    transform:
      op: trim
      input:
        op: field
        name: product_name
    status: approved
    reversible: true

  - id: map_list_price
    target: pricing.listPriceMinor
    sources: [mrp]
    transform:
      op: currency_to_minor
      input:
        op: field
        name: mrp
      currency: INR
    assumptions:
      - id: assumption_mrp
        text: mrp is the undiscounted list price and includes applicable tax
        evidence_ref: clarification_014
    status: approved
    reversible: partial

  - id: map_availability
    target: inventory.availability
    sources: [stock_status]
    transform:
      op: lookup
      input:
        op: field
        name: stock_status
      table:
        IN_STOCK: AVAILABLE
        LOW: LOW_STOCK
        OUT: UNAVAILABLE
      on_missing: reject
    status: approved
    reversible: partial

  - id: map_weight_grams
    target: shipping.weightGrams
    sources: [weight, weight_unit]
    transform:
      op: unit_convert
      value:
        op: field
        name: weight
      unit:
        op: field
        name: weight_unit
      to: g
    status: approved
    reversible: true

validations:
  - id: val_sku_required
    target: product.sku
    rule:
      op: required
    severity: error

  - id: val_price_positive
    target: pricing.listPriceMinor
    rule:
      op: minimum
      value: 0
    severity: error

reconciliation:
  - id: rec_row_count
    op: row_count
    expectation: input_equals_accepted_plus_rejected
    severity: error

tests:
  fixtures:
    - input: ./fixtures/catalogue-edge-cases.input.json
      expected: ./fixtures/catalogue-edge-cases.expected.json
  requirements:
    deterministic_rerun: true
    mapping_completeness: true

approvals:
  policy: one_reviewer
  records:
    - actor: reviewer@example.local
      role: reviewer
      decision: approved
      timestamp: 2026-07-10T10:00:00Z

compatibility:
  recommended_change: major
  confirmed_change: major

provenance:
  generated_by: morphism
  application_version: 0.1.0
  ai:
    suggestions_used: true
    calls:
      - provider: configured-provider
        model: configured-model
        prompt_template: mapping-v1
        context_fingerprint: sha256:CONTEXT
        response_fingerprint: sha256:RESPONSE
```

## 11.5 Contract guarantees

A valid published contract must:

- reference valid source and target profiles;
- resolve all required targets;
- use only supported deterministic operations;
- pass all blocking tests;
- satisfy approval policy;
- contain no unresolved blocking clarification;
- be immutable after publication;
- compile to a standalone adapter.

---

# 12. Generated adapter bundle

Export structure:

```text
acme-supplier-catalogue/
├── README.md
├── contract.yaml
├── contract.json
├── contract.schema.json
├── package.json
├── tsconfig.json
├── src/
│   ├── adapter.ts
│   ├── runner.ts
│   └── types.ts
├── fixtures/
│   ├── sample.input.json
│   ├── sample.expected.json
│   └── edge-cases.input.json
├── tests/
│   └── adapter.test.ts
├── reports/
│   ├── latest-validation.json
│   └── latest-validation.html
├── provenance/
│   ├── checksums.json
│   └── ai-provenance.json
└── .github/
    └── workflows/
        └── test-adapter.yml
```

## 12.1 Generated runtime

- TypeScript;
- Node-compatible;
- no Morphism server required;
- no model provider required;
- no network access required;
- uses the same deterministic runtime package as the application;
- includes CLI commands for run and validate.

## 12.2 Test framework

Generated TypeScript adapters use Vitest.

## 12.3 Git readiness

The exported bundle includes:

- deterministic lockfile guidance;
- README with assumptions;
- source and target fingerprints;
- instructions to run tests;
- instructions to process a file;
- expected exit codes;
- CI workflow.

---

# 13. Architecture

## 13.1 Architectural style

Morphism is a TypeScript monorepo with a framework-independent core.

Primary applications:

- `apps/web`: Next.js web interface;
- `apps/api`: Fastify API;
- `apps/worker`: local job worker;
- `apps/cli`: command-line interface.

Core packages:

- `packages/contract`;
- `packages/schema`;
- `packages/parsers`;
- `packages/profiler`;
- `packages/matcher`;
- `packages/transform`;
- `packages/validation`;
- `packages/reconciliation`;
- `packages/compiler`;
- `packages/provider-sdk`;
- `packages/security`;
- `packages/audit`;
- `packages/ui`.

## 13.2 Repository structure

```text
morphism/
├── apps/
│   ├── web/
│   ├── api/
│   ├── worker/
│   └── cli/
├── packages/
│   ├── contract/
│   ├── schema/
│   ├── parsers/
│   ├── profiler/
│   ├── matcher/
│   ├── transform/
│   ├── validation/
│   ├── reconciliation/
│   ├── compiler/
│   ├── provider-sdk/
│   ├── security/
│   ├── audit/
│   └── ui/
├── examples/
│   ├── supplier-catalogue/
│   ├── customer-accounts/
│   └── shipment-manifest/
├── docs/
│   ├── architecture/
│   ├── adr/
│   ├── threat-model/
│   ├── contract-spec/
│   └── design/
├── fixtures/
├── scripts/
└── package.json
```

## 13.3 Runtime diagram

```mermaid
flowchart LR
    U[User Browser] -->|localhost HTTPS/HTTP| W[Web App]
    W -->|Authenticated API| A[Local API]
    A --> DB[(SQLite Metadata)]
    A --> FS[(Encrypted/Temporary File Store)]
    A --> Q[(SQLite Job Queue)]
    Q --> WK[Worker Process]
    WK --> CORE[Deterministic Core]
    CORE --> FS
    A -->|Approved minimized context| P[Configured AI Provider]
    CLI[CLI] --> CORE
    CLI --> DB
```

## 13.4 Stack decisions

- Language: TypeScript end-to-end.
- Package manager: pnpm.
- Monorepo orchestration: Turborepo.
- Web: Next.js App Router.
- API: Fastify with schema-first validation and generated OpenAPI.
- Database: SQLite.
- ORM/query layer: Drizzle.
- Worker queue: SQLite-backed persistent queue.
- No Redis.
- UI: React, Tailwind CSS, shadcn/ui, Radix primitives.
- Magic UI: marketing and onboarding surfaces only.
- Table and virtualization: TanStack Table and TanStack Virtual.
- Schema/code editor: Monaco.
- Mapping connection rendering: custom SVG layer over virtualized lists.
- Charts: lightweight accessible charts only where required.
- Testing: Vitest, Playwright, fast-check.
- Validation: Zod or JSON Schema at application boundaries; contract specification validated through JSON Schema.
- Build target: Node.js active LTS at implementation time.
- Supported operating systems: macOS, Linux, Windows.

## 13.5 One-command development

Required commands:

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts:

- web;
- API;
- worker;
- local database migrations;
- seed data when the database is empty.

Docker is optional.

A production-like local deployment is available through Docker Compose but is not required for development.

## 13.6 Job architecture

A persistent SQLite job table stores:

- job identifier;
- type;
- status;
- payload reference;
- progress;
- cancellation request;
- timestamps;
- redacted error;
- trace identifier.

Only one heavy transformation job runs concurrently by default. The queue may hold additional jobs.

## 13.7 Storage model

Default directories:

```text
.morphism/
├── morphism.db
├── temp/
├── retained/
├── exports/
└── logs/
```

Default behaviour:

- raw uploads go to `temp/`;
- temp artifacts are removed after job completion or 24 hours;
- retained files require explicit opt-in;
- retained files require encryption;
- exports remain until deleted by the user;
- logs are redacted.

## 13.8 Hosted readiness

The architecture includes interfaces for:

- blob storage;
- job queue;
- tenancy;
- auth;
- notifications;
- secrets;
- audit sink.

V1 ships local implementations only. Hosted readiness must not compromise the simplicity of local execution.

---

# 14. Data model

The exact physical schema may evolve, but the following entities are required.

## 14.1 Core tables

### organisations

- id;
- name;
- mode;
- policy_json;
- created_at;
- updated_at.

### users

- id;
- email;
- password_hash where team mode is enabled;
- display_name;
- status;
- created_at.

### memberships

- organisation_id;
- user_id;
- role;
- raw_data_access;
- created_at.

### projects

- id;
- organisation_id;
- name;
- description;
- partner_name;
- status;
- created_by;
- created_at;
- updated_at;
- archived_at.

### adapters

- id;
- project_id;
- name;
- description;
- active_draft_version_id;
- latest_published_version_id;
- created_at;
- updated_at.

### source_artifacts

- id;
- adapter_id;
- filename;
- format;
- checksum;
- size_bytes;
- row_count;
- field_count;
- selected_sheet;
- retention_mode;
- encrypted_path;
- profile_json;
- created_by;
- created_at;
- expires_at.

### target_schemas

- id;
- organisation_id;
- name;
- version;
- schema_json;
- checksum;
- created_by;
- created_at.

### contract_versions

- id;
- adapter_id;
- semantic_version;
- status;
- contract_json;
- checksum;
- source_artifact_id;
- target_schema_id;
- created_by;
- created_at;
- published_at.

### clarification_items

- id;
- contract_version_id;
- mapping_rule_id;
- question;
- context_json;
- response_schema_json;
- answer_json;
- status;
- created_by;
- answered_by_label;
- created_at;
- answered_at.

### approvals

- id;
- contract_version_id;
- actor_id;
- decision;
- comment;
- contract_checksum;
- created_at.

### executions

- id;
- contract_version_id;
- source_artifact_id;
- status;
- input_checksum;
- output_checksum;
- accepted_rows;
- rejected_rows;
- report_path;
- output_path;
- started_at;
- completed_at;
- trace_id.

### audit_events

- id;
- organisation_id;
- project_id;
- actor_id;
- event_type;
- entity_type;
- entity_id;
- metadata_json;
- previous_hash;
- event_hash;
- created_at.

### ai_provider_configs

- id;
- organisation_id;
- provider;
- model;
- endpoint;
- encrypted_secret;
- privacy_config_json;
- created_at;
- updated_at.

### ai_calls

- id;
- organisation_id;
- project_id;
- provider_config_id;
- task;
- prompt_template_version;
- context_fingerprint;
- response_fingerprint;
- token_estimate;
- cost_estimate;
- status;
- created_by;
- created_at.

## 14.2 Audit-chain integrity

Audit events include the previous event hash and current event hash to expose tampering. This is not presented as legally immutable storage, but it makes accidental or manual modification detectable.

---

# 15. Security and privacy requirements

## 15.1 Security posture

Morphism processes potentially sensitive business data. The V1 must be designed as a secure local application, even though it is not marketed as compliance-certified.

Security architecture is influenced by:

- SOC 2 principles;
- GDPR data minimisation;
- ISO 27001 control thinking;
- OWASP Application Security Verification Standard;
- OWASP Top 10.

No certification or legal compliance claim is made.

## 15.2 Core promises

1. Raw data does not leave the machine except when the user explicitly includes it in an approved AI request.
2. Telemetry is disabled by default.
3. Open-source mode contains no third-party analytics.
4. Crash reporting is opt-in.
5. API keys never appear in client-side application state after submission.
6. Raw values never appear in ordinary logs.
7. Model responses are untrusted input.
8. Generated arbitrary code is never executed because V1 does not generate or permit arbitrary executable transformations.
9. Every external AI request is reviewable.

## 15.3 Threat model requirements

The repository must include a threat model covering:

- malicious uploaded files;
- formula injection;
- parser denial of service;
- decompression bombs;
- path traversal;
- stored cross-site scripting through field names or values;
- prompt injection in source fields;
- provider-key theft;
- SSRF through custom provider endpoints;
- privilege escalation;
- audit tampering;
- local file disclosure;
- malicious model responses;
- unsafe generated expressions;
- data remanence;
- CSRF;
- session theft;
- supply-chain compromise.

## 15.4 File safety

- `.xlsm` rejected.
- Macros never executed.
- ZIP uploads rejected.
- MIME and extension must both be validated.
- Parser limits apply to rows, fields, cell length, nesting depth, and total bytes.
- CSV formula injection is neutralised in spreadsheet-compatible exports by prefixing dangerous cells.
- JSON nesting depth is capped.
- Individual cell size is capped at 1 MB.
- File names are normalised and never used directly as storage paths.
- Temporary paths use generated identifiers.

## 15.5 Secret and sensitive-data detection

Before AI transmission, Morphism scans context for:

- API keys;
- access tokens;
- private keys;
- passwords;
- connection strings;
- email addresses;
- phone numbers;
- payment-card-like values;
- government-identifier-like values;
- bank-account-like values;
- names and addresses where detectable.

Detected secrets block transmission.

Detected personal or financial values are masked by default and require explicit override.

## 15.6 Encryption

Persisted retained files and provider secrets use AES-256-GCM.

The local master key is supplied through `MORPHISM_MASTER_KEY`.

If absent:

- provider keys are session-only;
- raw-file retention is disabled;
- UI displays a persistent “ephemeral security mode” indicator.

## 15.7 Authentication

Personal mode does not require login.

Team mode:

- local email/password;
- Argon2id password hashing;
- secure, HTTP-only, same-site cookies;
- CSRF protection;
- rate limiting;
- password minimum policy;
- no email-based password reset in local V1;
- owner can reset a local account through a CLI administrative command.

## 15.8 OpenAI-compatible endpoint risk

Local mode allows custom endpoints after explicit confirmation.

The UI shows the exact host and warns that data will be sent there.

Hosted mode must use endpoint allowlists and network egress controls; this is deferred.

## 15.9 Data deletion

Users can:

- delete raw source artifacts;
- delete generated outputs;
- delete AI request history;
- delete a project;
- reset the full local instance.

A cleanup report lists:

- deleted database records;
- deleted files;
- files that could not be deleted;
- remaining audit references;
- timestamps.

The product does not claim forensic secure erasure on SSDs.

## 15.10 Security documentation

Required repository files:

- `SECURITY.md`;
- threat model;
- secure deployment guide;
- vulnerability disclosure instructions;
- data-flow diagram;
- security ADRs for key storage, file handling, expression execution, and AI context.

---

# 16. User experience and design specification

## 16.1 Design intent

The product should feel like serious infrastructure with the clarity of a modern developer tool.

It should be:

- precise;
- calm;
- dense without feeling cramped;
- technical without being hostile;
- visibly privacy-aware;
- opinionated;
- non-generic.

It should not resemble:

- a neon AI chatbot;
- a generic admin dashboard;
- a spreadsheet clone;
- a no-code automation canvas filled with decorative nodes;
- a landing page covered in gradients and glowing blobs.

## 16.2 Visual direction

- Light-first design with a fully designed dark mode.
- Warm neutral canvas.
- Graphite text and panels.
- One strong electric accent used sparingly.
- Status colours reserved for confidence and validation.
- Monospaced type for schemas, values, checksums, and transformations.
- Humanist sans-serif for navigation and explanations.
- Subtle borders, layered surfaces, and minimal shadows.
- Motion only when it communicates state.

Recommended typography:

- Geist Sans;
- Geist Mono.

## 16.3 Component policy

- shadcn/ui and Radix provide accessible foundations.
- Components are heavily customised to form a distinct design system.
- Magic UI is limited to:
  - landing hero;
  - sample-project onboarding;
  - completion moments;
  - empty-state illustration or subtle background motion.
- Magic UI is not used in dense mapping, validation, security, or audit screens.

## 16.4 Primary navigation

Left application rail:

1. Projects
2. Target schemas
3. Mapping memory
4. Executions
5. Audit
6. Settings

Project navigation:

1. Overview
2. Adapters
3. Activity

Adapter navigation:

1. Source
2. Target
3. Mapping
4. Validate
5. Tests
6. Versions
7. Executions

## 16.5 Page inventory

### UX-01: Local landing and quick start

Contains:

- concise product statement;
- “Create first adapter”;
- “Try sample project”;
- local privacy guarantee;
- mode indicator;
- open-source notice.

No account wall in personal mode.

### UX-02: Project dashboard

Shows:

- projects;
- adapter status;
- latest published version;
- mapping coverage;
- unresolved items;
- last execution;
- drift warning.

### UX-03: New adapter flow

A five-step guided flow:

1. Upload source.
2. Profile source.
3. Define target.
4. Generate initial mapping.
5. Enter Mapping Studio.

No organisation questionnaire or connector wizard.

### UX-04: Source Profile

Key sections:

- file summary;
- detected fields;
- data quality;
- privacy classification;
- representative rows;
- malformed rows;
- retention setting.

A persistent badge shows:

- Local only;
- Retained encrypted;
- Temporary;
- External AI context pending.

### UX-05: Target Schema Builder

Supports:

- upload;
- paste;
- sample inference;
- visual editing;
- raw JSON Schema editor.

Visual and raw modes stay synchronized.

### UX-06: Mapping Studio

This is the signature surface.

Layout:

- top coverage rail;
- left virtualized source-field list;
- central mapping lane;
- right virtualized target-field list;
- bottom preview and issue drawer;
- contextual inspector.

Top coverage rail includes:

- mapped targets;
- unresolved required fields;
- clarification count;
- validation risks;
- test status.

Source and target fields display:

- name;
- type;
- sample summary;
- privacy classification;
- status.

Connection cards display:

- transformation summary;
- confidence;
- warning;
- approval state.

Visible SVG connectors show selected relationships without becoming the sole interaction mechanism.

Keyboard and search support are first-class.

### UX-07: Privacy Preview

Appears before AI actions.

Displays the exact outbound payload in readable and raw forms.

Users can remove context before sending.

### UX-08: Clarification Queue

Displays unresolved business questions grouped by affected mapping.

Actions:

- answer;
- assign internally;
- export packet;
- import answers;
- mark intentionally unresolved where non-blocking.

### UX-09: Validation and Reconciliation

Shows:

- blocking errors;
- warnings;
- failure distribution;
- affected rows;
- reconciliation checks;
- side-by-side preview;
- configuration inspector.

### UX-10: Test Bench

Displays:

- fixture list;
- generated cases;
- pass/fail status;
- expected versus actual diff;
- deterministic rerun check;
- “accept new expected output” guarded action.

### UX-11: Review and Publish

A focused review page containing:

- contract summary;
- change diff;
- assumptions;
- test result;
- reconciliation result;
- approvals;
- recommended semantic version;
- publish action.

### UX-12: Execution Detail

Displays:

- progress;
- accepted/rejected rows;
- validation summary;
- output download;
- report download;
- checksums;
- contract version;
- cancellation;
- trace ID.

### UX-13: Versions and Diff

Shows immutable versions and drafts.

Diff filters:

- mappings;
- schemas;
- transformations;
- validation;
- tests;
- metadata.

### UX-14: AI Provider Settings

Shows:

- provider;
- endpoint;
- model;
- secret status;
- connection test;
- privacy policy;
- token and cost estimate configuration;
- session-only versus encrypted persistence.

### UX-15: Privacy Console

Shows:

- retained raw files;
- external AI calls;
- fields sent;
- masking status;
- active provider;
- data deletion controls;
- security mode;
- logs and telemetry state.

### UX-16: Team and roles

Available only in team mode.

Includes:

- users;
- roles;
- raw-data access;
- four-eyes policy;
- approval policy.

### UX-17: Audit timeline

Chronological, filterable audit stream with export.

## 16.6 Interaction requirements

- Autosave drafts.
- Undo and redo mapping edits.
- Command palette.
- Keyboard shortcuts.
- Resizable panels.
- Virtualized lists for large schemas.
- No colour-only status signals.
- Tooltips never contain critical information unavailable elsewhere.
- Reduced-motion preferences respected.
- Minimum accessibility target: WCAG 2.2 AA.
- Basic mobile readability only; authoring is desktop-first.
- Tablet is supported for review, not full mapping.

## 16.7 Loading and empty states

Every major page requires:

- loading state;
- empty state;
- error state;
- partial-data state;
- permission-denied state;
- no-AI-provider state;
- privacy-blocked state;
- large-file rejection state.

Empty states should offer sample data or one direct next action.

---

# 17. API requirements

The web application communicates with the local API. Server actions may be used only for web-specific convenience and must not contain core domain logic.

## 17.1 API principles

- versioned `/api/v1`;
- JSON request and response bodies;
- generated OpenAPI document;
- schema validation at every boundary;
- opaque identifiers;
- consistent error envelope;
- trace ID on unexpected errors;
- pagination for lists;
- idempotency key for execution requests.

## 17.2 Representative endpoints

```text
POST   /api/v1/projects
GET    /api/v1/projects
POST   /api/v1/projects/:projectId/adapters
POST   /api/v1/adapters/:adapterId/sources
POST   /api/v1/adapters/:adapterId/target-schema
POST   /api/v1/adapters/:adapterId/profile
POST   /api/v1/adapters/:adapterId/suggestions/heuristic
POST   /api/v1/adapters/:adapterId/suggestions/ai/preview
POST   /api/v1/adapters/:adapterId/suggestions/ai/run
PATCH  /api/v1/contracts/:contractId
POST   /api/v1/contracts/:contractId/validate
POST   /api/v1/contracts/:contractId/test
POST   /api/v1/contracts/:contractId/request-approval
POST   /api/v1/contracts/:contractId/approve
POST   /api/v1/contracts/:contractId/publish
POST   /api/v1/contracts/:contractId/execute
GET    /api/v1/executions/:executionId
POST   /api/v1/contracts/:contractId/export
POST   /api/v1/contracts/:contractId/drift
GET    /api/v1/audit
```

## 17.3 Error envelope

```json
{
  "error": {
    "code": "MAPPING_REQUIRED_TARGET_UNRESOLVED",
    "message": "Three required target fields are unresolved.",
    "details": {
      "fields": ["pricing.listPriceMinor"]
    },
    "traceId": "trc_..."
  }
}
```

User-facing messages must not expose:

- stack traces;
- API keys;
- raw provider responses;
- local file paths;
- database statements;
- sensitive row values without permission.

---

# 18. CLI specification

The CLI shares the same core packages and contract specification.

Required commands:

```bash
morphism init
morphism profile <file>
morphism validate <file> --contract <contract.yaml>
morphism run <file> --contract <contract.yaml> --out <path>
morphism compile <contract.yaml> --target typescript
morphism diff <old-file> <new-file> --contract <contract.yaml>
morphism test <contract.yaml>
morphism doctor
```

CLI requirements:

- JSON output mode;
- human-readable output mode;
- deterministic exit codes;
- no AI use unless explicitly requested;
- provider configuration through environment variables;
- safe redaction;
- cross-platform paths;
- CI suitability.

---

# 19. Non-functional requirements

## 19.1 Performance

On a modern 16 GB laptop:

- 100,000-row, 50-column CSV profile completes within 10 seconds.
- 100,000-row deterministic transformation completes within 30 seconds for ordinary rules.
- UI remains responsive during processing.
- Mapping Studio supports 500 source and 500 target fields.
- Memory use remains below 1.5 GB for the benchmark dataset.
- AI request preparation completes within 3 seconds, excluding provider latency.
- Local API ordinary interactions respond within 300 ms at p95, excluding jobs.

## 19.2 Reliability

- Draft autosave loss window under 5 seconds.
- Interrupted jobs recover to failed or cancelled state after restart.
- Published contracts remain executable after application upgrade through contract migration or compatibility runtime.
- Database migrations are transactional.
- Export checksums are verified before completion.

## 19.3 Determinism

Determinism is semantic rather than byte-for-byte for JSON property order.

Given:

- same contract version;
- same input bytes;
- same runtime major version;
- same locale and timezone configuration;

the output records, accepted/rejected classification, validation result, and reconciliation result must match.

## 19.4 Accessibility

- WCAG 2.2 AA target.
- Complete keyboard operation for mapping, review, and provider settings.
- Screen-reader labels for connectors and status.
- Focus visible.
- Contrast compliant.
- Reduced motion respected.

## 19.5 Browser support

Primary:

- latest stable Chrome;
- latest stable Firefox;
- latest stable Safari;
- latest stable Edge.

Authoring is desktop-first.

## 19.6 Maintainability

- Core domain packages have no web-framework dependencies.
- Every public package has typed APIs.
- Architectural decisions use ADRs.
- Contract migrations have fixtures.
- New transformation operations require:
  - schema definition;
  - runtime implementation;
  - compiler support;
  - unit tests;
  - property tests where applicable;
  - documentation;
  - UI representation.

## 19.7 Observability

Local observability includes:

- structured redacted logs;
- job progress;
- trace IDs;
- health endpoint;
- support-bundle export;
- no external telemetry by default.

Support bundles must redact data and secrets.

---

# 20. Testing strategy

## 20.1 Required layers

1. Unit tests.
2. Property-based tests.
3. Parser fuzz tests.
4. Integration tests.
5. API contract tests.
6. Component tests.
7. End-to-end tests.
8. Security regression tests.
9. Accessibility tests.
10. Visual regression tests.
11. Performance benchmarks.
12. Generated-adapter compilation tests.

## 20.2 Coverage targets

- transformation, validation, contract, and compiler packages: 90% branch coverage;
- parsers and profiler: 85% branch coverage;
- API domain logic: 85% branch coverage;
- UI application: 75% branch coverage;
- overall repository: 80% branch coverage.

Coverage does not replace scenario testing.

## 20.3 Model-provider testing

CI uses mocked provider responses.

CI never requires paid model calls.

Optional live provider smoke tests run manually with BYOK secrets.

## 20.4 Property-based tests

Required for:

- deterministic transformations;
- date parsing;
- currency parsing;
- unit conversion;
- enum lookup;
- null handling;
- contract serialization;
- compile-versus-runtime equivalence.

## 20.5 Security fixtures

Tests include:

- CSV formula injection;
- malicious HTML in field names;
- path traversal filenames;
- oversized cells;
- deep JSON nesting;
- duplicate headers;
- malformed CSV;
- XLSM rejection;
- provider response injection;
- secret detection;
- raw-data permission checks;
- CSRF;
- role escalation;
- custom endpoint confirmation;
- audit-chain tampering detection.

## 20.6 End-to-end browsers

CI:

- Chromium;
- Firefox.

Safari:

- manual pre-release test on macOS;
- core and CLI run in macOS CI.

Core and CLI also run on Windows CI.

## 20.7 Merge blockers

A merge is blocked by:

- type errors;
- lint failures;
- unit or integration failures;
- changed contract golden fixtures without explicit review;
- coverage regression below threshold;
- generated adapter failing compilation;
- critical accessibility violations on key flows;
- security regression;
- benchmark regression above 20% without approved explanation.

## 20.8 Requirement traceability

Every functional requirement must map to at least one automated or manual acceptance test.

Acceptance tests use Given/When/Then format.

---

# 21. Canonical acceptance scenario

## 21.1 Dataset

**Source:** `supplier_catalogue_v1.xlsx`

- 20,000 rows;
- 38 columns;
- one selected sheet named `Products`;
- mixed date format;
- currency strings;
- enum mismatches;
- weight units;
- optional values;
- invalid rows;
- duplicate barcodes;
- malformed numeric cells.

**Target:** `marketplace-product.schema.json`

- nested object;
- 31 target fields;
- 26 required mappings;
- closed enums;
- decimal and integer constraints;
- five deliberately ambiguous fields.

## 21.2 Deliberate ambiguity

1. `price` could mean list or current selling price.
2. `stock` could mean quantity or availability status.
3. `weight` lacks a unit on some rows.
4. `category_code` may represent supplier or marketplace taxonomy.
5. `tax_rate` may be a percentage or decimal fraction.

## 21.3 Required transformations

- rename SKU;
- trim values;
- parse Indian-formatted currency;
- convert rupees to paise;
- parse `DD/MM/YYYY`;
- convert kilograms to grams;
- map stock enums;
- map category lookup table;
- coalesce product title fields;
- construct nested target object;
- quarantine invalid rows.

## 21.4 Invalid rows

Dataset contains:

- missing SKU;
- negative price;
- impossible date;
- duplicate barcode;
- unknown stock status;
- malformed weight.

## 21.5 Drift dataset

**Source:** `supplier_catalogue_v2.xlsx`

Changes:

- `item_code` renamed to `product_code`;
- `BACKORDER` added to stock status;
- `tax_rate` removed;
- `country_of_origin` added;
- `weight` changes from decimal to string with embedded unit;
- null rate for barcode rises sharply.

## 21.6 Acceptance criteria

### AC-001 Fresh start

**Given** a fresh clone and supported Node environment  
**When** the user runs `pnpm install` and `pnpm dev`  
**Then** the web app, API, worker, migrations, and sample data start without Docker.

### AC-002 First local project

**Given** personal mode  
**When** the user creates a project and uploads the canonical XLSX  
**Then** no account creation is required.

### AC-003 Profiling

**Given** the canonical dataset  
**When** profiling runs  
**Then** it completes within 10 seconds on the benchmark machine and identifies the expected fields, types, invalid values, and likely sensitive fields.

### AC-004 Target import

**Given** the target JSON Schema  
**When** the user imports it  
**Then** all supported nested fields, required constraints, enums, descriptions, and examples appear correctly.

### AC-005 Deterministic suggestions

**Given** no AI provider  
**When** the user generates suggestions  
**Then** exact, alias, type-compatible, and pattern-compatible mappings are proposed, while all five deliberate ambiguities remain unresolved or require review.

### AC-006 AI privacy preview

**Given** a configured provider  
**When** the user requests AI suggestions  
**Then** Privacy Preview shows the exact outbound context and excludes detected secrets and restricted fields.

### AC-007 AI structured suggestions

**Given** a mocked valid provider response  
**When** suggestions return  
**Then** unsupported operations are rejected and accepted proposals appear with evidence and combined confidence.

### AC-008 No automatic semantic approval

**Given** AI proposes a mapping for `price`  
**When** semantic ambiguity remains  
**Then** the system does not approve or publish the mapping automatically.

### AC-009 Mapping completion

**Given** the user resolves the five ambiguity items  
**When** all required target fields are mapped  
**Then** mapping coverage reaches 100% for required targets.

### AC-010 Preview

**Given** completed mappings  
**When** the user opens Preview  
**Then** source, target, lineage, outliers, and failing rows are visible side by side.

### AC-011 Validation

**Given** invalid canonical rows  
**When** validation runs  
**Then** missing SKU, negative price, impossible date, duplicate barcode, unknown enum, and malformed weight are correctly identified.

### AC-012 Quarantine

**Given** default failure policy  
**When** full execution runs  
**Then** valid rows are output and invalid rows are quarantined with a machine-readable error report.

### AC-013 Reconciliation

**Given** the completed execution  
**When** reconciliation runs  
**Then** input count equals accepted plus rejected and configured monetary aggregates match within zero tolerance.

### AC-014 Tests

**Given** the draft contract  
**When** tests run  
**Then** mapping completeness, target schema, validation, reconciliation, golden fixtures, and deterministic rerun pass.

### AC-015 Approval

**Given** team mode and a one-reviewer policy  
**When** a mapper requests approval  
**Then** a reviewer can approve and the mapper cannot publish before approval.

### AC-016 Personal-mode self-approval

**Given** personal mode  
**When** the owner self-approves  
**Then** publication is allowed and visibly marked as self-approved.

### AC-017 Publication

**Given** all blocking checks pass  
**When** the user publishes version 1.0.0  
**Then** the version becomes immutable and receives a checksum.

### AC-018 Export

**Given** published version 1.0.0  
**When** the user exports the adapter  
**Then** the complete bundle structure is produced.

### AC-019 Independent execution

**Given** the exported TypeScript bundle  
**When** it is installed and run outside the web application  
**Then** its semantic output and validation report match Morphism’s internal runtime.

### AC-020 Drift

**Given** `supplier_catalogue_v2.xlsx`  
**When** drift detection runs  
**Then** the rename, enum addition, removed field, added field, changed weight representation, and barcode null-rate shift are reported.

### AC-021 Published-version safety

**Given** detected drift  
**When** a new draft is created  
**Then** version 1.0.0 remains unchanged and executable.

### AC-022 Clarification packet

**Given** unresolved questions  
**When** the user exports a standalone HTML packet  
**Then** the file opens without a server, accepts answers, and exports valid response JSON.

### AC-023 Audit

**Given** the complete scenario  
**When** the user opens Audit  
**Then** uploads, AI approvals, mapping changes, test runs, approvals, publication, execution, export, and drift actions are present.

### AC-024 Privacy

**Given** default privacy settings  
**When** network traffic is inspected  
**Then** raw source files are never transmitted externally and only approved AI payloads leave localhost.

### AC-025 Manual mode

**Given** no API key and no network  
**When** the full scenario is completed manually  
**Then** parsing, mapping, transformation, validation, tests, publication, execution, and export still work.

### AC-026 Visual quality

The product is considered visually ready when:

- every V1 page has designed loading, empty, error, and populated states;
- Mapping Studio is distinctive and usable at 100+ fields;
- no page appears to be an unmodified shadcn template;
- both themes are complete;
- keyboard navigation works;
- there are no obvious layout shifts or placeholder panels;
- the sample scenario can be demonstrated end to end without developer intervention.

---

# 22. Implementation plan

The implementation is milestone-based. Product decisions may not be changed by an implementation agent without an ADR and explicit owner approval.

## Milestone 0: Foundation

Deliver:

- monorepo;
- development scripts;
- CI;
- design tokens;
- base shell;
- database migrations;
- local health checks;
- documentation skeleton;
- ADR template;
- threat-model skeleton.

Exit criteria:

- one-command startup;
- cross-platform core test;
- designed landing and empty dashboard.

## Milestone 1: Contract and deterministic core

Deliver:

- contract JSON Schema;
- contract parser;
- typed transformation AST;
- transformation runtime;
- validation runtime;
- reconciliation runtime;
- deterministic tests;
- CLI skeleton.

Exit criteria:

- hand-written canonical contract runs against JSON input;
- property tests pass;
- contract export round-trips.

## Milestone 2: Parsing and profiling

Deliver:

- CSV;
- TSV;
- XLSX;
- JSON;
- NDJSON;
- streaming;
- profile engine;
- sampling;
- privacy classification;
- secret detection;
- file safety controls.

Exit criteria:

- canonical source profile generated;
- benchmark target met;
- malicious fixtures handled safely.

## Milestone 3: Projects, source, and target UI

Deliver:

- local project persistence;
- source upload;
- profile screen;
- target JSON Schema import;
- sample JSON inference;
- visual target builder;
- retention controls.

Exit criteria:

- user can create an adapter through target definition.

## Milestone 4: Mapping Studio and deterministic suggestions

Deliver:

- mapping UI;
- virtualized fields;
- connector layer;
- heuristic matcher;
- transformation editor;
- mapping states;
- undo/redo;
- mapping memory.

Exit criteria:

- canonical dataset can be mapped manually without AI.

## Milestone 5: BYOK AI control plane

Deliver:

- provider abstraction;
- encrypted/session key storage;
- OpenAI;
- Anthropic;
- Gemini;
- OpenAI-compatible;
- Privacy Preview;
- structured response validation;
- AI provenance;
- cost estimate.

Exit criteria:

- mocked AI suggestions improve mapping workflow without exposing raw data by default.

## Milestone 6: Preview, validation, reconciliation, and tests

Deliver:

- side-by-side preview;
- lineage;
- validation builder;
- reconciliation builder;
- quarantine;
- test bench;
- golden fixtures;
- generated edge-case suggestions.

Exit criteria:

- canonical invalid rows and reconciliations behave as specified.

## Milestone 7: Versions, approvals, audit, and drift

Deliver:

- personal and team modes;
- roles;
- approvals;
- immutable publication;
- semantic version recommendation;
- diff;
- manual drift detection;
- audit chain.

Exit criteria:

- canonical approval and drift scenarios pass.

## Milestone 8: Execution, compiler, export, and CLI

Deliver:

- worker jobs;
- full execution;
- output/report generation;
- TypeScript compiler;
- independent bundle;
- GitHub Actions;
- CLI commands;
- project bundle import/export.

Exit criteria:

- external generated adapter matches internal runtime.

## Milestone 9: Hardening and release

Deliver:

- performance optimization;
- accessibility;
- visual regression;
- documentation;
- threat model completion;
- support bundle;
- security policy;
- sample integrations;
- release checklist.

Exit criteria:

- all acceptance criteria pass;
- no critical or high security issues;
- fresh-clone demo succeeds.

---

# 23. Open-source and hosted boundary

## 23.1 Licence

The open-source core and local web application use the **Apache License 2.0**.

Reasoning:

- permissive adoption;
- explicit patent grant;
- suitable for commercial users;
- compatible with a hosted product built around the same core.

Cloud providers may legally host the core. The product’s defensibility must come from execution quality, hosted convenience, collaboration, trust, and domain expertise rather than licence restrictions.

## 23.2 Open-source guarantees

Always open source:

- contract specification;
- parsers;
- profiler;
- matcher;
- deterministic runtime;
- validation;
- reconciliation;
- compiler;
- CLI;
- local web application;
- BYOK provider adapters;
- personal mode;
- local team mode;
- local approvals;
- local audit;
- local project export;
- standalone generated adapters.

## 23.3 Hosted product candidates

Possible hosted features:

- externally accessible accountless review links;
- managed object storage;
- managed job execution;
- scheduled SFTP, email, and storage ingestion;
- email and Slack notifications;
- managed secret vault;
- SSO and SCIM;
- regional data residency;
- extended audit retention;
- policy administration;
- managed connector catalogue;
- uptime guarantees;
- support;
- cross-organisation collaboration;
- contract registry across environments.

## 23.4 Portability promise

Users can export:

- every contract;
- every target schema;
- every approved assumption;
- every generated adapter;
- every test;
- every execution report;
- audit history;
- project metadata.

Leaving hosted Morphism must not require rebuilding adapters.

## 23.5 Plugin direction

V1 has internal extension interfaces but no stable public plugin API.

Future plugin surfaces:

- parsers;
- model providers;
- transformation operations;
- validators;
- destinations;
- storage;
- notifications.

Community plugins must eventually run in isolated processes. In-process untrusted plugins are not acceptable.

---

# 24. Documentation deliverables

Required documentation:

1. Root README.
2. Five-minute quick start.
3. Local security model.
4. AI privacy guide.
5. Architecture overview.
6. Threat model.
7. Contract specification.
8. Transformation-operation reference.
9. CLI reference.
10. API reference.
11. Generated-adapter guide.
12. Sample integration walkthroughs.
13. Contributor guide.
14. Security disclosure policy.
15. ADR index.
16. Data-retention guide.
17. Hosted-boundary explanation.

The README first screen must show:

- what Morphism does;
- local-first promise;
- quick-start command;
- one screenshot of Mapping Studio;
- short source-to-target example;
- supported formats;
- open-source licence.

---

# 25. Risks and mitigations

## R-01: Product is still perceived as a CSV importer

**Mitigation:** Make contract versioning, generated adapters, tests, drift, and lineage central to onboarding and marketing.

## R-02: AI gives convincing but wrong mappings

**Mitigation:** Combined confidence, explicit ambiguity, strict output schema, no automatic semantic approval, preview, tests, and reconciliation.

## R-03: Privacy controls reduce AI usefulness

**Mitigation:** Use schema metadata, distributions, masked samples, user-selected raw examples, and local OpenAI-compatible providers.

## R-04: Mapping UI becomes unusable for large schemas

**Mitigation:** Virtualization, search, filtering, grouping, keyboard navigation, and table-first interaction rather than a freeform node canvas.

## R-05: Scope expands into ETL

**Mitigation:** No connectors, schedules, database writes, streaming, joins, or arbitrary code in V1.

## R-06: Generated code diverges from internal runtime

**Mitigation:** Same runtime package, compile-equivalence tests, golden fixtures, and generated-bundle CI.

## R-07: Local auth and encryption add complexity

**Mitigation:** Personal mode remains default. Team mode and encrypted retention are modular and tested independently.

## R-08: Excel parsing is insecure or memory-heavy

**Mitigation:** Size limits, worker isolation, macro rejection, parser resource caps, and acceptance benchmarks.

## R-09: Mapping memory leaks sensitive information

**Mitigation:** Store semantic aliases and decisions, not raw sample values, unless explicitly enabled.

## R-10: Hosted readiness overcomplicates V1

**Mitigation:** Use interfaces for infrastructure boundaries but ship only local implementations.

## R-11: Open-source adoption does not lead to revenue

**Mitigation:** Validate hosted collaboration, managed execution, and enterprise policy only after local core demonstrates repeated use.

## R-12: “Morphism” naming collision

**Mitigation:** Treat as working name and complete naming validation before public release.

---

# 26. Decision register

This section records the major decisions made in place of the original questionnaire.

| Area | Decision |
|---|---|
| Product mode | Local-first web app with optional local team mode |
| Primary user | Integration or implementation engineer |
| Buyer | Implementation or integration leadership |
| First vertical | Supplier catalogue onboarding |
| Release class | Controlled-pilot-ready alpha |
| Positioning | Adapter compiler |
| AI prominence | Secondary |
| Source formats | CSV, TSV, XLSX, JSON, NDJSON |
| PDF/OCR | Excluded |
| XML/YAML data | Excluded |
| Source size | 100 MB ordinary files, 50 MB XLSX, 250k rows |
| Multi-file joins | Excluded |
| Target formats | JSON Schema, sample JSON, visual builder |
| Nested target | Included |
| Target arrays | Excluded |
| Transform model | Declarative typed AST |
| Arbitrary code | Excluded |
| Generated language | TypeScript |
| Contract authority | Contract, not generated code |
| Providers | OpenAI, Anthropic, Gemini, OpenAI-compatible |
| Local models | Through compatible endpoint |
| AI payload | Masked metadata and samples by default |
| AI auto-approval | Never |
| Key storage | Session-only or AES-256-GCM with master key |
| Execution | Local worker process |
| Streaming | CSV, TSV, NDJSON where possible |
| Invalid rows | Quarantine by default |
| Output | CSV, JSON, NDJSON |
| Validation | Required, type, enum, range, pattern, uniqueness, cross-field |
| Reconciliation | Counts, sums, nulls, uniques, hashes |
| Tests | Mandatory before publication |
| Versioning | Mutable draft, immutable semver publication |
| Drift | Manual upload comparison in V1 |
| Approvals | One reviewer by default; optional four-eyes |
| Partner flow | Exportable offline clarification packet |
| Telemetry | Disabled by default |
| Raw-data persistence | Off by default |
| Open-source licence | Apache 2.0 |
| Monorepo | Yes |
| Language | TypeScript end-to-end |
| Web | Next.js |
| API | Fastify |
| Database | SQLite with Drizzle |
| Queue | SQLite-backed local worker |
| Docker | Optional |
| CLI | Included |
| REST API | Internal versioned API with OpenAPI |
| Design | Light-first serious developer tool |
| Main UI | Split schema mapping studio with virtualized lists |
| shadcn/ui | Heavily customised |
| Magic UI | Marketing and onboarding only |
| Mobile | Read-only/basic responsiveness |
| Accessibility | WCAG 2.2 AA |
| Performance target | 100k rows profiled under 10s, transformed under 30s |
| CI AI calls | Mocked only |
| Core coverage | 90% branch |
| Hosted V1 | Excluded |
| Hosted readiness | Required at architectural boundaries |
| Final implementation mode | Milestone-based, ADR required for deviations |

---

# 27. Definition of done

V1 is done only when:

1. All acceptance criteria pass.
2. The canonical demo runs from a fresh clone.
3. The complete flow works without AI.
4. BYOK AI improves suggestions through Privacy Preview.
5. The deterministic runtime and generated adapter agree.
6. Published contracts are immutable.
7. Drift creates a new draft without modifying production versions.
8. Personal and team approval flows work.
9. Raw data remains local by default.
10. Security regression suite passes.
11. Mapping Studio is visually and functionally production-quality.
12. Documentation is complete enough for an external developer to install, understand, and use the project without direct help.
13. No V1 non-goal has quietly entered the implementation.
14. The repository contains no placeholder pages, fake data paths, or non-functional primary actions.
15. The application can be demonstrated end to end using the canonical supplier-catalogue project.

---

# 28. Final product thesis

Morphism should not attempt to convince two companies to join a shared network before either receives value.

It should let one receiving company take the file it already received, define what its system needs, resolve ambiguity safely, compile the result into a deterministic adapter, and preserve the decisions as an executable contract.

The strongest version of the product is:

> **A local-first compiler and review system for partner data integrations, with AI used only to resolve semantic uncertainty and deterministic code used for everything that must be trusted.**

That is the V1 this specification defines.

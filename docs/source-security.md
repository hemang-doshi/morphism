# Source parsing, profiling, and privacy

Morphism treats every source file as untrusted.

## Limits

- CSV, TSV, JSON, NDJSON: 100 MB.
- XLSX: 50 MB compressed; 1 GB total declared ZIP expansion.
- 250,000 data rows, 500 fields, 1 MB per cell, JSON depth 50.
- One selected logical worksheet per adapter.

Extension, MIME type, and file magic are checked together. ZIP and XLSM uploads are rejected. XLSX macro projects are rejected by archive entry name; formulas are never calculated, and only cached values are read. Filenames are normalized and never become storage paths.

## Profiling

Profiles include type, null/unique rates, numeric min/max/median, common values, patterns, enum/identifier candidates, locale/timezone hints, semantic parse failures, representative/failing/outlier row indexes, and a structural fingerprint. Reviewed type, classification, description, and never-shareable overrides are inputs to profiling.

Default masked samples replace detected secrets, email, phone, payment-card, government-ID, bank-account, name, and address values with type tokens. Secrets set `neverShareable` automatically and block future AI payload preparation.

For local preview after temporary upload deletion, the derived profile persists at most 1,000 bounded rows: the first 100 plus selected failing, outlier, rare-enum, missing-identifier, and duplicate-identifier evidence. Detected sensitive values are tokenized before these rows are stored. Non-sensitive values in this bounded local sample are retained intentionally for mapping and quality review. Raw source files are not persisted by parsing or profiling.

Retention is allowed only when a valid 32-byte `MORPHISM_MASTER_KEY` is available. Retained bytes use AES-256-GCM with a random 96-bit nonce, authenticated format/version context, and a 128-bit authentication tag. Without the master key, the application remains in ephemeral mode and retention must be disabled.

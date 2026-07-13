# Contributing

Use Node.js 24+ and pnpm 11. Install with `pnpm install --frozen-lockfile`, then run `pnpm check` before submitting a change.

Keep domain packages framework-independent. New transformation operations require contract schema, bounded deterministic runtime, compiler parity, tests, documentation, and UI representation. Never add telemetry, analytics, paid-provider calls in CI, arbitrary-code execution, or raw values to logs and fixtures.

Changes to golden fixtures, security boundaries, contract semantics, or accepted ADR decisions need explicit review. Add an ADR for a new material constraint. Report vulnerabilities through [SECURITY.md](SECURITY.md), not a public issue.

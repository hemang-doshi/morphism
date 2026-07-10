# ADR-0001: Separate local processes with a framework-independent core

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

The PRD requires a Next.js interface, Fastify API, persistent SQLite worker, CLI, portable generated adapters, one-command local startup, and future hosted boundaries without requiring Docker.

## Decision

Use a pnpm/Turborepo workspace with separate `web`, `api`, `worker`, and `cli` applications. Core behavior lives in small TypeScript packages with no web-framework dependency. Processes coordinate through a local SQLite database and filesystem boundary under `.morphism/`.

`packages/database` is an explicit infrastructure package in addition to the PRD's listed core packages. It owns Drizzle schema declarations and the local connection lifecycle so domain packages remain independent of Drizzle and SQLite. The local adapter uses Node's built-in `node:sqlite` driver to avoid a native install dependency; typed query repositories form the boundary until Drizzle's documented `node:sqlite` adapter is available in a stable release.

## Consequences

- CLI, API, worker, and generated adapter can reuse deterministic packages.
- API restart cannot lose queued work.
- Local development supervises several processes, so startup and shutdown need integration tests.
- SQLite write concurrency and migration ownership require deliberate constraints.

## Verification

Fresh-clone startup, worker-restart recovery, package dependency checks, and compile-versus-runtime equivalence tests.

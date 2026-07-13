# V1 release checklist

- [ ] Fresh clone: frozen install, two migrations, seed, dev startup, health, and five-minute demo pass.
- [ ] `pnpm check`, production audit, canonical benchmarks, drift verification, and generated-adapter parity pass.
- [ ] Chromium and Firefox E2E; manual Safari smoke on macOS; core/CLI on Windows CI pass.
- [ ] Key flows have keyboard, screen-reader, WCAG 2.2 AA automated checks, reduced motion, contrast, loading/empty/error/permission states, and approved visual baselines.
- [ ] Threat model/security regression review finds no critical or high issue; disclosure, deployment, retention, and privacy documentation are current.
- [ ] Support bundle contains no raw rows, secrets, local paths, provider payloads, or emails.
- [ ] Canonical acceptance criteria and one-row requirement traceability are complete.
- [ ] Licence, version, changelog/release notes, package provenance, and rollback notes are approved.
- [ ] Naming/trademark validation is complete before public announcement.

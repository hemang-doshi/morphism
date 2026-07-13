# Secure local deployment

- Bind the web and API processes to loopback unless you deliberately place them behind authenticated HTTPS.
- Use a dedicated OS account and restrictive permissions for `.morphism`; local OS users with filesystem access remain inside the trust boundary.
- Set a random 32-byte hex or base64 `MORPHISM_MASTER_KEY` only when encrypted raw-file or provider-key persistence is required. Supply it through a secret manager, never source control.
- Enable team mode before exposing a shared instance. Use unique 12+ character passwords, least-privilege roles, separate raw-data access, and an independent approval policy.
- Permit custom provider endpoints only after validating the exact host. Hosted deployments require an outbound allowlist and network egress controls.
- Back up SQLite, encrypted retained files, and the master key together. A database backup without its external key cannot recover encrypted material.
- Keep Node, pnpm lockfile dependencies, and Morphism current. Run `pnpm audit --prod` and the release checklist before deployment.

Morphism does not promise forensic secure erasure on SSDs. See [data retention](data-retention.md).

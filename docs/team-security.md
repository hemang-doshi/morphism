# Local team security

Personal mode has one implicit local owner and requires no login. Team mode is opt-in and should be enabled only after an owner account has been saved.

## Identity and sessions

- Passwords must contain at least 12 characters and are stored as salted scrypt hashes.
- Login creates a cryptographically random 256-bit token. SQLite stores only its SHA-256 hash.
- Sessions expire after 12 hours and use `HttpOnly`, `SameSite=Strict`, path-scoped cookies.
- Cookie and authorization headers are redacted from API logs.
- Login and logout append audit events.

Morphism runs over localhost HTTP by default, so the cookie cannot use `Secure` until the local deployment is placed behind HTTPS. The API restricts browser CORS origins to the configured localhost web application. `SameSite=Strict` and server-side authorization reduce local cross-site request risk; using a shared or untrusted OS account remains outside the application trust boundary.

## Roles

- Owner: all operations.
- Admin: workspace, provider, project, and governance administration.
- Mapper: source, mapping, quality, clarification, and drift work.
- Reviewer: review and checksum-bound approval.
- Operator: published execution and export.
- Viewer: read-only project metadata.

Raw-data access is stored separately from role. A user without it cannot access source endpoints, previews, quality samples, or AI-suggestion payload preparation. Review and audit summaries remain available without row values.

Provider configuration is limited to owners and admins. Publication is limited to owners and admins after the configured approval policy is satisfied. All checks run in the API even when the UI hides or disables a control.

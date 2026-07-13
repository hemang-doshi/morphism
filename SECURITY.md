# Security policy

## Supported versions

Security fixes are applied to the latest released minor version. Morphism V1 is local-first software and makes no certification or legal-compliance claim.

## Report a vulnerability

Do not open a public issue for a suspected vulnerability. Email `security@morphism.dev` with the affected version, impact, reproduction steps, and any suggested mitigation. Do not include real partner data, credentials, or destructive proof-of-concept payloads. Expect acknowledgement within three business days and a coordinated-disclosure proposal after triage.

Good-faith testing against your own local instance is welcome. Do not access other people’s systems or data, degrade third-party services, use social engineering, or retain data obtained accidentally.

## Security model

Raw files stay local by default; AI is optional and every outbound context is explicitly previewed. See [the threat model](docs/threat-model/README.md), [local security model](docs/source-security.md), [team security](docs/team-security.md), and [secure deployment guide](docs/secure-deployment.md).

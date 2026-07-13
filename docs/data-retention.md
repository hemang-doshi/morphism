# Data retention and deletion

Temporary source uploads are deleted after profiling. Opt-in raw retention requires `MORPHISM_MASTER_KEY` and stores AES-256-GCM ciphertext. Derived profiles keep at most 1,000 privacy-masked evidence rows. AI history stores fingerprints and usage metadata, not prompts or responses.

Execution inputs are temporary. Successful and policy-failed runs retain only generated output/report/lineage/rejected artifacts until their 24-hour expiry; parse-level failures retain the failed input as the explicitly deletable rejected artifact. The worker removes expired artifact files and clears their paths. Execution deletion also removes its queue job.

Project export excludes raw files, provider keys, and AI history. Project deletion removes project-owned database rows. Audit references remain as integrity evidence. The product cannot guarantee physical erasure from SSD wear-leveling, backups, or filesystem snapshots.

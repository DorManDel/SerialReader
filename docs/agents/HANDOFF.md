# Handoff | 2026-12-20 | last update: Claude
**State:** production is still R0.5 from `main` (`938c0f8`). Nothing was merged or deployed. Everything new is on `feature/r07-production-readiness` (PR #7), on top of the scanner PR #5 and covers PR #6. It is at the release approval gate.

**Built:** persistent sign-in, durable offline changes, conflict choices, backup version 2, source registry, scanner 0.9.4, Scanner Lab labels, dialog and list fixes, reading progress controls, approved audit fixes.

**Blocked on Dor**
1. Export the real library before any live test (RECOVERY.md).
2. Sign in on the QA preview, so the live sync test can run (QA_ENVIRONMENT.md).
3. New labeled scans in the Scanner Lab, also on a phone (SCANNER.md). The speed targets are not met yet.
4. Decide: free Google Books key; how to ask the National Library for terms (PROVIDERS.md).
5. Jira connector: reconnect Atlassian in Claude and choose dordavidmandel.atlassian.net.

**Preview:** https://feature-r07-production-readi.serialreader.pages.dev/ with its own Firebase project `serialreader-qa`. It cannot reach the real library. See QA_ENVIRONMENT.md.

**Read when needed:** DECISIONS.md, RELEASE_PLAN.md, QA_ENVIRONMENT.md, SYNC.md, PROVIDERS.md, SCANNER.md, AUDIT_2026-12-20.md, RECOVERY.md.

**Tests:** `npm test`, `npm run test:rules`, `npm run test:sync`, and `tests/{browser-smoke,covers,durability,progress,ui}.py`. CI runs all. Quick local sync run: `FAKE=1 python tests/sync-e2e.py`.

**Jira:** DEH-29 tracks this work, DEH-7 the connector.

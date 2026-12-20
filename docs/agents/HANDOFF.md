# Handoff | 2026-12-20 | last update: Claude
**State:** production is still R0.5 from `main` (`938c0f8`). Nothing was merged or deployed. Everything new is on `feature/r07-production-readiness` (PR #7), on top of the scanner PR #5 and covers PR #6. It is at the release approval gate.

**Built:** persistent sign-in, durable offline changes, conflict choices, backup version 2, source registry, scanner 0.8.1, reading progress controls, approved audit fixes.

**Blocked on Dor**
1. Cloudflare: Workers & Pages > serialreader > Settings > Builds > Branch control, add `feature/r07-production-readiness` to the preview branches. Claude's browser is signed out there. No preview URL exists yet.
2. Export the real library before any live test (RECOVERY.md).
3. Phone test of the scanner (SCANNER.md), then the live gates (RELEASE_PLAN.md).
4. Jira connector: reconnect Atlassian in Claude and choose dordavidmandel.atlassian.net.

**The new preview is local only.** `dist/env.js` turns the cloud off on every address except production and the old PR #2 preview, so testing cannot touch the real library. Testing live sync on a preview needs a separate free Firebase project for QA. That is a question for Dor.

**Read when needed:** DECISIONS.md, RELEASE_PLAN.md, SYNC.md, PROVIDERS.md, SCANNER.md, AUDIT_2026-12-20.md, RECOVERY.md.

**Tests:** `npm test`, `npm run test:rules`, `npm run test:sync`, and `tests/{browser-smoke,covers,durability,progress}.py`. CI runs all. Quick local sync run: `FAKE=1 python tests/sync-e2e.py`.

**Jira:** DEH-29 tracks this work, DEH-7 the connector.

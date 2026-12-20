# Handoff | 2026-12-20 | last update: Claude
**State:** production is still R0.5 from `main` (`938c0f8`). Nothing was merged or deployed. R0.7 is ready for review as three stacked PRs on top of PR #4: `feature/r07-scanner`, `feature/r07-covers`, `feature/r07-production-readiness`. The last one holds everything.

**Blocked on one setting:** Cloudflare builds previews only for `feature/r06-firebase-sync`. Adding `feature/r07-production-readiness` creates the preview. For sign-in there, its hostname must also be added to Firebase authorized domains.

**Read next:** DECISIONS.md for what waits on Dor, RELEASE_PLAN.md for gates, AUDIT_2026-12-20.md for defects, SCANNER.md for numbers, RECOVERY.md for rollback.

**Next steps:** preview setting (Dor), phone test from SCANNER.md (Dor), live sync gates (Dor and the second account), review of `decide()` (ChatGPT), then P9 and P10 if approved (Claude).

**Tests:** `npm test`, `npm run test:rules`, `npm run test:sync`, `python tests/browser-smoke.py`, `tests/covers.py`, `tests/durability.py`. CI runs all of them on the readiness branch.

**Jira:** DEH-29 tracks this work, DEH-7 the connector. The native connector fails on DEH-1 because the site was never granted. Dor's signed-in browser works.

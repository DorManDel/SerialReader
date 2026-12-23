# Handoff | 2026-12-23 | last update: Claude
**2026-12-23:** audit done, docs only (`docs/AUDIT_2026-12-23.md`, backlog updated). Release note: PR #7's base is `feature/r07-covers`, not `main` (SR-17). Next recommended task: SR-03 work-level page suggestion, then SR-01 tap-on-cover, on a new branch from PR #7, after Dor approves the batch.

**State:** production is still R0.5 from `main` (`938c0f8`). Nothing was merged or deployed. PR #7 (`feature/r07-production-readiness`) is a personal release candidate waiting for Dor's approval: `docs/RELEASE_PERSONAL_2026-12-21.md`.

**Built:** persistent sign-in, durable offline changes, conflict choices, backup version 2, scanner 0.9.4 with the Lab, reading progress controls. On 2026-12-21: Settings reachable on short screens, Data & sync no longer opens on every reload, smart book entry with catalog details and a local Book Knowledge Base, Undo, 30-day trash, daily snapshots, Backup now and Sync now, in-app bug report.

**Blocked on Dor**
1. Backup of the real library, then test the preview signed in (release checklist).
2. Partner signs in once on the preview, if she should test there; Claude then approves her QA account.
3. Approve the release (merge PR #7).
4. Register for the National Library Search API key; decide on a Google Books key; send or skip the permission requests (`docs/SOURCES_2026-12-21.md`).
5. Jira connector: reconnect Atlassian in Claude and choose dordavidmandel.atlassian.net.

**Preview:** https://feature-r07-production-readi.serialreader.pages.dev/ with its own Firebase project `serialreader-qa`. Dor's QA account is approved. It cannot reach the real library (QA_ENVIRONMENT.md).

**Read when needed:** DATA_SAFETY.md, KNOWLEDGE_BASE.md, BUG_REPORTS.md, SOURCES_2026-12-21.md, DECISIONS.md, SYNC.md, PROVIDERS.md, SCANNER.md, RECOVERY.md, agents/PERSONAL_RELEASE_2026-12-21.md.

**Tests:** `npm test` (includes `tests/kb.cjs`), `npm run test:rules`, `npm run test:sync`, and `tests/{browser-smoke,covers,durability,progress,ui,personal}.py`. CI runs all. Quick local sync run: `FAKE=1 python tests/sync-e2e.py`.

**Jira:** DEH-29 tracks this work, DEH-7 the connector.

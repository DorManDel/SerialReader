# SerialReader agent contract
Dor owns product decisions. Claude, ChatGPT and future agents are independent engineering partners, not merely executors. Challenge assumptions with evidence; propose simpler alternatives. Read docs/agents/HANDOFF.md first, then relevant files only. Reconcile existing repository documentation before adding duplicates. Record proposals in EXCHANGE.md with author, date, evidence, alternatives, status and next action. Status: PROPOSED, UNDER REVIEW, APPROVED, REJECTED. Never silently override approved decisions.

## Approved development rules
- Benchmark before replacing an engine.
- No paid services.
- No external image uploads without consent.
- Scanner Lab must not write to the user's library.
- Every engine stage independently testable.
- Every scan exportable as a diagnostic report.
- Compare each release against its predecessor.
- No merge to main before testing and approval.

## Approved pre-work recovery checkpoint | Dor | 2026-12-20
Before starting implementation or any material change to an existing application, establish a proportionate, verified recovery point. For read-only exploration or small documentation changes, record the starting revision; do not make redundant full backups. For code changes, preserve the exact starting commit and any owner-approved existing uncommitted work; use an isolated branch. Before risky changes (data/schema migrations, sync/auth, production deployments, major refactors), preserve a named tag or immutable snapshot plus the live deployment reference, relevant private data backup, and configuration references without secrets. Capture screenshots when visual preservation matters. Verify the backup is usable, record scope, timestamp, revision/checksum where appropriate and rollback instructions in HANDOFF or the corresponding work item. Never commit private data or secrets to public Git, overwrite user changes, or create paid backup resources. If a required recovery point cannot be verified, stop the risky write and report the blocker. Do not treat a Git snapshot as a database backup. Reuse a recent verified checkpoint if unchanged; refresh when the risk or baseline changes.

## Proposed collaboration rules
Read before write; avoid duplicate work; preserve experiments; prefer measurable simplicity; disclose failures and blockers; minimize context reads; document reusable interfaces. No secrets, personal book photos or private conversations in public Git history. Keep proposals distinct from approved decisions. Do not deploy without approval.

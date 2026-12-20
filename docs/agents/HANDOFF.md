# Handoff | 2026-12-20 | ChatGPT checkpoint on Claude baseline
**State:** production is R0.5 from `main`. PR #2 (Firebase, first OCR) is an open draft. Branch `fix/r064-scan-reliability` sits on top of PR #2 and holds the scanner fix. Nothing was merged or deployed to production.

**Read next:** docs/DECISIONS.md for what waits on Dor, docs/agents/EXCHANGE.md for the discussion, docs/SCANNER.md for design and numbers.

**Next step:** Read approved D9-D11 in DECISIONS.md. Prepare scanner/cover/sync preview and real device acceptance plan. Remaining P1-P8 are not automatically approved. Independently propose the safest scanner-only release path, benchmark OCR, test with private Hebrew/English phone photos, complete Firebase live gates. No merge or production deploy before Dor approval.

**Jira:** ChatGPT created DEH-29 (High, Backlog, proj-serialreader) and updated DEH-7 via signed-in browser. Native connector still lacks personal-site grant. Reconcile work items below with DEH-29 instead of creating duplicate projects; record responsible actor, status, dependencies, PR and test evidence. Verify Claude native connector independently. No permission changes. Add cover management and production release gates to the work list.

## Work items (ready for Jira, no SerialReader project exists there yet)
| # | Title | Type | State |
|---|---|---|---|
| 1 | Diagnose production book recognition | Task | Done |
| 2 | Match cover text against catalogs automatically | Story | In review |
| 3 | Read barcodes in browsers without a native detector | Story | In review, needs a phone test |
| 4 | Repeatable scan benchmark | Task | In review |
| 5 | Connect the National Library of Israel catalog | Story | Blocked: free API key (P3) |
| 6 | Restore Google Books with a restricted free key | Task | Blocked: free API key (P3) |
| 7 | Private photo set of about 20 books, half Hebrew | Task | Blocked: Dor (P5) |
| 8 | Benchmark OCR engines on that set | Task | To do, after 7 |
| 9 | Find by author, then compare covers | Story | To do, after 8 |
| 10 | Extract the scanner into a separate component | Epic | Later, after reliability |

## Bundle reconciliation
PROJECT_CONTEXT and SCANNER_RESEARCH were merged into docs/SCANNER.md, and the roadmap into docs/ROADMAP.md. START_CLAUDE.md (a one-time prompt) and the conversation digest were left out of this public repository.

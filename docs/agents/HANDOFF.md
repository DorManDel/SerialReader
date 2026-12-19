# Handoff | 2026-12-19 | last update: Claude
**State:** production is R0.5 from `main`. PR #2 (Firebase, first OCR) is an open draft. Branch `fix/r064-scan-reliability` sits on top of PR #2 and holds the scanner fix. Nothing was merged or deployed to production.

**Read next:** docs/DECISIONS.md for what waits on Dor, docs/agents/EXCHANGE.md for the discussion, docs/SCANNER.md for design and numbers.

**Next step:** Dor decides P1 to P6. Then test on a real Android phone and iPhone, and benchmark OCR engines on the private photo set.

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

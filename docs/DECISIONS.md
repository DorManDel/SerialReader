# Decisions
Only Dor moves an item to APPROVED. Arguments and evidence live in docs/agents/EXCHANGE.md.

## APPROVED
- The eight development rules in AGENTS.md.
- The original staged improvement order (see "Scanner track" in ROADMAP.md).
- Local algorithms and a learning index as a direction.
- Extraction of the scanner into a reusable component after it is reliable.
- Claude and ChatGPT as independent partners with shared, in-repository records.

## PROPOSED, waiting for Dor
| ID | Proposal | By |
|---|---|---|
| P1 | How the fix reaches production: merge PR #2 first, then the scanner PR, or split out a scanner-only change | Claude |
| P2 | Send up to six recognized cover words to Open Library and Google Books automatically, without a tap | Claude |
| P3 | Free API keys: National Library of Israel (Hebrew), Google Books (restricted to our domain) | Claude |
| P4 | Benchmark another OCR engine (was R0.6.10) before cover comparison (was R0.6.9) | Claude |
| P5 | A private set of about 20 real phone photos, kept outside Git | Claude |
| P6 | Barcode first in the scan screen, cover second | Claude |
| P7 | Targets: top-1 >= 90%, top-3 >= 95%, warm scan <= 5 s | ChatGPT |
| P8 | Collaboration rules in the second half of AGENTS.md | ChatGPT |

# Decisions
Only Dor moves an item to APPROVED. Arguments and evidence live in docs/agents/EXCHANGE.md.

## APPROVED
- The eight development rules in AGENTS.md.
- The original staged improvement order (see "Scanner track" in ROADMAP.md).
- Local algorithms and a learning index as a direction.
- Extraction of the scanner into a reusable component after it is reliable.
- Claude and ChatGPT as independent partners with shared, in-repository records.

## APPROVED | Dor | 2026-12-28
- D17: The National Library catalog is on in production as well, replacing P11. Dor: two people, one search per action. Searches run only on a user action and the source is shown. The request for written terms stays open; if the library objects, it is switched off in `dist/env.js`.
- D18: Release the R0.7 candidate (PR #7) to production: retarget to `main`, merge, publish.
- D19: Custom covers appear on all of a user's devices; each person's covers stay private to that person.
- D20: A bookplate for Anna, from the image Dor supplied, shown on the book's first page with a stamping animation. Asked once on first open where it goes and whether it is added to every new book; changeable in Settings. The image is not committed to the public repository.

## APPROVED | Dor | 2026-12-20
- D9: First usable production release includes reliable scanner, cover management and Firebase synchronization, after acceptance tests and explicit release approval.
- D10: Custom cover persistence is local-first. Gallery/camera covers can be selected, edited, replaced or removed. Automatic catalog cover suggestions and manual HTTPS URL remain supported. Private cross-device cover sync is a follow-up only after zero-cost feasibility, consent and security validation; preserve manual overrides. Book metadata sync must not depend on custom cover upload.
- D11: Recognition presents the best candidate and its cover for one-tap explicit confirmation before any library write, even for strong matches. Ambiguous results offer alternatives or manual input. Scanner Lab never writes to the library.

- D12: Preserve the existing SerialReader visual design. No redesign, theme, typography, colors, branding, navigation or layout changes without Dor's explicit approval. Functional fixes and new features must reuse existing patterns where practical; flag any necessary visible change for review. Mobile scanner diagnostics may be developed independently without redesigning the production app.
- D13: Audit the actual production site and latest preview end-to-end before release. Prioritize scanner reliability and a testable preview, then implement and verify approved cover and sync features; record reproducible defects, severity, evidence, fixes and remaining blockers. Resolve native Jira access in parallel using least privilege and independent DEH-1 read verification, without delaying scanner work. Track progress in DEH-29 and connectivity in DEH-7.

- P9: Stay signed in on trusted devices, with explicit sign-out. Built.
- P10: Offline changes are durable and sync by themselves, also after the page closes or the device restarts. Built.
- P11: The National Library of Israel stays experimental, subject to verified terms, and off in production until approved.
- P12: Functional and accessibility fixes, without redesign. Built, see AUDIT_2026-12-20.md.
- Cloudflare Preview for `feature/r07-production-readiness`. Live, see QA_ENVIRONMENT.md.
- D15: A separate Firebase project for tests, `serialreader-qa`, free Spark plan only.
- D16: The reading goal box in the side menu can be shown or hidden in Settings. Hidden by default. The choice belongs to the device and is not synced, so the Firestore rules do not change.
- Reading progress controls: number, slider, wheel and +/-, kept equal. Built.
- Series management and quotes move to the release after this one. They stay in the backlog.

These decisions do not approve merging PR #2 or #3, paid services, external photo uploads, the exact release route, or remaining P1-P8 proposals.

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

P1: see RELEASE_PLAN.md. P3: no longer blocking. P4: the OCR benchmark was done first, as a measurement, and led to PP-OCRv4 in the preview; Dor still approves it for release.

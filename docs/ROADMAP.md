# Milestones
R0.3 is the preserved baseline, not an acceptance-tested release. The following are planned, not implemented.
## R0.4 - Launch and feedback (P0)
- Verify phone/tablet/desktop, keyboard, focus, reduced motion and core CRUD/search.
- GitHub repository; Cloudflare Pages Git integration; main production, PR preview.
- Feedback dialog: bug/feature/idea, summary, description, optional sanitized diagnostics; prefilled GitHub issue, final user submit. No secret in client.
- Remove annual/reward challenge components and avoid new challenges/timer features.
- User-approved visual polish; inspect and reuse Dor's portfolio confetti only after locating source.
## R0.5 - Local-first data durability (P0)
- IndexedDB repository adapter; migrate localStorage safely, retaining old copy until verified.
- Snapshot schema version, data validation, auto/manual checkpoints, preview/restore, pre-restore checkpoint, JSON export/import with safe rollback.
- Storage status, last checkpoint, bounded developer logs; no fake cloud sync status.
- Cover/metadata fallback, duplicate ISBN/edition checks, search and sorting tests.
- Add optional browser persistence request and clear data warning.
## R0.6 - Library improvements (P1)
- Series manager, order and missing volumes.
- Quote collection with book association and page.
- ISBN scan using feature detection; manual entry and camera permission fallback.
- Touch reorder with buttons as accessible alternative, book detail transitions, shelf animations.
- Theme Studio: live preview, save/favorite, contrast warnings, dark and optional liquid-glass style.
## R1.0 - Release gate
- Verify add/edit/delete, status transitions, sorting, drag and touch, export/restore, migration, diagnostics and feedback.
- Responsive 360/768/1280px; reduced motion, keyboard operation, no horizontal clipping; verify SSL and production URL.
- PWA as optional follow-up; no server, login, reading timer or challenges for first release.
- Automatic feedback endpoint only if user needs no GitHub login; use serverless secret, spam and rate limits.
- Google Sheets backup/multi-device sync optional after actual need is proven.

## R0.4 implementation update
- Renamed UI and export names to SerialReader; retained legacy localStorage key for data migration.
- Implemented intake options and supported CSV connection, pending physical device/camera and external metadata integration tests.
- Logo placeholder only until supplied image arrives.
- Repository and production custom domain still pending.

## R0.5 review update
- User-supplied illustration as logo; original book-heart app icons; manifest, service worker and install instructions implemented.
- Physical Android, iOS/iPadOS and desktop installation still requires acceptance tests.
- Proposed Firebase Auth + Firestore for shared library and private partner messages. See SYNC.md.
- Personal dedication and surprises belong in the private relationship area. A playful invitation must preserve a genuine decline or dismiss action.
- QA checklist tracks current versus planned features. Do not mark untested cases as passing.

## Scanner track (2026-12-19)
Approved order, with status. Proposed changes to it are P4 and P6 in DECISIONS.md.
- P0 recognition fix: in review on `fix/r064-scan-reliability`. It also covers the core of R0.6.8 (automatic lookup, fuzzy ranking, one row per work, in-memory cache, rate-limit pause).
- R0.6.7 mobile lab: not started.
- R0.6.9 local cover comparison: not started.
- R0.6.10 OCR engine benchmark: not started. Tesseract baseline recorded in SCANNER.md.
- R0.7 independent scanner component: after reliability. `dist/scan-core.js` is already free of DOM and network code.
- R0.7.1 feedback integration: later.

## Production readiness checkpoint (2026-12-20)
Dor approved D9-D11 in DECISIONS.md. The first usable release gate supersedes older plans that deferred login/sync. Scanner, cover management and tested Firebase sync are required; custom cover images are local-first and their cloud sync is not a gate. Prepare separate HTTPS previews and independently testable changes. Share one scanner core between app and mobile lab; preserve R0.6.6. Candidate selection always requires explicit one-tap confirmation. Cover selector: automatic catalog candidates, gallery/camera, manual HTTPS URL, crop/rotate/preview/replace/remove and persistent manual overrides. Confirm reload, local storage, fallback, export/restore and behavior on a second device; never represent local-only covers as synced. Complete PR #2 live gates (physical second device/account isolation, offline/reconnect, deletion) and new held-out real Hebrew/English phone tests. No merge/deploy before Dor approval. Proposed sequence: preview next session, device tests after preview, production after release approval. Jira tracking DEH-29; connectivity DEH-7.

## Status after the R0.7 sprint (2026-12-20)
In review, not merged: shared scan engine and Scanner Lab, cover management (D10), one-tap confirmation (D11), durability fixes, automated sync gates. Waiting: real-phone tests, live sync gates, P9 to P12. Later: cover comparison for books found by author only, use of confirmed corrections in matching, separate SDK, series and quotes.

## Status after the third sprint (2026-12-20)
In review on PR #7: P9, P10, P12, source registry, scanner 0.8.1, backup version 2, reading progress controls. Next release, by Dor's decision: series management (order, missing volumes) and quotes (SR-39). Later: QA Firebase project for live preview sync, smaller text model, scanner as a separate package.

## Status after the QA round (2026-12-20)
In review on PR #7: scanner 0.9.4, Lab labels, dialog and list fixes. Open: median and p95 targets, edition-level test, live sync test with Dor's sign-in, terms for the National Library, Google Books key.

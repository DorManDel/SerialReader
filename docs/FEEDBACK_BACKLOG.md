# SerialReader | Feedback & Improvement Backlog

Updated: 2026-12-21. Owner: Dor. Scope: personal library used by two people.
Source of truth for *new feedback and triage*. Existing decisions, release gates, and implementation docs remain authoritative. This backlog does not authorize release or merge.

## Workflow
1. Capture a report without losing the original wording. Never include real book lists, private notes, credentials, or user identifiers.
2. Mark **Type**: bug / usability / enhancement / verification / research.
3. Mark **Evidence**: user observed / code confirmed / PR claims / proposed. A PR claim is **not** a passed physical-device test.
4. Priority: P0 blocks normal book use or risks data loss; P1 common workflow inconvenience; P2 optional polish.
5. Status: inbox → reproduce → specified → implementing → preview QA → accepted; or blocked / deferred.
6. Each task needs a simple acceptance test (phone first where relevant), regression check, and a link to its eventual issue/PR. Only mark done after Dor confirms behavior.
7. Implementation order: capture/snapshot → single change → tests → preview → Dor acceptance → optional merge/deploy with explicit approval.
8. Do not edit the real library or alter production via lab tests. No paid services or uploads without consent.

## Initial queue

| ID | Priority | Area | Request / problem | Current evidence | Acceptance test | Status |
|---|---|---|---|---|---|---|
| SR-01 | P0 | Covers | Tap/click the cover itself to add or replace an image (not just a separate form button). Offer gallery/photo; preserve cancel and current cover. | PR #6 describes a cover **section** in edit form, not tap-on-cover UX. | In add and edit views, tapping cover opens options; pick image → preview → save → reload shows image; cancel makes no change. Verify mobile. | Ready (audit A2) |
| SR-02 | P0 | Manual entry | Make manual book entry one clear, short flow with title search, suggested metadata, fallback when search fails, and final review. | PR #7 claims smart title search and local knowledge base; actual phone usability unverified. | Add known and unknown Hebrew/English books by hand without camera; user sees what's required, can correct title/author and save without losing draft. | specified |
| SR-03 | P0 | Pages | Include total page count in manual add/edit and metadata lookup, distinguish total pages from current page; allow unknown. | PR #7 claims reading progress controls, not verification of total-pages entry. | Add book with 320 total pages; reopen/edit persists 320; change current to 100 without changing total; reject negative/non-numeric data; unknown total supported. | Ready (audit A1: work-level pages prefilled as exact) |
| SR-04 | P0 | Scanner | Improve real book/photo/barcode detection and prevent confident wrong results. | PR #7 claims scanner 0.9.4 lab improvements; physical phones and held-out test gaps remain. | Fresh phone photos in Hebrew/English, exact title/edition displayed, explicit confirmation; log first-result correctness, safe errors, median/p95 latency. | preview QA |
| SR-05 | P1 | Covers | Discover catalog covers automatically; allow manual gallery override when sources fail. | PR #6 cover tools exist in review; local-only custom cover caveat. | Correct cover optional; tap picks gallery image; no silent replacement of manual cover; backup/restore retains image; sync badge clearly notes local-only. | preview QA |
| SR-06 | P0 | Data | Verify add/edit/delete, offline/reconnect, sync and restore with two authorized devices, without risking personal books. | PR #7 docs explicitly say live physical-device QA outstanding. | Separate QA data; both devices reconcile; conflict shown for same field; deletion does not resurrect; backup restores safely; unauthorized account denied. | blocked by QA |
| SR-07 | P1 | Wishlist | Distinguish wishlist from owned library and clarify move/add actions; show whether already owned. | User-requested UX; not verified as implemented. | Add to wishlist without claiming ownership; move to owned without duplicate; clear labels on mobile. | inbox |
| SR-08 | P1 | Metadata | Show author, edition, subtitle, publisher, language, year, and page count when reliably known. | PR #7 claims some fields, and edition/work scope labels. | Missing fields are optional; sources/scope are understandable; edition-specific details are not presented as certain when uncertain. | QA (shown; kept only in local knowledge base, not synced) |
| SR-09 | P1 | Reading | Keep current-page input, slider, +/- and wheel consistent; avoid progress beyond total pages. | PR #7 claims synchronized controls. | Changing current page updates all controls; backward change works; 0 ≤ current ≤ total when known. | preview QA |
| SR-10 | P1 | QA lab | Make scanner lab comfortably usable on phones with per-step method comparison and feedback capture. | Mobile lab exists in PR #5/#7; real device UX unverified. | 360px portrait, no horizontal clipping, see stage metrics, attach sanitized feedback, export diagnostic report. | inbox |

## Detailed UX plan: first implementation slice (2026-12-21)

**Single coherent intake:** start with cover photo, barcode, title text, or manual mode. A failed scan retains any recognized title/author and opens the SAME editable title lookup, not an empty fresh form. As the user types, query the existing per-account Book Knowledge Base first and the permitted catalog adapters second. Show title, author, cover previews and edition/source clues; allow correction or skipping suggestions. After selecting a candidate, prefill author, subtitle, publisher, language, year, cover and **total page count** where the source has reliable edition-level facts. Never guess pages or treat work-level pages as edition-specific fact. Confirm a summary before save, keep all fields editable, and allow immediate save of a book with only a title when lookups fail. Never upload the cover image to a third party without explicit consent.

**SR-01 acceptance detail:** tapping the actual cover placeholder or existing cover in both Add and Edit opens a compact cover picker (gallery, camera if permitted, catalog suggestions, HTTPS URL, remove/revert). Support keyboard and screen reader activation. Maintain draft on cancel; custom cover priority over catalog suggestions; verify reload and export/restore. Clearly label covers stored only on one device.

**SR-02 acceptance detail:** user can start from a photo, fail to recognize it, type a title, pick an edition, adjust pages, preview cover, and save without re-entering data. Test English and Hebrew, missing network, no candidate, ambiguous title, wrong edition, and back/navigation without draft loss. No automatic save.

**SR-03 acceptance detail:** totalPages is optional, positive integer (0 only for unknown if existing schema requires it, otherwise null); currentPage is an independent nonnegative integer. Never silently overwrite a manually entered page count with a different edition's figure. Enforce currentPage <= totalPages when known, with a non-destructive correction message. Verify persistence after edit, refresh, backup/restore and sync.

**Scope boundary:** only after the intake path is verified on a real phone, proceed to broader visual redesign/recommendation work. Reuse PR #7 knowledge base and providers, do not duplicate lookup engines.

## New experience queue (2026-12-21)

| ID | Priority | Area | Proposal | Acceptance / investigation | Status |
|---|---|---|---|---|---|
| SR-11 | P2 | Personalized discovery | Netflix-like book recommendations using read/liked books, genres, authors and series, with optional feedback ("interested", "not for me"). | Start with transparent, deterministic on-device ranking and explain "Because you liked…"; do not infer uncollected reading behavior or call paid AI APIs. Exclude books already owned by default, identify wishlist books, and avoid spoilers. Validate whether suggestions are useful before considering collaborative filtering. | research |
| SR-12 | P1 | Book details | Tap a book to open an animated book-like details view instead of a static page. | Smooth cover-to-detail transition or subtle opening-book animation, responsive on phones; preserve navigation, focus, Back action; honor reduced-motion and low-end device performance. No expensive 3D requirement. | design |
| SR-13 | P1 | Settings | Make Settings and Theme settings easier to find and organize with instant preview. | Clear sections for Appearance, Reading, Data & Sync, Privacy, About; show saved state; theme changes preview and can be reverted; no hidden settings behind reading goal. Keyboard + mobile QA. | design (goal-box blocker fixed in PR #7) |
| SR-14 | P1 | Reading progress UX | Compare four input modes: slider, number wheel, +/- stepper, numeric text. Use tabs/segmented control to avoid four simultaneous competing controls. | Keep all modes available and synchronized; one selected mode at a time; preserve last-selected mode on trusted device. Test accessibility and update granularity. | specified |
| SR-15 | P1 | Privacy-first UX analytics | Determine which current-page input method is most usable, not merely most clicked. | Explicitly opt-in to local-only anonymous interaction aggregates; per-mode selections, successful saves, corrections, switches, elapsed interaction time. Never store book title/page number/user ID in telemetry; provide view/reset controls, avoid external network calls. Avoid measuring until opt-in. Compare test results with user feedback. | design |
| SR-16 | P1 | Intake search fallback | After photo/barcode failure, allow title search to find book cover, author, edition and total pages. | Reuse SR-02 workflow and existing provider adapters, show provenance and confidence, display alternatives for edition ambiguity, allow manual save even if no matches. No unauthorized scraping. | Duplicate of SR-02 (fallback built in PR #7) |

### Reading progress experiment

Four modes are **presentation choices**, not different data models. A single `currentPage` value drives them all. Default to existing or best observed mode until device testing; do not assume tabs alone improve usability. Test screen widths, thumb reach, precision, large jumps vs small increments, and voice/keyboard access. Analytics cannot establish preference from raw selection counts because default placement biases counts. Compare *completed edits per exposure*, *correction rate*, *switching*, *time to successful update*, and optional subjective preference. For a two-person app, interpret results qualitatively, with no statistical-significance claims.

### Recommendation engine experiment

Phase A: suggest related unread books using confirmed title/author/genre/series and ratings that are already stored; filter duplicates and owned titles, mark availability/uncertainty and display an explanation. Phase B: thumb-up/down or dismiss to improve rankings, stored locally with the user account's permission. Phase C (optional only after evidence): more advanced ranking or external recommendation sources, subject to privacy, licensing, cost and explicit decision. Recommendations must not block core intake or make promises of Netflix-level accuracy.

## Statuses
`Inbox → Investigating → Ready → In Progress → QA → Review → Done`, plus `Blocked`, `Deferred`, `Duplicate`. Older values map as: inbox → Inbox, reproduce → Investigating, specified → Ready, implementing → In Progress, preview QA → QA, accepted → Done. Done needs the acceptance test and Dor's approval. Jira: all SR items are tracked under DEH-29 until Dor wants separate tickets.

## Audit findings, 2026-12-23
Evidence and steps: `docs/AUDIT_2026-12-23.md`.

| ID | Priority | Area | Finding | Evidence | Acceptance test | Status |
|---|---|---|---|---|---|---|
| SR-17 | P0 | Release | PR #7's base is `feature/r07-covers`, not `main`; the release checklist says "merge PR #7 into main". | GitHub API, 2026-12-23. | The release PR targets `main`, shows the expected 95 commits, CI passes; checklist updated. | Ready (needs Dor) |
| SR-18 | P2 | Accessibility | Rating "Clear" (41×22 px) and Liked checkbox (18×18 px) are below a 44 px touch target. | Audit A6, 360 px. | Touch areas ≥ 44×44 px; look unchanged. | Inbox |

## Suggested focus groups
- **Now (approved scope):** SR-01, SR-02, SR-03, including SR-16 as part of SR-02; related smoke tests SR-04 and SR-06.
- **After intake is verified:** SR-05, SR-07, SR-08, SR-09, SR-10, SR-14 and SR-15.
- **Experience exploration after core stability:** SR-11, SR-12, SR-13.
- **Later inbox (not yet prioritized):** URL-based book lookup; series order and missing books; quotes/notes; collection location labels; partner-specific wishlist view and sharing; source availability/ToS; optional cover comparison and independent scanner SDK.

## Related work and safety gates
- PR #7: personal release candidate, **review only**, do not merge without Dor's approval.
- PR #6: cover management, not necessarily tap-on-cover interaction.
- PR #5: shared scanner and mobile lab.
- docs/agents/HANDOFF.md and docs/RELEASE_PERSONAL_2026-12-21.md are the release-state references.
- Production is separate from QA preview; use invented test books in QA.
- Avoid writing private catalog contents in issue text or screenshots.

## New feedback template
```
ID: (assigned on triage)
Area:
Type: bug / usability / enhancement / verification / research
Observed behavior:
Expected behavior:
Reproduction steps:
Device / browser:
Evidence (redacted):
Priority:
Status: inbox
Acceptance test:
Related PR / issue:
```

## Change log
- 2026-12-23: Audit by Claude: statuses corrected with evidence, SR-16 folded into SR-02, SR-17 and SR-18 added, line breaks fixed. Docs only.
- 2026-12-21: Refined the first three tasks into one fallback-first intake workflow; added recommendations, animated book details, settings/themes, tabbed progress controls and privacy-first measurement. Planning only, no app changes.
- 2026-12-21: Initial consolidated queue based on Dor's cover/manual-entry/page-count requests and existing release documentation. No implementation or production changes.

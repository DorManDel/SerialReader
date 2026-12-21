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
| SR-01 | P0 | Covers | Tap/click the cover itself to add or replace an image (not just a separate form button). Offer gallery/photo; preserve cancel and current cover. | PR #6 describes a cover **section** in edit form, not tap-on-cover UX. | In add and edit views, tapping cover opens options; pick image → preview → save → reload shows image; cancel makes no change. Verify mobile. | specified |
| SR-02 | P0 | Manual entry | Make manual book entry one clear, short flow with title search, suggested metadata, fallback when search fails, and final review. | PR #7 claims smart title search and local knowledge base; actual phone usability unverified. | Add known and unknown Hebrew/English books by hand without camera; user sees what's required, can correct title/author and save without losing draft. | specified |
| SR-03 | P0 | Pages | Include total page count in manual add/edit and metadata lookup, distinguish total pages from current page; allow unknown. | PR #7 claims reading progress controls, not verification of total-pages entry. | Add book with 320 total pages; reopen/edit persists 320; change current to 100 without changing total; reject negative/non-numeric data; unknown total supported. | verify |
| SR-04 | P0 | Scanner | Improve real book/photo/barcode detection and prevent confident wrong results. | PR #7 claims scanner 0.9.4 lab improvements; physical phones and held-out test gaps remain. | Fresh phone photos in Hebrew/English, exact title/edition displayed, explicit confirmation; log first-result correctness, safe errors, median/p95 latency. | preview QA |
| SR-05 | P1 | Covers | Discover catalog covers automatically; allow manual gallery override when sources fail. | PR #6 cover tools exist in review; local-only custom cover caveat. | Correct cover optional; tap picks gallery image; no silent replacement of manual cover; backup/restore retains image; sync badge clearly notes local-only. | preview QA |
| SR-06 | P0 | Data | Verify add/edit/delete, offline/reconnect, sync and restore with two authorized devices, without risking personal books. | PR #7 docs explicitly say live physical-device QA outstanding. | Separate QA data; both devices reconcile; conflict shown for same field; deletion does not resurrect; backup restores safely; unauthorized account denied. | blocked by QA |
| SR-07 | P1 | Wishlist | Distinguish wishlist from owned library and clarify move/add actions; show whether already owned. | User-requested UX; not verified as implemented. | Add to wishlist without claiming ownership; move to owned without duplicate; clear labels on mobile. | inbox |
| SR-08 | P1 | Metadata | Show author, edition, subtitle, publisher, language, year, and page count when reliably known. | PR #7 claims some fields, and edition/work scope labels. | Missing fields are optional; sources/scope are understandable; edition-specific details are not presented as certain when uncertain. | verify |
| SR-09 | P1 | Reading | Keep current-page input, slider, +/- and wheel consistent; avoid progress beyond total pages. | PR #7 claims synchronized controls. | Changing current page updates all controls; backward change works; 0 ≤ current ≤ total when known. | preview QA |
| SR-10 | P1 | QA lab | Make scanner lab comfortably usable on phones with per-step method comparison and feedback capture. | Mobile lab exists in PR #5/#7; real device UX unverified. | 360px portrait, no horizontal clipping, see stage metrics, attach sanitized feedback, export diagnostic report. | inbox |

## Suggested focus groups
- **Now:** SR-01, SR-02, SR-03; related smoke tests SR-04 and SR-06.
- **After:** SR-05, SR-07, SR-08, SR-09, SR-10.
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
- 2026-12-21: Initial consolidated queue based on Dor's cover/manual-entry/page-count requests and existing release documentation. No implementation or production changes.

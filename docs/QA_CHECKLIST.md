# QA checklist R0.5

Results are not yet verified; planned entries require implementation.

| ID | Priority | Area | Test | Expected | Availability |
|---|---|---|---|---|---|
| SR-01 | P0 | Library | Create a book manually | A new book appears with title, author, genre and status. | Ready |
| SR-02 | P0 | Library | Edit existing book | Changes persist after refresh and reopen. | Ready |
| SR-03 | P0 | Library | Delete a test book | Confirmation appears; other books are unaffected. | Ready |
| SR-04 | P0 | Library | Change reading status | All four statuses and relevant views update correctly. | Ready |
| SR-05 | P0 | Library | Rating, favorite and notes | Values save and are retained after reload. | Ready |
| SR-06 | P0 | Library | Reading dates and pages | Invalid dates/pages rejected; completed books update statistics. | Ready |
| SR-07 | P0 | Search | Search with rapid typing | Results update after debounce; case and accents work. | Ready |
| SR-08 | P1 | Search | Sort by title, author, rating and custom | All options preserve correct book list. | Ready |
| SR-09 | P1 | Search | Drag to reorder on desktop | Custom order is persisted after restart. | Ready |
| SR-10 | P1 | Search | Move books on touch devices | Move controls reorder without requiring desktop drag. | Ready |
| SR-11 | P0 | Intake | ISBN barcode with camera | On supported HTTPS browser, valid ISBN detected, metadata preview shown. | Ready |
| SR-12 | P0 | Intake | Barcode photo | Barcode image may detect ISBN; unsupported devices offer manual input. | Ready |
| SR-13 | P0 | Intake | Cover photo | Local image remains attached after saving, no OCR claim. | Ready |
| SR-14 | P0 | Intake | Open Library / Google Books URL | Supported URL resolves metadata or shows explicit manual fallback. | Ready |
| SR-15 | P0 | Intake | Invalid ISBN / blocked network | Clear error, no corrupt record or lost data. | Ready |
| SR-16 | P1 | Views | Gallery, shelf, list and timeline | All show same records and filters. | Ready |
| SR-17 | P1 | Views | Calendar and statistics | Start/finish date events and totals reflect completed books. | Ready |
| SR-18 | P1 | Appearance | Save and select custom theme | Theme persists after refresh; reduced motion is respected. | Ready |
| SR-19 | P0 | Storage | Export JSON | Download contains book records, themes and settings; no external upload. | Ready |
| SR-20 | P0 | Storage | Import CSV and verify duplicate handling | Import preview; current records preserved; duplicates skipped. | Ready |
| SR-21 | P0 | Storage | Connect and write local CSV | Explicit confirmation, correct new rows; fallback on unsupported devices. | Ready |
| SR-22 | P0 | Storage | Invalid CSV / URL or denied file permission | No overwrite; helpful error or fallback. | Ready |
| SR-23 | P1 | Storage | Full snapshot restore | Restore all state, validate schema and retain pre-restore checkpoint. | Pass in Chromium |
| SR-24 | P0 | Install | Android Add to Home Screen | Correct book-heart icon, standalone launch, retained library. | Ready |
| SR-25 | P0 | Install | iPhone / iPad Add to Home Screen | Correct icon and standalone launch; instructions available. | Ready |
| SR-26 | P0 | Install | Desktop install | Chrome/Edge install or browser menu entry; reopen from app list. | Ready |
| SR-27 | P0 | Install | Offline launch after online load | App shell opens; previously saved records visible; metadata lookup handles offline. | Ready |
| SR-28 | P0 | Responsive | Phone 360–430px | No horizontal clipping; menu and dialogs usable. | Ready |
| SR-29 | P0 | Responsive | Tablet 768–1024px | Layouts and controls comfortable with touch. | Ready |
| SR-30 | P0 | Responsive | Desktop 1280px and wider | Readable layout; no clipped forms; keyboard focus visible. | Ready |
| SR-31 | P0 | Security | Signed-out visitor cannot read cloud data | Rules deny unauthorized operations in all collections. | Pass on emulators |
| SR-32 | P0 | Sync | Edit phone, verify desktop update | Same authenticated shared library; exactly one updated record. | Pass on emulators, live open |
| SR-33 | P0 | Sync | Offline edit, reconnect | Pending indicator, eventual confirmed sync, no silent loss. | Pass on emulators, live open |
| SR-34 | P0 | Sync | Concurrent edits and deletion | Document revision strategy and conflict behavior verified. | Pass on emulators, live open |
| SR-35 | P1 | Relationships | Private message delivery | Only intended recipient sees message; read/dismiss controls work. | Planned |
| SR-36 | P1 | Relationships | Playful invitation | Animation respects reduced motion; real decline and dismiss remain available. | Planned |
| SR-37 | P1 | Relationships | Partner role boundaries | Partner can send message but cannot edit books unless explicitly authorized. | Planned |
| SR-38 | P1 | Feedback | Report bug from site | GitHub issue form opens with sanitized diagnostics and user submits. | Planned |
| SR-39 | P1 | Library | Series and quote manager | Series order and book-linked quotes persist. | Next release |
| SR-40 | P0 | Intake | Barcode photo and live scan on iPhone | ISBN is read through ZXing. | Ready, not tested on a device |
| SR-41 | P0 | Intake | Cover photo, title and author readable | One suggestion under "Is this your book?"; nothing saved before review. | Ready, not tested on a device |
| SR-42 | P0 | Intake | Cover photo, unclear text | No confident suggestion; options or manual fields. | Ready, not tested on a device |
| SR-43 | P0 | Covers | Gallery, camera, link, suggestions, crop, rotate, replace, remove | Saved, survives reload, backup and restore. | Pass in Chromium, not tested on a phone |
| SR-44 | P0 | Sync | Two accounts, two devices, offline, deletion, revoked member | See RELEASE_PLAN.md. | Pass on emulators, live gates open |
| SR-45 | P0 | Durability | Damaged saved data and full restore | No data lost. | Pass in Chromium |
| SR-46 | P0 | Reading | Update progress by number, slider, wheel, keys and +/- | All agree; going back is kept; missing total works. | Pass in Chromium, not tested on a phone |
| SR-47 | P0 | Sync | Edit in airplane mode, close the app, reopen, reconnect | The edit is still there and syncs by itself. | Pass on emulators, live open |

## QA round of 2026-12-20
Findings by Dor and ChatGPT on 0.8.1. Photos and reports are in the private Drive folder, not here.

| ID | Area | Accept when | State |
|---|---|---|---|
| QA-01 | Scanner | The reported Hebrew books are first | 10 of 10 on replayed text, Dor to confirm with a new scan |
| QA-02 | Scanner | Shop-page screenshots ignore the page around the book | Automated |
| QA-03 | Scanner | Median 2 s, 95% within 5 s | Open, see SCANNER.md |
| QA-04 | Scanner | No confident wrong match on unseen books | 0 in 52 |
| QA-05 | Scanner Lab | Report has the real title, author, edition, scan ID, cache state and label | Built, Dor to use it |
| QA-06 | Dialogs | One scrollbar, inside the dialog, in the theme's colors; page behind stays still | Automated at seven widths |
| QA-07 | All books | Nothing cut off at the right edge | Automated at seven widths |
| QA-08 | Icons | Same line weight; Settings is a gear; sharp logo | Checked by eye |
| QA-09 | Keyboard | Escape closes a dialog and the page scrolls again | Automated |
| QA-10 | Edition | Exact edition is right, tested apart from the work | Not tested |

# Scanner: how it works and what was measured
Goal: one photo, one reliable suggestion, or an honest "not certain". No paid services, photos never leave the device.

## Pipeline (R0.6.4, branch fix/r064-scan-reliability)
1. Barcode: native `BarcodeDetector`, otherwise ZXing. A valid ISBN goes straight to lookup.
2. OCR: Tesseract.js 5.1.1, Hebrew + English, on an upright canvas of at most 1800 px. A contrast pass runs only if the first did not settle the match.
3. `dist/scan-core.js` (pure functions, no DOM or network): OCR lines -> evidence words -> at most two `OR` queries per pass -> score every catalog record against all the cover text -> `match`, `ambiguous` or `none`.
4. `match` needs title and author evidence and a lead over the next work. Nothing is saved without the user's review.

`scan-core.js` is the seed of the future component: it takes OCR lines and catalog records and returns a decision. Engines and catalogs stay outside it.

## Experiments on record
| Version | Where | Note |
|---|---|---|
| R0.5 | `main`, production on 2026-12-19 | No OCR at all. A cover photo opens an empty form. |
| R0.6.1 to R0.6.3 | `feature/r06-firebase-sync`, PR #2 | Tesseract, one-line title guess, manual search |
| R0.6.6 lab | `labs/scanner/archive/` | Imported unchanged, SHA-256 0be6af3f... |
| R0.6.4 | this branch | Matching core, automatic lookup, ZXing |

The lab number (R0.6.6) is ahead of the app number (R0.6.4). They are separate tracks. R0.6.5 is mentioned in the lab's code but was not found in Git history.

## Benchmarks, 2026-12-19
"First result" = the correct book is the top result. The old version needs a manual search tap to get there.

Real cover art, live Open Library (`labs/scanner/benchmark/live.js`):

| Set | Old first result | New first result | New confident and right | New confident and wrong | New median |
|---|---|---|---|---|---|
| 20 books used for tuning | 6 | 12 | 8 | 0 | 4.2 s |
| 20 books held out | 4 | 7 | 4 | 0 | 4.9 s |

- The held-out set is slightly optimistic: one confident mistake seen there ("Me Before You", matched from a sticker) led to the rule that a match needs author evidence. Use a new set next time.
- "Never Let Me Go" was right in the old version and is missed by the new one.
- These are 500 px English cover scans, not phone photos, and every book was known to be in the catalog. Open Library had no real Hebrew cover usable for this test.

Synthetic covers, real OCR, frozen mock catalog (`run.py`), 18 in-catalog + 2 missing, Hebrew and English:

| Condition | Old first result | New first result | New confident and right | New confident and wrong |
|---|---|---|---|---|
| Clean | 17 | 18 | 17 | 0 |
| Simulated photo | 15 | 18 | 17 | 0 |
| Same photo stored sideways (Android-style EXIF) | 12 | 18 | 17 | 0 |

Synthetic covers are easy and were used while developing. They guard against regressions and do not predict real accuracy.

OCR alone on the 20 tuning covers: the best single pass found 64% of title words. English-only, upscaling and other page modes did not clearly help. This is now the main limit.

## Catalog facts checked on 2026-12-19 from the production origin
- Google Books without a key: HTTP 429 on every call, in a quota shared by all keyless callers.
- Open Library: a single misread word in a plain query returns zero results. `OR` works. `~` fuzzy search returned nothing. Calls took 0.3 to 3.5 s, some more.
- Hebrew titles: Open Library had 8 of 20 sampled. Hebrew Wikipedia listed the book's article for about half.
- National Library of Israel: the API answers browsers and requires a free personal key. Coverage and CORS on successful calls are untested.
- Danacode: codes are allocated for a fee by a private company. No free public lookup was found, in a short search only. A non-ISBN barcode is therefore not used as identity.
- Retailer SKUs (Steimatzky, Booknet, e-vrit): no authorized public API was looked for in depth. Open question, no scraping.

## Run it
    python labs/scanner/benchmark/make_covers.py OUT_DIR labs/scanner/benchmark/fixtures.json
    python labs/scanner/benchmark/run.py dist OUT_DIR NODE_MODULES results.json
NODE_MODULES needs tesseract.js@5.1.1, @tesseract.js-data/heb, @tesseract.js-data/eng and @zxing/browser@0.1.5. Set CHROMIUM_PATH if Chromium is not Playwright's. `make_covers.py` expects Chrome at /usr/bin/google-chrome.
Never commit real book photos.

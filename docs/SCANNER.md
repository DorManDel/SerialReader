# Scanner: how it works and what was measured
Goal: one photo, one reliable suggestion, or an honest "not certain". No paid services, photos never leave the device.

## Engine (R0.7, `dist/scanner.js`)
One engine for the app and the Scanner Lab (`/scanner-lab.html`). The app adds dialogs and saving; the Lab adds diagnostics and never writes.

| Part | File | Replaceable on its own |
|---|---|---|
| Barcode | `scanner.js`: ZXing-C++ for photos, the phone's own detector for live video when it has one | Yes |
| Text detection and Latin reading | `ocr-paddle.js`: PP-OCRv4 on onnxruntime-web, in a worker | Yes |
| Hebrew reading | `scanner.js`: Tesseract reads each line that PP-OCR found but was unsure about | Yes |
| Catalogs | `scanner.js`: Open Library, National Library of Israel, Google Books | Yes, each can fail alone |
| Matching and decision | `scan-core.js`: pure functions | Yes |
| Confirmed corrections | `intake.js`: kept on the device, text only, exportable from the Lab | Not used for matching yet |

1. A valid ISBN ends the scan and goes to the catalogs.
2. Otherwise the cover text is read and every catalog record is scored against all of it.
3. `match` needs title and author evidence and a lead over the next book. Then one tap on "Add" saves. `ambiguous` offers up to four books. `none` opens the fields filled with the best reading.

First use downloads about 19 MB compressed, plus Tesseract's Hebrew files when Hebrew is found. Then the browser cache serves it. It is skipped ahead of time when the phone is in data-saver mode.

## Results, 2026-12-20
Real cover art, live catalogs (`labs/scanner/benchmark/live2.js`, English `d3557e8`, Hebrew `546cde6`):

| Set | First result right | Shown among options | Confident and right | Confident and wrong | Median time |
|---|---|---|---|---|---|
| English, never seen before, 20 | 17 | 18 | 17 | 0 | 2.4 s |
| English, used for tuning, 40 | 35 | 37 | 30 | 0 | 2.5 s |
| Hebrew, used for tuning, 22 | 12 | 13 | 10 | 0 | 1.7 s |

For comparison, R0.6.4 had 19 of the same 40 English books first. R0.6.4 was not run on the 20 new books or on the Hebrew set.

- Times are from a desktop computer. Phones will be slower.
- These are cover images, not phone photos. A photo adds glare, tilt and blur.
- The Hebrew images are the lead images of Hebrew Wikipedia articles and may include images that are not the cover. No image was stored.
- The 20 new books are now seen. Use other books next time.

Text reading alone, 40 English covers, share of words found: title 47% with Tesseract and 87% with PP-OCRv4, author 55% and 100%.

Barcodes, 60 simulated 12-megapixel back covers (`make_barcodes.py`): the previous reader found 7, ZXing-C++ found 46, with no wrong number from either. Most of the remaining misses are small barcodes that are blurred or turned sideways.

## Catalogs checked
- **National Library of Israel**: its public catalog server (Alma SRU) answers browsers without a key. ISBN lookups took about 0.2 s and accept both ISBN lengths. 18 of 20 sampled Hebrew titles returned a related record. The library documents catalog access for other libraries, and its separate API needs a personal key. We found no statement about public apps, so ask the library before production (P11).
- **Google Books** still answers 429 without a key. It is optional now.
- **Danacode and store numbers** are not ISBNs. The app now says so instead of failing silently. No authorized free lookup was found, and nothing is scraped.

## Limits
- Vertical titles, handwriting-style lettering and very stylized Hebrew are often missed.
- Covers in other languages find the book only under that language's title.
- PP-OCR needs WebAssembly SIMD. Without it, the previous Tesseract path runs.

## Phone test (about 10 minutes)
1. Open `/scanner-lab.html` on the preview. Wait for the first download on Wi-Fi.
2. For each of 20 books (10 Hebrew): type the expected title, photograph the cover, then the barcode.
3. Press Share report. The report has text, scores and timings, and no photo.

## History: R0.6.4 pipeline
1. Barcode: native `BarcodeDetector`, otherwise ZXing. A valid ISBN goes straight to lookup.
2. OCR: Tesseract.js 5.1.1, Hebrew + English, on an upright canvas of at most 1800 px. A contrast pass runs only if the first did not settle the match.
3. `dist/scan-core.js` (pure functions, no DOM or network): OCR lines -> evidence words -> at most two `OR` queries per pass -> score every catalog record against all the cover text -> `match`, `ambiguous` or `none`.
4. `match` needs title and author evidence and a lead over the next work. Nothing is saved without the user's review.

`scan-core.js` is the seed of the future component: it takes OCR lines and catalog records and returns a decision. Engines and catalogs stay outside it.

### Experiments on record
| Version | Where | Note |
|---|---|---|
| R0.5 | `main`, production on 2026-12-19 | No OCR at all. A cover photo opens an empty form. |
| R0.6.1 to R0.6.3 | `feature/r06-firebase-sync`, PR #2 | Tesseract, one-line title guess, manual search |
| R0.6.6 lab | `labs/scanner/archive/` | Imported unchanged, SHA-256 0be6af3f... |
| R0.6.4 | `fix/r064-scan-reliability`, PR #3 | Matching core, automatic lookup, ZXing |
| R0.7.0 | `feature/r07-scanner` | Shared engine, PP-OCRv4, Hebrew lines, National Library |

The lab number (R0.6.6) is ahead of the app number (R0.6.4). They are separate tracks. R0.6.5 is mentioned in the lab's code but was not found in Git history.

### Benchmarks, 2026-12-19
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

### Catalog facts checked on 2026-12-19 from the production origin
- Google Books without a key: HTTP 429 on every call, in a quota shared by all keyless callers.
- Open Library: a single misread word in a plain query returns zero results. `OR` works. `~` fuzzy search returned nothing. Calls took 0.3 to 3.5 s, some more.
- Hebrew titles: Open Library had 8 of 20 sampled. Hebrew Wikipedia listed the book's article for about half.
- National Library of Israel: the API answers browsers and requires a free personal key. Coverage and CORS on successful calls are untested.
- Danacode: codes are allocated for a fee by a private company. No free public lookup was found, in a short search only. A non-ISBN barcode is therefore not used as identity.
- Retailer SKUs (Steimatzky, Booknet, e-vrit): no authorized public API was looked for in depth. Open question, no scraping.

### Run it
    python labs/scanner/benchmark/make_covers.py OUT_DIR labs/scanner/benchmark/fixtures.json
    python labs/scanner/benchmark/run.py dist OUT_DIR NODE_MODULES results.json
NODE_MODULES needs tesseract.js@5.1.1, @tesseract.js-data/heb, @tesseract.js-data/eng and @zxing/browser@0.1.5. Set CHROMIUM_PATH if Chromium is not Playwright's. `make_covers.py` expects Chrome at /usr/bin/google-chrome.
Never commit real book photos.

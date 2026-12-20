# Scanner: how it works and what was measured
Goal: one photo, one reliable suggestion, or an honest "not certain". No paid services, photos never leave the device.

## Engine (0.9.4, `dist/scanner.js`)
One engine for the app and the Scanner Lab (`/scanner-lab.html`). The app adds dialogs and saving; the Lab adds diagnostics and never writes.

| Part | File | Replaceable on its own |
|---|---|---|
| Barcode | `scanner.js`: ZXing-C++ for photos, the phone's own detector for live video when it has one | Yes |
| Text detection and Latin reading | `ocr-paddle.js`: PP-OCRv4 on onnxruntime-web, in a worker | Yes |
| Hebrew reading | `scanner.js`: Tesseract reads each line that PP-OCR found but was unsure about | Yes |
| Catalogs | `providers.js`: see PROVIDERS.md | Yes, each can fail alone |
| Matching and decision | `scan-core.js`: pure functions | Yes |
| Confirmed corrections | `intake.js`: kept on the device, text only, exportable from the Lab | Recognizes a book you confirmed before |

1. A valid ISBN ends the scan and goes to the catalogs.
2. Otherwise the cover text is read and every catalog record is scored against all of it.
3. `match` needs title and author evidence and a lead over the next book. Then one tap on "Add" saves. `ambiguous` offers up to four books. `none` opens the fields filled with the best reading.

First use downloads about 19 MB, plus Tesseract's Hebrew files when Hebrew is found. Then the browser cache serves it. It is skipped ahead of time when the phone is in data-saver mode.

## Results for 0.9.4, 2026-12-20
Baseline is 0.8.1, the version tested on 2026-12-20. Same inputs, live catalogs, desktop browser. "Confident" means the app suggests one book with one tap.

### The ten QA photos (kept outside the repository)
The recognized text was stored once and replayed, so matchers can be compared on identical input (`replay.js`). Catalog time only.

| Text from | Matcher | Right book first | Confident and right | Confident and wrong | Catalog median, longest |
|---|---|---|---|---|---|
| 0.8.1 | 0.8.1 | 5 of 10 | 4 | 0 | 2.4 s, 2.4 s |
| 0.9 | 0.9.4 | **10 of 10** | **8** | 0 | **1.0 s, 2.0 s** |
| 0.9 | 0.9.2, National Library off | 2 of 10 | 2 | 0 | 0.4 s, 1.8 s |

These photos were used while fixing, so they show that the reported failures are fixed, not how well unseen photos do. "Right" is the work. The exact edition was not verified. Words read by OCR, as a sum over ten books: titles 6.3 to 8.5, authors 7.2 to 9.4.

### Books never used before (`heldout5`, `hebrew3`)
Whole scan, cover images.

| Set | Version | Right book first | Confident and right | Confident and wrong | Median | 95% within |
|---|---|---|---|---|---|---|
| English, 24 | 0.8.1 | 18 | 16 | 0 | 4.3 s | 13.6 s |
| | 0.9.1, first run | 18 | 17 | 0 | 3.1 s | 21.4 s |
| | 0.9.4, same books again | 18 | 17 | 0 | **2.2 s** | **6.4 s** |
| Hebrew, 28 | 0.8.1 | 11 | 7 | 0 | 3.4 s | 22.8 s |
| | 0.9.1, first run | 12 | 10 | 0 | 2.5 s | 26.0 s |
| | 0.9.4, same books again | 12 | 10 | 0 | **2.4 s** | **10.8 s** |

Coverage of confident answers: English 17 of 24, Hebrew 10 of 28. Precision of confident answers: 27 of 27, after one correction by hand. The script counts "Winnie-the-Pooh" as wrong for a book listed as "פו הדב", but the image is the English cover.
The images for Hebrew books come from Hebrew Wikipedia. Several are foreign covers or old title pages, which lowers the Hebrew numbers.
National Library off, 0.9.2, same books: English unchanged, Hebrew 11 first and 8 confident.

### Release gate
| Target | Result |
|---|---|
| Median at most 2 s, warm | **Not met yet**: 2.2 s English, 2.4 s Hebrew. Confident answers alone: 2.0 s |
| 95% within 5 s | **Not met**: 6.4 s and 10.8 s. The slow ones are books that are not found |
| No confident wrong match on unseen books | Met in 52 books. A small sample |
| Better Hebrew | Met: 5 to 10 of 10 photos, 7 to 10 confident of 28 unseen |

What is left is mostly text reading, about 1 to 1.3 s per scan on the test computer.

### What changed, and what each change gave
| Change | Effect measured |
|---|---|
| Hebrew lines are turned into dark letters on white before reading | More words read, see above |
| Shop pages are recognized; browser bars, menus, buttons and synopsis are left out | The three screenshots are identified |
| Several printed lines are joined to one title, also with one word misread | Four photos |
| Open Library is asked for title and author together, before any broad word search | 0.25 to 0.5 s instead of 2.6 to 9 s |
| A subtitle can confirm a title; one common word without an author is not enough | Removes "הדרך" for "נמסטה" |
| The search stops when nothing can change the answer, and after 4 s at the latest | Longest wait from 38 s to 12 s |

The last change has a price: one book in the older set was found only after 6.5 s and is now missed.

### Difficult photos, same 20 synthetic pictures
Right first result out of 18, in brackets confident and right. No confident wrong match, and both missing books rejected, in every condition.

| Condition | 0.8.1 | 0.9.4 |
|---|---|---|
| Out of focus | 17 (11) | 18 (12) |
| Camera shake | 17 (2) | 17 (2) |
| Glare | 13 (9) | 13 (10) |
| Perspective | 18 (15) | 18 (18) |
| Low light | 17 (16) | 18 (18) |
| Turned 10 to 14 degrees | 17 (16) | 16 (16) |
| Several at once | 14 (9) | 14 (11) |
| Unusual lettering | 14 (12) | 13 (12) |

Two conditions lost one picture each (turned, unusual lettering). Low light and perspective gained.

## Results for 0.8.1, 2026-12-20
### Difficult photos, same 20 pictures for every version
Synthetic covers (10 English, 10 Hebrew; 18 in the catalog, 2 not), frozen catalog, `make_covers.py` and `run.py`. Right first result out of 18, and in brackets confident suggestions that were right:

| Condition | R0.6.3 | R0.6.4 | 0.8.1 |
|---|---|---|---|
| Out of focus | 14 (0) | 18 (9) | 17 (11) |
| Camera shake | 13 (0) | 17 (2) | 17 (2) |
| Glare | 5 (0) | 4 (0) | **13 (9)** |
| Perspective | 8 (0) | 12 (11) | **18 (15)** |
| Low light | 9 (0) | 12 (7) | **17 (16)** |
| Turned 10 to 14 degrees | 1 (0) | 4 (1) | **17 (16)** |
| Several at once | 1 (0) | 0 (0) | **14 (9)** |
| Unusual lettering | 10 (0) | 14 (11) | 14 (12) |

No version made a confident wrong suggestion here, and all rejected the two missing books. 0.8.0 had 8 in the turned condition; straightening the photo first raised it to 17. The scorer ignores a leading "The".

### Real cover art, live catalogs, National Library off as in production (`live2.js`, commit `2b05e55`)
| Set | First result right | Among the options | Confident and right | Confident and wrong | Median |
|---|---|---|---|---|---|
| English, new set `heldout3`, first run on 0.8.0 | 15 of 20 | 15 | 13 | **1** | 4.5 s |
| Same set after the fix, no longer unseen | 16 of 20 | 16 | 14 | 0 | 3.5 s |
| English, used for tuning | 34 of 40 | 36 | 30 | 0 | 4.5 s |
| Hebrew, used for tuning | 13 of 22 | 14 | 10 | 0 | 5.7 s |

The honest number for new English books is the first row. The wrong one: the cover of one novel advertises an earlier novel by the same author, and that one was suggested. Advertised titles are now ignored, and large text that a candidate cannot explain blocks a confident match.
Times are longer than for 0.7 (2.4 s and 1.7 s). The test ran in a hidden browser tab, and Open Library is now asked at most once a second, as it requests. The two causes were not separated.

### Cost on the device
| | Measured |
|---|---|
| First download | About 18.6 MB: text models 14.3, runtime 3.9, barcode 0.4. Plus Tesseract and its Hebrew data only when Hebrew is found |
| First scan after opening, files already on disk | 4 to 8 s on a shared 2-core machine, mostly starting the models |
| Next scans | 0.7 to 2 s |
| Next scans with the page slowed 4 times | 1.0 to 2.1 s. The text reader runs in a worker, which this setting does not slow, so a real phone will be slower |
| Peak memory of the browser process | About 630 MB after five scans. **Risk on older phones**, to check on a device |

When a scan does not succeed, the reader gets similar books, the recognized text in editable fields, ISBN entry, or another photo. Reports from the Lab hold text, scores and times, no image.
**Not measured:** any physical phone, real photos, Safari, battery.

### R0.7.0 results, earlier on 2026-12-20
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


## Limits
- Vertical titles on an upright cover, handwriting-style lettering and very stylized Hebrew are often missed.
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
| 0.8.1 | `feature/r07-production-readiness` | Source registry, Wikidata, straightening, recall of confirmed books |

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

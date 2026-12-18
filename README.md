# SerialReader
English-only personal reading library. Previously Reading Atlas; R0.6 cloud foundation in development.
Target: books.dormandel.com. Deploy dist as a static Cloudflare Pages project; no build step.
Local preview: python -m http.server 8080 --directory dist.
## Data
LocalStorage demo remains compatible with the original prototype. JSON backup and book-row CSV import/export. Read-only HTTPS CSV import requires CORS. Supported browsers can link and explicitly write local CSV files for this session; mobile fallback is manual import/export. Do not put personal library CSV, notes or credentials in a public repo.
## Book intake
Four modes: manual, camera/barcode photo with BarcodeDetector, uploaded cover photo and possible ISBN detection, supported book URLs. Open Library ISBN and edition lookups and Google Books volume links use public metadata endpoints; unknown URLs remain manual source links. Camera availability varies by browser. Cover OCR is not yet implemented.
## Cloud foundation
See [Firebase and Cloudflare setup](docs/FIREBASE_SETUP.md). Cloud configuration is intentionally null until the Spark project and rules are verified.

## Planned
IndexedDB storage migration and full snapshot restoration, series, quotes, mobile drag, original portfolio confetti, accessibility and cross-device QA, GitHub Issue UI. No dedicated server or challenge/timer feature.

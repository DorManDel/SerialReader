# SerialReader
English-only personal reading library. Previously Reading Atlas; R0.6 cloud foundation in development.
Target: books.dormandel.com. Deploy dist as a static Cloudflare Pages project; no build step.
Local preview: python -m http.server 8080 --directory dist.
## Data
LocalStorage demo remains compatible with the original prototype. JSON backup and book-row CSV import/export. Read-only HTTPS CSV import requires CORS. Supported browsers can link and explicitly write local CSV files for this session; mobile fallback is manual import/export. Do not put personal library CSV, notes or credentials in a public repo.
## Book intake
Four modes: manual, camera/barcode photo with ZXing or the phone's own detector, uploaded cover photo and possible ISBN detection, supported book URLs. Open Library ISBN and edition lookups and Google Books volume links use public metadata endpoints; unknown URLs remain manual source links. Camera availability varies by browser. Cover text is read on the device (PP-OCRv4, and Tesseract for Hebrew) and matched with public catalogs; only a few recognized words are sent, never the photo. See docs/SCANNER.md.
## Cloud foundation
See [Firebase and Cloudflare setup](docs/FIREBASE_SETUP.md). The public client configuration for the provisioned Spark project is set in the R0.6 preview branch. Production release remains blocked on deployed rules, invitations and live two-device verification.

## Planned
IndexedDB storage migration and full snapshot restoration, series, quotes, mobile drag, original portfolio confetti, accessibility and cross-device QA, GitHub Issue UI. No dedicated server or challenge/timer feature.

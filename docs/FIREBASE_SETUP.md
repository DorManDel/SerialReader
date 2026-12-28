# R0.6 Cloud setup and verification
## Firebase (Spark only)
1. In https://console.firebase.google.com/ create a project named SerialReader; keep Spark, disable Analytics (optional), no card, no Storage/Functions/SMS.
2. Create a Firestore Standard (Native) database in a suitable region (region choice is permanent). Start in production locked mode. In Rules, paste firestore.rules and publish only after emulator tests pass.
3. Google provider and Web app setup were reported complete by the owner. The public client configuration for `serialreader-15f6e` is set in `dist/firebase-config.js`; no admin credentials. Keep the existing Spark plan. Verify the provider and Firebase-only API key restrictions in the console.
4. Add exact trusted hostnames in Authentication > Settings > Authorized domains. Do not add broad wildcards. Set preview auth domains only for explicitly trusted previews. Google popup may require browser accommodation; mobile test before launch.
5. Sign in with each intended Google account once. The app denies access until invited. In Authentication > Users copy each UID. In Firestore create members/{UID} with active (boolean) true. Never put actual UIDs or emails in GitHub. Do not create a shared account. Revoke by setting active false. No client can modify these records.
6. Confirm membership read, then login, empty library, import explicit JSON or CSV, edit, open the other device, wait for server confirmation. Test unknown account sees Access denied. Never upload demo books automatically.
7. Default in-memory Firestore cache avoids private persistent browser data. Temporary disconnection can queue writes if the page stays open; closing before sync may lose edits. The UI warns on unload. Persistent trusted-device offline mode is a later feature.
8. Cloud mode stores books independently, plus preferences. Only changed fields are updated for existing books; concurrent edits to the same field remain last-write-wins. Images are HTTPS URLs only; no blob storage. JSON export/CSV still work. Messages, quotes/series models and full restore remain separate backlog items.
## Cloudflare Pages
- Existing FREE project: `serialreader`, production branch `main`, output `dist`, framework none, root `/`, no build command (static files). The current production URL is `https://serialreader.pages.dev/`. Keep `main` unchanged. Preview branch control was verified and narrowed to `feature/r06-firebase-sync` in Cloudflare. The existing production deployment remains on main (`938c0f8`, R0.5). Run GitHub Actions QA as the release gate; do not publish production before approval and live verification. Never select Workers paid add-ons.
- Preview branch first. In Pages > Deployments, copy the exact stable branch preview hostname (expected `feature-r06-firebase-sync.serialreader.pages.dev`, verify in dashboard). Add only that hostname to Firebase Authorized domains for preview login. No private data is embedded in static frontend; demo is not account data.
- Add custom domain books.dormandel.com from Pages custom domains, using existing controlled zone. Verify HTTPS and authorized Firebase domains. Do not replace existing unrelated DNS records.
- Public GitHub issues are public: report only sanitized technical metadata after user review.
## How to run
npm test
npm ci --ignore-scripts
npm run test:rules
python -m pip install playwright
python -m playwright install chromium
python tests/browser-smoke.py
## Release gate
- Configured commit `8f00cf0` passed unit, rules emulator and local Chromium CI on both push and pull request. Exact invite-only rules were published to the real Spark Firestore in me-west1; Google provider and production hostname were verified. Local Chromium stubs cloud config to exercise local mode, not live Google Auth. Invitations, preview deploy, two-device sync and unauthorized-account denial still need verification. Keep PR #2 draft until then.
Emulator rules + browser checks, Firebase invite-only, actual two-device sync/reconnect, no unauthorized access, verified DNS and HTTPS. Never activate billing to unblock a test.

### Git integration recovery
The Cloudflare GitHub App was missing SerialReader from its selected repositories. Added only `DorManDel/SerialReader`, preserving the existing selection. The disconnected warning cleared in Pages settings. A fresh preview-only push verifies automatic deployments; production remains unchanged.

## R0.6.1 intake and reliability follow-up
- Both intended Google accounts have separate allowlisted membership documents. No account identifiers or personal books are committed. Confirm sign-in from the second physical device.
- Owner cloud JSON backup exported and privately saved outside GitHub before testing. JSON exports have unique timestamped filenames. Import currently merges book rows and skips duplicates; it is not a full point-in-time restore.
- Add book supports exact ISBN with Google Books fallback, title/author catalog search across Open Library and Google Books, editable candidate selection and cover URL. Non-ISBN codes (including Danacode) are not valid ISBNs. Hebrew and English OCR uses lazy-loaded Tesseract 5.1.1 with an integrity-pinned entry script, worker and core versions; language data comes from the OCR vendor. Images are processed locally; only user-submitted title/author queries go to catalog services. Live mobile OCR and Israeli catalog coverage require verification. If no online cover exists, local photo may be retained in local mode; cloud mode remains HTTPS-only and does not upload photos.
- Multi-book shelf segmentation, Danacode catalog integration, and persistent photo storage remain future work.
### Offline and conflict design (not enabled yet)
Firestore confirmed server state is authoritative per user. Keep local state isolated by UID and never import demo data silently. Current pending writes are in-memory: don't close or sign out before Synced; export JSON before risky tests. Next step: opt-in trusted-device IndexedDB outbox per UID, operation IDs, base field values and revisions, retry with backoff, explicit conflicts (same field), tombstones for deletion, and clear or lock private cache on account switch. Different field changes should merge; never overwrite a full collection. Require offline restart, reconnect, simultaneous edit, same-field conflict, account switch and restore tests. Do not turn on Firestore persistent cache globally because it can retain private data across sessions. Separate private JSON snapshot backups are not the same as sync; do not restore automatically over newer cloud records. Spark only; no paid services or public export.

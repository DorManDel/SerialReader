# R0.6 Cloud setup and verification
## Firebase (Spark only)
1. In https://console.firebase.google.com/ create a project named SerialReader; keep Spark, disable Analytics (optional), no card, no Storage/Functions/SMS.
2. Create a Firestore Standard (Native) database in a suitable region (region choice is permanent). Start in production locked mode. In Rules, paste firestore.rules and publish only after emulator tests pass.
3. In Authentication, enable Google provider and set support email. Register a Web app, then set the public config object in dist/firebase-config.js; no service account private keys or admin credentials.
4. Add exact trusted hostnames in Authentication > Settings > Authorized domains. Do not add broad wildcards. Set preview auth domains only for explicitly trusted previews. Google popup may require browser accommodation; mobile test before launch.
5. Sign in with each intended Google account once. The app denies access until invited. In Authentication > Users copy each UID. In Firestore create members/{UID} with active (boolean) true. Never put actual UIDs or emails in GitHub. Do not create a shared account. Revoke by setting active false. No client can modify these records.
6. Confirm membership read, then login, empty library, import explicit JSON or CSV, edit, open the other device, wait for server confirmation. Test unknown account sees Access denied. Never upload demo books automatically.
7. Default in-memory Firestore cache avoids private persistent browser data. Temporary disconnection can queue writes if the page stays open; closing before sync may lose edits. The UI warns on unload. Persistent trusted-device offline mode is a later feature.
8. Cloud mode stores books independently, plus preferences. Only changed fields are updated for existing books; concurrent edits to the same field remain last-write-wins. Images are HTTPS URLs only; no blob storage. JSON export/CSV still work. Messages, quotes/series models and full restore remain separate backlog items.
## Cloudflare Pages
- Create a FREE Pages project using Git integration from DorManDel/SerialReader. Production branch main; preview feature branches; build command npm test; output dist; framework none, root /. Node version 22. Cloudflare auto-publish of production should remain disabled until owner approves and rules verify. Never select Workers paid add-ons.
- Preview branch first. No private data is embedded in static frontend; demo is not account data.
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
Emulator rules + browser checks, Firebase invite-only, actual two-device sync/reconnect, no unauthorized access, verified DNS and HTTPS. Never activate billing to unblock a test.

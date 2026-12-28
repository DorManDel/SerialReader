# Recovery checkpoint | 2026-12-20
| What | Reference | Verified |
|---|---|---|
| Production R0.5 | branch `checkpoint/2026-12-20-production-r05` = `938c0f8` = `main` | All 13 live files on serialreader.pages.dev match this commit by SHA-256. A fresh clone from GitHub matches too. |
| PR #2 preview R0.6.3 | branch `checkpoint/2026-12-20-preview-r063` = `1319552` | Commit recorded |
| PR #3 + PR #4 | branch `checkpoint/2026-12-20-r064-docs` = `6cf74ca` | Commit recorded |
| Production design | `docs/recovery/2026-12-20/*.jpg`, demo books only | Captured from the verified files at 1440, 768 and 390 px |
| Scanner Lab R0.6.6 | `labs/scanner/archive/` | SHA-256 0be6af3f... unchanged |
| R0.7 before the sync rewrite | branch `checkpoint/2026-12-20-r07-before-sync` = `2523583` | Commit recorded |
| R0.7 before the QA project | branch `checkpoint/2026-12-20-r07-before-qa` = `f6fad4f` | Commit recorded |
| R0.7 before the personal release work | branch `checkpoint/2026-12-21-r07-before-personal-release` = `21f481f` | Commit recorded |
| R0.7 before scanner 0.9 and the dialog fixes | branch `checkpoint/2026-12-20-r07-before-scanner-09` = `1382cab` | Commit recorded |
| Private library (Firestore) | **No backup made by Claude** | Needs Dor: see "Your library" below |

Checkpoints are branches because Claude's environment cannot push tags. Do not commit to them.
No live data, rules, Firebase setting or Cloudflare setting was changed in this work. R0.7 does not change the Firestore rules or the saved book format.

## Five separate things to recover
| What | Where it lives | How to bring it back |
|---|---|---|
| Source | Git, checkpoint branches | Check out the branch |
| Website | Cloudflare deployments | Rollback below |
| Library | Firestore, or this browser in local mode | JSON backup |
| Custom covers | Only the device where they were added | Included in the JSON backup made **on that device** |
| Changes not sent yet | The device that made them | Included in a backup made on that device |

## Your library: export before any live test (Dor, 2 minutes)
1. On the device you use most, open https://feature-r06-firebase-sync.serialreader.pages.dev/ and sign in. Wait for "Synced".
2. Data & sync > JSON backup. The second account does the same on its own device.
3. If you also have books on https://serialreader.pages.dev/, export there too. It is a separate library.
4. Keep the files in a private place. Never in this repository.

## Backup format, version 2
`format`, `version`, `createdAt`, `contents` (counts) and a SHA-256 `checksum`, then books, goal, themes, view, custom covers, confirmed scans and open choices. Older files without a version still open. A newer version is refused with a message.
Importing shows what is new, unchanged and different before anything happens. Existing books change only if you tick the box, and a backup of the current library is downloaded first. A damaged file is flagged.
`tests/durability.py` and `tests/covers.py` prove this with invented data only.

## Configuration to keep (no secrets)
- Cloudflare Pages project `serialreader`: production branch `main`, output `dist`, no build command, preview branches limited to `feature/r06-firebase-sync` and `feature/r07-production-readiness`.
- Firebase project `serialreader-15f6e`, Spark plan, Firestore in me-west1, Google sign-in, invite list in `members/{uid}`. Rules: `firestore.rules`.

## Rollback
1. Cloudflare dashboard > Workers & Pages > serialreader > Deployments > the production deployment of `938c0f8` > Rollback.
2. Revert the merge on `main` with a new commit. Do not force-push.
3. Check: the SHA-256 of `/app.js` equals the value in `docs/recovery/2026-12-20/production-sha256.txt`.

Tested locally in Chromium: R0.5 to R0.7 and R0.7 back to R0.5 on the same browser data keep books, notes and goal. After a rollback, custom covers stay stored but are not shown, because R0.5 does not know them.
Cloud accounts see only local books after a rollback to R0.5, which has no sign-in. Firestore data is untouched.

## Before production
- [ ] JSON backup by each signed-in account, opened once to confirm it lists the books
- [ ] Release checklist in docs/RELEASE_PLAN.md

## QA project
`serialreader-qa` holds invented books only, so it has no backup. To rebuild it, follow QA_ENVIRONMENT.md and import `tests/fixtures/qa-library-a.json` and `-b.json`. To stop all cloud use in previews, empty the `qa` block in `dist/firebase-config.js`: previews then run locally. Production is not involved in either step.

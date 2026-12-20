# Recovery checkpoint | 2026-12-20
| What | Reference | Verified |
|---|---|---|
| Production R0.5 | branch `checkpoint/2026-12-20-production-r05` = `938c0f8` = `main` | All 13 live files on serialreader.pages.dev match this commit by SHA-256. A fresh clone from GitHub matches too. |
| PR #2 preview R0.6.3 | branch `checkpoint/2026-12-20-preview-r063` = `1319552` | Commit recorded |
| PR #3 + PR #4 | branch `checkpoint/2026-12-20-r064-docs` = `6cf74ca` | Commit recorded |
| Production design | `docs/recovery/2026-12-20/*.jpg`, demo books only | Captured from the verified files at 1440, 768 and 390 px |
| Scanner Lab R0.6.6 | `labs/scanner/archive/` | SHA-256 0be6af3f... unchanged |
| Private library (Firestore) | **No backup made by Claude** | Needs Dor: sign in, Data & sync, JSON backup, keep it outside Git |

Checkpoints are branches because Claude's environment cannot push tags. Do not commit to them.
No live data, rules, Firebase setting or Cloudflare setting was changed in this work. R0.7 does not change the Firestore rules or the saved book format.

## Configuration to keep (no secrets)
- Cloudflare Pages project `serialreader`: production branch `main`, output `dist`, no build command, preview branches limited to `feature/r06-firebase-sync`.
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

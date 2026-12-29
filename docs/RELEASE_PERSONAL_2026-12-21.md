# Personal release candidate, 2026-12-21

PR #7, branch `feature/r07-production-readiness`. Not merged. Production unchanged: `main` = `938c0f8`.
Preview (QA project, invented data only): https://feature-r07-production-readi.serialreader.pages.dev/

## What a release changes
- Only the site files. Merging PR #7 into `main` makes Cloudflare publish `dist/` to https://serialreader.pages.dev/.
- **Firestore rules: unchanged.** No rules deploy, no new fields in the cloud.
- Production members: two accounts are active (`members/*`, checked read-only on 2026-12-21). Dor confirms they are his and his partner's.
- Billing: Spark plan in both projects, nothing enabled.

## Before approving (Dor)
1. Download a backup from the current production site: Data & sync > JSON backup. Keep it outside the browser.
2. On the preview, sign in with Google and test with invented books: add by search, add by scan, edit, cover, progress, wishlist, favorite, delete and restore from trash, Undo, Backup now.
3. Optional: the partner signs in once on the preview, so her QA account can be approved and two-device sync tested.

## Release
1. PR #7 targets `feature/r07-covers`, not `main` (found 2026-12-23). After approval: change PR #7's base to `main` and check it lists 95 commits and CI passes, then merge. Cloudflare deploys in about a minute. PRs #2–#6 are then included and can be closed.
2. Open https://serialreader.pages.dev/, reload once. Data & sync should show "Synced" and the same number of books as before.
3. Make one Backup now on each device.

## Rollback
- Site: in Cloudflare Pages, roll back to the previous production deployment, or reset `main` to `938c0f8` (branch `checkpoint/2026-12-20-production-r05`). Data in Firestore is not touched by either.
- Data: restore the backup file from step 1 through Data & sync > Import data. The preview shows what would change, merges by default, and makes a safety copy first.

## Checkpoints
- `checkpoint/2026-12-20-production-r05` = `938c0f8` (production)
- `checkpoint/2026-12-21-r07-before-personal-release` = `21f481f` (before today's work)

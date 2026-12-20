# Release plan R0.7 (needs Dor's explicit approval)
Review order, each PR against the one before it: #2 Firebase, #3 scanner fix, #4 decisions, then the R0.7 scanner, covers and readiness PRs.

## Gates
| Gate | Automated (CI, emulators) | Live |
|---|---|---|
| Uninvited account sees nothing | Pass | Pass earlier, PR #2 |
| Second account isolated both ways | Pass | **Open**: second person signs in on their own phone |
| Two devices, live updates both ways | Pass | **Open**: physical second device |
| Offline edit with the page open, then reconnect | Pass | **Open**: airplane mode on a phone |
| Offline edit, page closed and reopened, then reconnect | Pass | **Open** |
| Same detail edited on two devices, both reconnect orders | Pass | **Open** |
| Delete against edit; a deleted book does not return | Pass | **Open** |
| Second account on the same device; untrusted device keeps nothing | Pass | **Open** |
| Deletion reaches the other device only for that book | Pass | **Open**: the QA book |
| Revoked member cannot write | Pass | Not tested |
| Reading progress controls | Pass in Chromium at 1440 and 360 px | **Open** on a phone |
| Backup and restore: books, separate editions, covers, goal, themes | Pass, local mode | **Open**: cloud account |
| Custom cover stays local and survives remote changes | Pass | **Open** |
| Scanner on real phones, Hebrew and English | Not possible | **Open**: 20 books, see SCANNER.md |
| Library screens unchanged (D12) | Pass: pixel comparison with the R0.6.4 build at three sizes | Dor's review |

## Preview
Expected addresses once the branch is allowed in Cloudflare: https://feature-r07-production-readiness.serialreader.pages.dev/ and `/scanner-lab.html`. Not live yet. Check there: the sync label says "Test preview, local only", the library is empty or demo, and the Lab reports version 0.8.1.

## Deploy
1. Backups in docs/RECOVERY.md are done. All live gates above are checked or waived in writing by Dor.
2. Merge the stack in order. Cloudflare deploys `main`.
3. Check `/sw.js` shows the new cache name, then scan one barcode, add one cover, and sign in on one device.
4. If any check fails, roll back first and investigate after.

## Faster option (conflicts with D9, so only Dor can choose it)
The same build with `window.SERIALREADER_FIREBASE_CONFIG = null` runs in local mode only. Scanner and covers could ship before the sync gates close.

# Test environment | 2026-12-20
| | Production | Test |
|---|---|---|
| Address | https://serialreader.pages.dev/ | https://feature-r07-production-readi.serialreader.pages.dev/ |
| Firebase project | `serialreader-15f6e` | `serialreader-qa` |
| Plan | Spark | Spark, no billing account |
| Data | Real libraries | Invented books only |

## Why a preview cannot reach production data
1. `dist/env.js` allows the production project on two listed addresses only: production and the old PR #2 preview. Every other address of this site gets the test project, and any other host gets none.
2. `dist/firebase-config.js` returns nothing if the test setup is missing, empty or names another project. There is no fallback. `tests/smoke.cjs` tests each of these cases.
3. The production project does not list the preview among its allowed sign-in domains. Checked on 2026-12-20.
4. The projects have separate accounts and databases. Being invited to one gives nothing in the other.

## Setup, if it ever has to be rebuilt
1. Firebase: new project, Gemini and Analytics off. Register a web app without Hosting and copy its public configuration to `dist/firebase-config.js`.
2. Authentication: turn on Google only. Add the exact preview address to the authorized domains.
3. Firestore: Standard, `me-west1`, locked mode. Publish `firestore.rules` from this repository unchanged. No scheduled backups, they need billing.
4. Each tester signs in once and sees "Access denied". Copy the UID from Authentication, then create `members/{UID}` in Firestore with `active` = true (boolean). Never write UIDs or emails in this repository.
5. Import the invented library of that account: `tests/fixtures/qa-library-a.json` or `-b.json`.

The address `7d2d072c.serialreader.pages.dev` is a frozen build used as a second device on one computer. Browsers keep the storage of the two addresses apart. Remove it from the authorized domains when testing ends.

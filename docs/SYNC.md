# How sync works (R0.7)
Firebase Authentication and Firestore on the free Spark plan, invited accounts only. The rules in `firestore.rules` did not change.
Code: `dist/sync-core.js` (pure merge), `dist/cloud-sync.js` (device copy, sending, sign-in).

## The idea
Each device keeps three things per account in IndexedDB: the library as you see it, the last version agreed with the server, and open choices. What is waiting to be sent is the difference between the first two. It is not a list of actions, so sending twice changes nothing and closing the page loses nothing.

| Situation | Result |
|---|---|
| Two devices change different details of a book | Both are kept |
| Two devices change the same detail | The server value is shown, yours is kept, and you choose. Minutes and notes can keep both |
| You go back in pages | Saved like any other edit. The highest page never wins by itself |
| Deleted there, edited here (or the reverse) | You choose |
| A device was away while a book was deleted | The book does not come back |
| Wrong clock on a device | No effect. Clocks are not compared |
| The answer to a write is lost | It is checked again. No duplicate |
| Two tabs | One talks to the server, the others follow |
| The server refuses one change | It stays on the device, the rest continue |

Every write runs in a transaction that checks that the details being changed still have the value this device started from. Custom covers are separate and are never touched by sync.

## Trusted device (P9, P10)
The sign-in screen has "This is my device", on by default. On: you stay signed in and the library is stored on the device. Off: you are signed out when the browser session ends, and nothing is stored.
Signing out deletes this account's copy from the device. If changes have not been sent, it warns first and offers a backup. If access is revoked, the library is hidden at once and unsent changes can still be downloaded until sign-out.
The copy on the device is not encrypted. Anyone who can unlock the phone or computer and use that browser can read it.

## Limits
- If one device deletes a book in the moment before another has heard that its own edit was saved, that other device asks whether to keep the book. Nothing is lost, but the question is not needed. Seen in CI on a slow machine.
- The app must be open to send. Browsers do not reliably run sync for a closed page.
- One tab per account needs the Web Locks API. Older browsers let every tab connect, which is safe but wasteful.
- Emulators and Chromium only so far. Live gates are in RELEASE_PLAN.md.

## Tests
`npm test` (merge), `npm run test:sync` (real Firebase SDK and emulators, two devices, runs in CI). `FAKE=1 python tests/sync-e2e.py` runs the same scenarios in about a minute without Java, as a development aid only.

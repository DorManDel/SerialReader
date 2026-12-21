# Bug reports (2026-12-21)

`dist/bugs.js`. Settings > Help > Report a bug, and Data & sync > Report a bug. The public GitHub link was removed from the app.

- The form asks for type, area, what happened and optional steps.
- A diagnostic summary is shown in the form before saving and can be left out: scanner version, environment, page, view, screen size, OS, browser, online state, sync phase, number of waiting changes, number of books.
- Never included: book titles, notes, photos, emails, account ids, tokens, logs, addresses.
- Reports get an id (`SR-YYMMDD-XXXX`), stay on this device (up to 50), and can be copied or downloaded to send.

## Not done yet
Sending. The ECG Studio pattern (Formspree) needs a new form endpoint created by Dor; the free plan has a monthly limit. The better long-term home is a `feedback` collection in Firestore, writable only by members for their own reports, which needs a rules change and tests. Either way: text only, the user's explicit tap, a pending queue when offline, and a local copy kept.

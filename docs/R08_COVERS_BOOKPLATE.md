# R0.8: covers on every device, bookplate, page hint (2026-12-28)

Approved by Dor: D19 (covers on all of a user's devices), D20 (Anna's bookplate). Built on the Preview first.

## Covers in the account
- One Firestore document per cover: `users/{uid}/covers/{bookId}` = `{image, updatedAt}`. `image` is a WebP (JPEG where WebP cannot be written) of at most 600x900, under 700,000 characters, or `''` for "no cover".
- Free plan: Cloud Storage now needs the Blaze plan, so images live in Firestore (1 GiB free storage).
- `covers.js`: every local change is queued (`serialreader-cover-outbox:<scope>` in localStorage) and sent when connected. A cover made before sync existed is sent once. A cover that was in the account and is gone there was removed on another device and is removed here. Last saved wins.
- Private: only the owner can read or write; nobody else, signed in or not.

## Bookplate
- The image is not in this public repository. It is placed once in the owner's own account in the Firebase console: `users/{uid}/assets/bookplate` = `{image: "data:image/webp;base64,..."}`. The app can read it and never write it.
- Without an image, nothing is shown.
- On first open with an image, one question: where (book's first page, or a corner of the cover) and whether new books are stamped automatically. Kept in the synced preferences as `bookplate: {place, auto, asked}`; changeable in Settings.
- Each stamped book has `stamped: true`. Stamping plays a short press animation, skipped with reduced motion.

## Smaller changes
- A page count from a record of the work in general ("any edition") is offered beside Total pages, filled only on tap. Counts from a specific edition, or confirmed before on this device, are filled as before.
- "Search Google" opens Google Images in a new tab with title and author; Google does not allow its pages inside other sites. "Paste" takes a copied image or image link.
- A printed ISBN next to the Hebrew label מסת"ב now counts, like one next to "ISBN".

## Rules (additions only)
`stamped` on books, `bookplate` in preferences, `users/{uid}/covers/{bookId}`, read-only `users/{uid}/assets/{name}`. Tests: `tests/firestore-rules.mjs`, `tests/r08.py`.
Production rules change only with Dor's approval at release.

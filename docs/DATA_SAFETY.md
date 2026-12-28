# Data safety (personal release, 2026-12-21)

Sync keeps devices alike. It is not a backup. These features live in `dist/safety.js` and add to backup format version 2; they do not replace it.

| Feature | Where | What it does | Limits |
|---|---|---|---|
| Backup now | Data & sync | Downloads a full backup file (books, goal, themes, custom covers, confirmed scans, knowledge base, open choices, checksum). Works offline. | The file is the real safety copy. |
| Sync now | Data & sync, signed in | Sends waiting changes at once. Shows waiting changes, open choices and last sync time. | It does not import or overwrite. |
| Daily snapshots | IndexedDB `serialreader-safety`, per account | One snapshot on each day with changes, checked against its checksum before it is kept. Keeps 7 days, then one a week for 4 weeks, one a month for 12 months. Older ones are removed only after a newer valid one exists. Download or restore from Data & sync; a restore goes through the normal preview and merge. | Kept in this browser only. The browser can clear it. Nothing runs while the app is closed. |
| Trash | IndexedDB, per account | Deleting moves the book and its custom cover into the trash first. If that fails, nothing is deleted. Restorable for 30 days from Data & sync. | Restored as a new book, so the deletion that other devices saw is never undone by itself. A book deleted on another device is not in this device's trash. |
| Undo | Toast button, Ctrl+Z / Cmd+Z | Undoes the last add, edit or delete made here. An edit puts back only the fields it changed, and only where nothing changed them since; the others are kept and the user is told. | One step. No Redo yet. Not for imports or restores; those make a safety copy first. |

Not done yet, in the backlog: private Google Drive backups (opt-in, `drive.file` scope only), Redo and a longer history, a trash shared between devices.

Tests: `tests/personal.py` (undo, trash, snapshot, backup checksum, snapshot restore preview), `tests/durability.py` (restore, damage, safety copy).

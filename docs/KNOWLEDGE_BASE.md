# Book Knowledge Base, first version (2026-12-21)

`dist/kb.js`. Bibliographic facts the user confirmed, kept apart from reading data.

- **Stored:** title, subtitle, author, publisher, year, language, pages, ISBN, other codes (store or Danacode barcodes confirmed with the book), series, genres, cover link, source, source link, level (`work` = any edition, `edition` = one printed book), first and last confirmation time, ids of library books it belongs to.
- **Never stored:** notes, progress, ratings, dates read, photos, account details.
- **Where:** IndexedDB `serialreader-kb`, one scope per account (`local` or `u-<uid>`). Not synced between devices yet. Included in the JSON backup as `knowledge`, merged on restore, never replaced wholesale.
- **When written:** when a book is added through the form (any path: manual, search, scan, link) and when a book is edited. A later confirmation wins field by field; a field it lacks keeps the earlier value.
- **When read:** before any catalog, in title search; when a barcode is not an ISBN; in book details ("Catalog details").
- **Matching:** every typed word must match a stored title or author word: exactly, as a prefix (3+ letters), or with one letter wrong (4+ letters). Hebrew final letters and Russian ё are folded. An ISBN typed into the title box matches too. Works offline.
- **Deleting a book keeps its facts.**

## Next steps (backlog)
1. Sync the knowledge base per account (Firestore needs a rules review), so both devices benefit.
2. Separate works, editions and translations in the schema (tables proposed in `docs/agents/PERSONAL_RELEASE_2026-12-21.md`).
3. A Python and SQLite tool that builds a small, versioned subset from Open Library and Wikidata dumps for Hebrew, English and Russian, loaded on demand.

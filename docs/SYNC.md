# Sync architecture decision (proposed)
Do not store personal libraries, personal messages or data snapshots in the public GitHub repository. Static deployment can remain public; private data must require authorization against the cloud store itself.
Recommendation: Firebase Authentication + Cloud Firestore for its optional offline persistence and automatic synchronization. Configure explicit invited users, per-library membership, reader/partner permissions, Security Rules tests, per-book records, updatedAt/server timestamps and revision/conflict policy. The reader owns the library. Partner can compose private messages scoped to authorized recipient; do not grant partner permission to change the library unless requested.
Offline edits must show pending status; confirmed server acknowledgements drive synced state. Use separate book, quote, series and message documents to avoid global overwrite. Multiple changes to the same document may resolve last-write-wins by default; test and define conflict handling. Keep CSV import/export for interoperability and JSON versioned snapshots for recoverability. Backups must be private and validated.
Before enabling: account onboarding, authorization tests across accounts, in-app read/unread and dismissal, offline reconnect, device A/B edits, restore rollback, delete propagation and session/signout behavior. No remote messaging or cloud data functionality is active at this stage.
References:
- https://firebase.google.com/docs/firestore/manage-data/enable-offline
- https://firebase.google.com/docs/firestore/security/get-started
- https://supabase.com/docs/guides/database/postgres/row-level-security

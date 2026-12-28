"use strict";
/* Where is this copy running, and which Firebase project may it use?
   production: only the two listed hosts. qa: every other address of this site, with test data only. none: anywhere else.
   There is no fallback from qa to production. If the QA setup is missing, a preview stays local. */
(root=>{
const host=root.location?.hostname||'',production=host==='serialreader.pages.dev',local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host),preview=host.endsWith('.serialreader.pages.dev');
root.SERIALREADER_ENV=Object.freeze({
 name:production?'production':preview?'preview':local?'local':'other',
 backend:production||host==='feature-r06-firebase-sync.serialreader.pages.dev'?'production':preview?'qa':'none',
 /* D17 (Dor, 2026-12-28): the National Library catalog is on everywhere. Personal use by two people, one search per user action,
    source shown. A request for written terms stays open (docs/SOURCES_2026-12-21.md). To turn it off: false. */
 nli:production||preview||local});
})(typeof window!=='undefined'?window:globalThis);

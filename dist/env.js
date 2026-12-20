"use strict";
/* Where is this copy running? Only listed hosts may reach the real Firebase project.
   Previews and unknown hosts run in local mode, so a test can never touch the real library. */
(root=>{
const host=root.location?.hostname||'',production=host==='serialreader.pages.dev',local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host),preview=host.endsWith('.serialreader.pages.dev');
root.SERIALREADER_ENV=Object.freeze({
 name:production?'production':preview?'preview':local?'local':'other',
 cloud:production||host==='feature-r06-firebase-sync.serialreader.pages.dev',
 /* P11: the National Library catalog is experimental and stays off in production until its terms are confirmed. */
 nli:preview||local});
})(typeof window!=='undefined'?window:globalThis);

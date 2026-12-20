// Public Firebase Web App configurations for SerialReader. Not admin credentials.
// Firestore security depends on the deployed invite-only rules, not this metadata.
// env.js decides which one this address may use. They are separate projects with separate accounts and data.
window.SERIALREADER_FIREBASE_CONFIG = (backend => {
  const production = {
    "apiKey": "AIzaSyB6hszX1qCvKzl8VqN8UcxWnXIuRTj9ZZ0",
    "authDomain": "serialreader-15f6e.firebaseapp.com",
    "projectId": "serialreader-15f6e",
    "storageBucket": "serialreader-15f6e.firebasestorage.app",
    "messagingSenderId": "354884193737",
    "appId": "1:354884193737:web:a02f614e284d9dec83ec18"
  };
  const qa = {
    "apiKey": "AIzaSyASzLNUH4ldW1CKVra7UeA-5dJ6_oNTknI",
    "authDomain": "serialreader-qa.firebaseapp.com",
    "projectId": "serialreader-qa",
    "storageBucket": "serialreader-qa.firebasestorage.app",
    "messagingSenderId": "388615235185",
    "appId": "1:388615235185:web:e5d424454febb700f25dd0"
  };
  if (backend === 'production') return production;
  // Second lock: a QA slot that is empty or points at production gives no cloud at all.
  return backend === 'qa' && qa.projectId === 'serialreader-qa' ? qa : null;
})(window.SERIALREADER_ENV?.backend);

// Public Firebase Web App configuration for SerialReader. Not an admin credential.
// Firestore security depends on the deployed invite-only rules, not this metadata.
window.SERIALREADER_FIREBASE_CONFIG = {
  "apiKey": "AIzaSyB6hszX1qCvKzl8VqN8UcxWnXIuRTj9ZZ0",
  "authDomain": "serialreader-15f6e.firebaseapp.com",
  "projectId": "serialreader-15f6e",
  "storageBucket": "serialreader-15f6e.firebasestorage.app",
  "messagingSenderId": "354884193737",
  "appId": "1:354884193737:web:a02f614e284d9dec83ec18"
};
/* Real project only on approved hosts; see env.js. */
if(window.SERIALREADER_ENV&&!window.SERIALREADER_ENV.cloud)window.SERIALREADER_FIREBASE_CONFIG=null;

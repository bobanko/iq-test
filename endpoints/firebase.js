export { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
export {
  getAnalytics,
  logEvent,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-analytics.js";
export {
  getFirestore,
  query,
  where,
  orderBy,
  limit,
  collection,
  getDocs,
  getDoc,
  addDoc,
  doc,
  setDoc,
  deleteDoc,
  Timestamp,
  serverTimestamp,
  getCountFromServer,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

export {
  getAuth,
  signInAnonymously,
  updateProfile,
  updateEmail,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  //   EmailAuthProvider,
  linkWithCredential,
  linkWithRedirect,
  linkWithPopup,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";

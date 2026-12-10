import {
  doc,
  getAuth,
  getDoc,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "./firebase.js";
import { db } from "./firebase.init.js";

// Admins sign in with Google. A user is an admin when admins/{uid} exists:
// those docs are added by hand in the Firebase console, firestore.rules
// lets a user read only their own one, and the rules check it on every admin action.

export async function isAdmin(user = getAuth().currentUser) {
  if (!user || user.isAnonymous) return false;

  try {
    const snapshot = await getDoc(doc(db, "admins", user.uid));
    return snapshot.exists();
  } catch {
    return false;
  }
}

export async function signInAdmin() {
  const { user } = await signInWithPopup(getAuth(), new GoogleAuthProvider());
  return user;
}

export function signOutAdmin() {
  return signOut(getAuth());
}

// calls back with { user, isAdmin } now and on every sign in / out
export function onAdminStateChanged(callback) {
  return onAuthStateChanged(getAuth(), async (user) => {
    callback({ user, isAdmin: await isAdmin(user) });
  });
}

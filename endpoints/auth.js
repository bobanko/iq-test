import { getAuth, signInAnonymously } from "./firebase.js";

export function getCurrentUser() {
  return getAuth().currentUser;
}

// the user of the restored session, or null; doesn't sign anyone in
export async function getSignedInUser() {
  const auth = getAuth();
  await auth.authStateReady();
  return auth.currentUser;
}

export function onAuthStateChanged(handler) {
  getAuth().onAuthStateChanged(handler);
}

// Signs in anonymously only when nobody is signed in:
// signInAnonymously would replace an admin's Google session with a new anon user.
export async function signAnonUser() {
  const auth = getAuth();

  try {
    await auth.authStateReady(); // the saved session is restored asynchronously
    if (auth.currentUser) return auth.currentUser;

    const { user } = await signInAnonymously(auth);

    // Signed in..
    console.log("signed anon", user);

    return user;
  } catch (error) {
    const errorCode = error.code;
    const errorMessage = error.message;
    // ...

    console.log(errorMessage, errorCode);
    return null;
  }
}

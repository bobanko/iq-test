import { doc, getDoc, serverTimestamp, writeBatch } from "./firebase.js";
import { db } from "./firebase.init.js";
import { pickPublicProfile } from "./public-profile.js";

// user-data/{uid} is private (email, ip info, birth...): only its owner and admins can read it.
// For other players' name and country use public-profile.js.

export async function getUserData(userId) {
  const userData = await getDoc(doc(db, "user-data", userId));

  return userData.exists() ? userData.data() : null;
}

// saves the private profile and its public part (name, country) together
export async function updateUserData({ userId, userData }) {
  const batch = writeBatch(db);

  batch.set(
    doc(db, "user-data", userId),
    { ...userData, lastLogin: serverTimestamp() },
    { merge: true },
  );

  const publicProfile = pickPublicProfile(userData);
  if (Object.keys(publicProfile).length) {
    batch.set(doc(db, "public-profiles", userId), publicProfile, {
      merge: true,
    });
  }

  await batch.commit().catch((error) => {
    console.error("user profile update error", error);
  });
}

import { collection, doc, getDoc, getDocs, query, where } from "./firebase.js";
import { db } from "./firebase.init.js";

// What anyone may see about a player: name and country.
// Everything else (email, ip info, birth...) stays in the private user-data/{uid},
// readable only by its owner and admins, see firestore.rules.

const publicProfilesCol = collection(db, "public-profiles");

export const PUBLIC_PROFILE_FIELDS = ["displayName", "countryCode"];

export function pickPublicProfile(userData = {}) {
  return Object.fromEntries(
    PUBLIC_PROFILE_FIELDS.filter((key) => typeof userData[key] === "string").map(
      (key) => [key, userData[key]],
    ),
  );
}

export async function getPublicProfile(userId) {
  if (!userId) return null;

  const snapshot = await getDoc(doc(publicProfilesCol, userId));
  return snapshot.exists() ? snapshot.data() : null;
}

// { [userId]: profile } for many users, 30 ids per query (Firestore "in" limit)
export async function getPublicProfiles(userIds) {
  const ids = [...new Set(userIds.filter(Boolean))];
  const profiles = {};

  for (let i = 0; i < ids.length; i += 30) {
    const snapshot = await getDocs(
      query(publicProfilesCol, where("__name__", "in", ids.slice(i, i + 30))),
    );
    snapshot.docs.forEach((profileDoc) => {
      profiles[profileDoc.id] = profileDoc.data();
    });
  }

  return profiles;
}

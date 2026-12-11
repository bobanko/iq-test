import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "./firebase.js";
import { db } from "./firebase.init.js";
import { getCurrentUser } from "./auth.js";
import { getPublicProfile } from "./public-profile.js";

// Reviews anyone can read (landing, reviews.html): a public copy of a verdict
// from the result page, under the same id as the private feedback/{id}.
// No email, no ip info. Published right away, an admin can take it down (feedback.html).
// The shape is checked by firestore.rules.

const publicFeedbackCol = collection(db, "public-feedback");

export const PUBLIC_MESSAGE_MAX = 1000;

export async function publishFeedback(feedbackId, { message, reaction, countryCode }) {
  const user = getCurrentUser();
  const profile = (await getPublicProfile(user?.uid).catch(() => null)) ?? {};

  const review = {
    _userId: user?.uid ?? null,
    message: message.trim().slice(0, PUBLIC_MESSAGE_MAX),
    reaction,
    createdAt: serverTimestamp(),
  };
  // the rules take a missing field, not a null one
  const displayName = profile.displayName?.trim();
  if (displayName) review.displayName = displayName.slice(0, 100);
  const country = profile.countryCode || countryCode;
  if (typeof country === "string") review.countryCode = country;

  await setDoc(doc(publicFeedbackCol, feedbackId), review);
}

// newest first
export async function getPublicFeedback({ max = 500 } = {}) {
  const snapshot = await getDocs(
    query(publicFeedbackCol, orderBy("createdAt", "desc"), limit(max)),
  );
  return snapshot.docs.map((reviewDoc) => ({ id: reviewDoc.id, ...reviewDoc.data() }));
}

// admins only
export function unpublishFeedback(feedbackId) {
  return deleteDoc(doc(publicFeedbackCol, feedbackId));
}

import { collection, getDocs, query, where } from "./firebase.js";
import { db } from "./firebase.init.js";

// Reads for "challenge a friend" and the player page (docs/challenge-plan.md).
// Single-field queries: Firestore indexes them by itself.

const quizResultsCol = collection(db, "quiz-results");

function withIds(snapshot) {
  return snapshot.docs.map((resultDoc) => ({
    id: resultDoc.id,
    ...resultDoc.data(),
  }));
}

// every run of one player, newest first
export async function getResultsByUser(userId) {
  if (!userId) return [];

  const results = withIds(
    await getDocs(query(quizResultsCol, where("_userId", "==", userId))),
  );

  return results.sort(
    (a, b) =>
      (b.datePassed?.toMillis?.() ?? 0) - (a.datePassed?.toMillis?.() ?? 0),
  );
}

// runs that answer any of these results, 30 ids per query (Firestore "in" limit)
export async function getChallengeReplies(resultIds) {
  const ids = [...new Set(resultIds.filter(Boolean))];
  const replies = [];

  for (let i = 0; i < ids.length; i += 30) {
    const snapshot = await getDocs(
      query(quizResultsCol, where("challengeOf", "in", ids.slice(i, i + 30))),
    );
    replies.push(...withIds(snapshot));
  }

  return replies;
}

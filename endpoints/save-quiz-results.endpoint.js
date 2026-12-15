import { collection, doc, serverTimestamp, setDoc } from "./firebase.js";
import { db } from "./firebase.init.js";
import { getCurrentUser } from "./auth.js";

// challengeOf: id of the result this run answers ("challenge a friend"), optional
export async function saveQuizResults({ quizResults, seed, stats, challengeOf }) {
  // set

  const user = await getCurrentUser();

  const quizResultRef = doc(collection(db, "quiz-results"));

  await setDoc(quizResultRef, {
    _userId: user.uid,
    datePassed: serverTimestamp(),

    seed,
    stats, //answered,correct,wrong iq etc...
    // firestore.rules check it's a result of the same test
    ...(challengeOf && { challengeOf }),
    // to keep it at the end in firebase doc
    zAnswers: quizResults,
  });

  console.log("quizResultRef written with ID: ", quizResultRef.id);

  return quizResultRef.id;
}

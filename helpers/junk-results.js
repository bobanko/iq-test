import { TESTER_USER_IDS } from "../configs/testers.config.js";

// ===== Junk runs =====

// Runs that say nothing about the player: clicked through at random, abandoned early,
// or the developer's own test runs.
// On the data (Dec 2026) real runs take 8+ s per answer, click-throughs under 2 s,
// so the threshold sits between them with room on both sides.

// fewer answered questions than this share of the test: abandoned run
export const MIN_ANSWERED_SHARE = 0.5;
// median time per answered question below this: clicked through
export const MIN_MEDIAN_ANSWER_MS = 4_000;

// per-answer timeSpent in zAnswers is stored in tenths of a second
const DS_TO_MS = 100;

function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

// time per answered question; old results without zAnswers fall back to the average
function getAnswerTimeMs({ stats, zAnswers }) {
  const answerTimes = (zAnswers ?? [])
    .filter((answer) => answer.isAnswered)
    .map((answer) => (answer.timeSpent ?? 0) * DS_TO_MS);

  if (answerTimes.length) return median(answerTimes);

  return stats.timeSpent / Math.max(1, stats.isAnswered);
}

// result: a raw quiz-results document ({ _userId, stats, zAnswers })
export function getJunkReasons(result) {
  const { stats, _userId } = result;
  const tester = TESTER_USER_IDS.has(_userId);
  if (!stats?.total) return { fewAnswers: true, tooFast: true, tester };

  return {
    fewAnswers: stats.isAnswered < stats.total * MIN_ANSWERED_SHARE,
    tooFast: getAnswerTimeMs(result) < MIN_MEDIAN_ANSWER_MS,
    tester,
  };
}

export function isJunkResult(result) {
  const { fewAnswers, tooFast, tester } = getJunkReasons(result);
  return fewAnswers || tooFast || tester;
}

export function excludeJunkResults(results) {
  const cleanResults = results.filter((result) => !isJunkResult(result));
  console.log(
    `🧹 junk filter: ${cleanResults.length} of ${results.length} results kept`,
  );
  return cleanResults;
}

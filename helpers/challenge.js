// ===== "Challenge a friend" (docs/challenge-plan.md) =====
// A challenge is a link to the same test (same seed) that names the challenger's result:
// quiz.html#seed=<seed>&challenge=<resultId>. The friend's run is saved with challengeOf = resultId.
// Shared by the quiz (popup), the result page (versus card) and the player page (list and score).

import { calcStaticIqByStats } from "../calc-iq.js";
import { getResultById } from "../endpoints/get-stats.js";
import { getPublicProfile } from "../endpoints/public-profile.js";
import { emojiFlags } from "../countries.mapping.js";
import { createElement, formatTimeSpan, getDisplayName } from "./common.js";
import { getBrain, getModifiers } from "./modifiers.js";
import { getJunkReasons } from "./junk-results.js";

export const CHALLENGE_HASH_PARAM = "challenge";

export function getChallengeLink({ resultId, seed }) {
  const url = new URL("./quiz.html", location.href);
  url.hash = new URLSearchParams({
    seed,
    [CHALLENGE_HASH_PARAM]: resultId,
  }).toString();

  return url.href;
}

export function getResultLink(resultId) {
  return `./result.html#id=${encodeURIComponent(resultId)}`;
}

export function getPlayerLink(userId) {
  return `./player.html#uid=${encodeURIComponent(userId)}`;
}

function isGiveUp(result) {
  const { fewAnswers, tooFast } = getJunkReasons(result);
  return fewAnswers || tooFast;
}

// who: name and flag from their public profile
export function describePlayer(userId, profile) {
  return {
    userId,
    name: getDisplayName(profile),
    flag: emojiFlags[profile?.countryCode] ?? emojiFlags.__,
  };
}

// a run as the challenge views show it: who, IQ, brain, time, answers
// result: a quiz-results document with its id ({ id, _userId, seed, stats, zAnswers... })
export function describeRun(result, profile) {
  const { stats } = result;

  return {
    ...describePlayer(result._userId, profile),
    resultId: result.id,
    result,
    seed: result.seed,
    challengeOf: result.challengeOf ?? null,
    iq: calcStaticIqByStats(stats),
    // same brain as on their result page
    brain: getBrain(getModifiers(result.zAnswers ?? [])),
    timeSpent: stats.timeSpent,
    isCorrect: stats.isCorrect,
    total: stats.total,
    date: result.datePassed?.toDate?.() ?? null,
    // clicked through or abandoned: shown as "gave up", left out of the score.
    // Testers' runs are left out of the global stats only, a challenge with friends is fair game
    gaveUp: isGiveUp(result),
  };
}

// the challenger's run; null if it's gone or can't be read
export async function loadChallenge(resultId) {
  if (!resultId) return null;

  try {
    const result = { id: resultId, ...(await getResultById(resultId)) };
    const profile = (await getPublicProfile(result._userId)) ?? {};

    return describeRun(result, profile);
  } catch (error) {
    console.warn("challenge: can't load", resultId, error);
    return null;
  }
}

// > 0: run a is better. Higher IQ wins, on equal IQ the faster run
export function compareRuns(a, b) {
  return b.iq !== a.iq ? a.iq - b.iq : b.timeSpent - a.timeSpent;
}

// a player's run to show off and challenge with: the best real one, else the newest
export function getBestRun(runs) {
  const realRuns = runs.filter((run) => !run.gaveUp);
  if (!realRuns.length) return runs.toSorted((a, b) => (b.date ?? 0) - (a.date ?? 0))[0] ?? null;

  return realRuns.reduce((best, run) => (compareRuns(run, best) > 0 ? run : best));
}

// how a reply did against its challenge: "won" | "lost" | "draw" | "gave-up"
export function getReplyOutcome(reply, challenge) {
  if (reply.gaveUp) return "gave-up";

  const diff = compareRuns(reply, challenge);
  return diff > 0 ? "won" : diff < 0 ? "lost" : "draw";
}

// Replies to the challenges of one player, for their page.
// challenges: the player's described runs; replies: described runs that answer them.
// Their own replays are dropped; a friend who answered one challenge several times
// keeps the best run, like the best run per player in all-results.
export function getChallengeBoard({ challenges, replies }) {
  const challengesById = new Map(challenges.map((run) => [run.resultId, run]));
  const bestReplies = new Map();

  replies.forEach((reply) => {
    const challenge = challengesById.get(reply.challengeOf);
    if (!challenge || reply.userId === challenge.userId) return;

    const key = `${reply.userId}::${reply.challengeOf}`;
    const best = bestReplies.get(key);
    const isBetter =
      !best ||
      (best.gaveUp && !reply.gaveUp) ||
      (best.gaveUp === reply.gaveUp && compareRuns(reply, best) > 0);
    if (isBetter) bestReplies.set(key, reply);
  });

  const rows = [...bestReplies.values()]
    .map((reply) => {
      const challenge = challengesById.get(reply.challengeOf);
      return { reply, challenge, outcome: getReplyOutcome(reply, challenge) };
    })
    .sort((a, b) => (b.reply.date ?? 0) - (a.reply.date ?? 0));

  // the player's side: a friend who lost is a win for the player
  const counted = rows.filter((row) => row.outcome !== "gave-up");
  const score = {
    won: counted.filter((row) => row.outcome === "lost").length,
    played: counted.length,
  };

  return { rows, score };
}

// ===== Versus card =====

// viewerId: the signed-in user, named "You" on the card
function createVersusPlayer(run, { viewerId, isWinner }) {
  const $player = createElement("a", "versus-player flex-col align-center gap-5 p-10 radius-10");
  $player.href = getResultLink(run.resultId);
  $player.classList.toggle("winner", isWinner);

  const $brain = createElement("img", "versus-brain");
  $brain.src = `./images/brains/${run.brain.img}`;
  $brain.alt = run.brain.label;

  const name = run.userId === viewerId ? "You" : run.name;

  $player.append(
    $brain,
    createElement("span", "versus-name", `${run.flag} ${name}`),
    createElement("strong", "versus-iq", `${run.iq}`),
    createElement(
      "span",
      "versus-details",
      `${run.isCorrect}/${run.total} · ${formatTimeSpan(run.timeSpent)}`,
    ),
  );

  return $player;
}

function getVerdict({ reply, challenge, outcome, viewerId }) {
  const nameOf = (run) => (run.userId === viewerId ? "You" : run.name);

  if (outcome === "gave-up") return `🏳️ ${nameOf(reply)} gave up`;
  if (outcome === "draw") return "🤝 Draw";

  const winner = outcome === "won" ? reply : challenge;
  return winner.userId === viewerId
    ? "🏆 You won!"
    : `🏆 ${nameOf(winner)} won`;
}

// "Alice vs Bob" on the result page of a reply: brains, IQ, answers, time and who won
export function renderVersus($container, { reply, challenge, viewerId }) {
  const outcome = getReplyOutcome(reply, challenge);

  const $row = createElement("div", "versus-row");
  $row.append(
    createVersusPlayer(reply, { viewerId, isWinner: outcome === "won" }),
    createElement("span", "versus-vs", "VS"),
    createVersusPlayer(challenge, { viewerId, isWinner: outcome === "lost" }),
  );

  $container.replaceChildren(
    $row,
    createElement(
      "div",
      "versus-verdict",
      getVerdict({ reply, challenge, outcome, viewerId }),
    ),
  );
}

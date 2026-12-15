// A player's page, player.html#uid=<uid>: their runs and who took their challenges.
// Anyone can open it (results and public profiles are public); the owner also gets
// the share button and the "+N new" badge for challenges answered since the last visit.

import "./player.fbq.js";
import "./player.ga.js";
import "./player.gtm.js";

import { getHashParameter } from "./helpers/hash-param.js";
import { getSignedInUser } from "./endpoints/auth.js";
import {
  getChallengeReplies,
  getResultsByUser,
} from "./endpoints/challenges.js";
import {
  getPublicProfile,
  getPublicProfiles,
} from "./endpoints/public-profile.js";
import {
  describePlayer,
  describeRun,
  getBestRun,
  getChallengeBoard,
  getChallengeLink,
  getResultLink,
} from "./helpers/challenge.js";
import { createElement, formatTimeSpan } from "./helpers/common.js";
import { shareLink } from "./helpers/share.js";

// a reply's outcome as the page owner sees it: a friend who lost is the owner's win
const OWNER_OUTCOMES = {
  lost: { icon: "🏆", label: "won" },
  won: { icon: "💀", label: "lost" },
  draw: { icon: "🤝", label: "draw" },
  "gave-up": { icon: "🏳️", label: "gave up" },
};

// ===== "+N new" since the owner's last visit =====
// the date of the newest reply the owner has seen, per player, in this browser

const SEEN_KEY_PREFIX = "challenges-seen:";

function getSeenTime(userId) {
  try {
    return Number(localStorage.getItem(SEEN_KEY_PREFIX + userId)) || 0;
  } catch {
    return 0; // storage blocked
  }
}

function setSeenTime(userId, time) {
  try {
    localStorage.setItem(SEEN_KEY_PREFIX + userId, String(time));
  } catch {
    // storage blocked: every reply stays new
  }
}

function formatDate(date) {
  return date
    ? date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : "";
}

function createRow({ href, icon, title, sub, value, isNew = false, isJunk = false }) {
  const $row = createElement("a", "board-row");
  $row.href = href;
  $row.classList.toggle("is-new", isNew);
  $row.classList.toggle("is-junk", isJunk);

  const $main = createElement("span", "board-main");
  $main.append(
    createElement("span", "board-title", title),
    createElement("span", "board-sub", sub),
  );

  $row.append(
    createElement("span", "board-icon", icon),
    $main,
    createElement("span", "board-value", value),
    isNew ? createElement("span", "new-badge", "new") : createElement("span"),
  );

  return $row;
}

function showEmpty($list, text) {
  $list.replaceChildren(createElement("span", "board-empty", text));
}

function showToast(message) {
  $toast.textContent = message;
  $toast.hidden = false;
  setTimeout(() => {
    $toast.hidden = true;
  }, 2000);
}

function renderHero({ player, runs, bestRun, isOwner }) {
  const name = isOwner ? `${player.flag} ${player.name} (you)` : `${player.flag} ${player.name}`;
  $playerName.textContent = name;
  document.title = `${player.name} · IQ Test`;

  if (!bestRun) {
    $playerSummary.textContent = "No runs yet";
    return;
  }

  $playerBrainImg.src = `./images/brains/${bestRun.brain.img}`;
  $playerBrainImg.alt = bestRun.brain.label;
  $playerSummary.textContent = `Best IQ ${bestRun.iq} · ${runs.length} run${runs.length === 1 ? "" : "s"}`;

  const challengeUrl = getChallengeLink({
    resultId: bestRun.resultId,
    seed: bestRun.seed,
  });

  if (isOwner) {
    $btnPlayerChallenge.hidden = false;
    $btnPlayerChallenge.addEventListener("click", () =>
      shareLink(
        {
          title: "IQ Test Challenge",
          text: `I scored ${bestRun.iq} IQ on this test. Think you can beat me?`,
          url: challengeUrl,
        },
        () => showToast("Link copied to clipboard"),
      ),
    );
    $playerOwnerHint.hidden = false;
  } else {
    $linkBeatPlayer.href = challengeUrl;
    $linkBeatPlayer.textContent = `beat ${player.name}'s ${bestRun.iq} ⚔️`;
    $linkBeatPlayer.hidden = false;
  }
}

function renderChallenges({ board, player, isOwner }) {
  const { rows, score } = board;
  const ownerName = isOwner ? "you" : player.name;

  $challengesScore.textContent = score.played
    ? `${isOwner ? "You" : player.name} won ${score.won} of ${score.played}`
    : "";

  if (!rows.length) {
    showEmpty(
      $challengesList,
      isOwner
        ? "Nobody has taken your challenge yet. Send it to a friend!"
        : "Nobody has taken this challenge yet. Be the first!",
    );
    return;
  }

  // only the owner has a "last visit"
  const seenTime = isOwner ? getSeenTime(player.userId) : Infinity;
  const isNew = (row) => (row.reply.date?.getTime() ?? 0) > seenTime;
  const newCount = rows.filter(isNew).length;

  $challengesNewBadge.textContent = `+${newCount} new`;
  $challengesNewBadge.hidden = !newCount;

  $challengesList.replaceChildren(
    ...rows.map((row) => {
      const { reply, challenge, outcome } = row;
      const { icon, label } = OWNER_OUTCOMES[outcome];
      const verdict =
        outcome === "gave-up" ? label : `${ownerName} ${label}`;

      return createRow({
        href: getResultLink(reply.resultId),
        icon,
        title: `${reply.flag} ${reply.name}`,
        sub: `${verdict} · ${formatDate(reply.date)}`,
        value: `${challenge.iq} : ${reply.iq}`,
        isNew: isNew(row),
        isJunk: reply.gaveUp,
      });
    }),
  );

  if (isOwner) {
    const newest = Math.max(...rows.map((row) => row.reply.date?.getTime() ?? 0));
    setSeenTime(player.userId, Math.max(seenTime, newest));
  }
}

function renderRuns({ runs, replies }) {
  if (!runs.length) {
    showEmpty($runsList, "No runs yet");
    return;
  }

  const replyCounts = new Map();
  replies.forEach((reply) =>
    replyCounts.set(reply.challengeOf, (replyCounts.get(reply.challengeOf) ?? 0) + 1),
  );

  $runsList.replaceChildren(
    ...runs.map((run) => {
      const replyCount = replyCounts.get(run.resultId) ?? 0;

      return createRow({
        href: getResultLink(run.resultId),
        icon: run.gaveUp ? "🏳️" : "🧠",
        title: run.gaveUp ? `${run.iq} IQ · gave up` : `${run.iq} IQ`,
        sub: `${run.isCorrect}/${run.total} · ${formatTimeSpan(run.timeSpent)} · ${formatDate(run.date)}`,
        value: replyCount ? `⚔️ ${replyCount}` : "",
        isJunk: run.gaveUp,
      });
    }),
  );
}

async function renderPlayerPage() {
  const userId = getHashParameter("uid");
  if (!userId) {
    $playerName.textContent = "No such player";
    showEmpty($challengesList, "");
    showEmpty($runsList, "");
    return;
  }

  const [viewer, profile, results] = await Promise.all([
    getSignedInUser(),
    getPublicProfile(userId),
    getResultsByUser(userId),
  ]);

  const runs = results.map((result) => describeRun(result, profile));
  const player = describePlayer(userId, profile);
  const isOwner = viewer?.uid === userId;

  renderHero({ player, runs, bestRun: getBestRun(runs), isOwner });

  const replyResults = await getChallengeReplies(runs.map((run) => run.resultId));
  const replyProfiles = await getPublicProfiles(replyResults.map((r) => r._userId));
  const replies = replyResults.map((reply) =>
    describeRun(reply, replyProfiles[reply._userId]),
  );

  const board = getChallengeBoard({ challenges: runs, replies });
  renderChallenges({ board, player, isOwner });
  // the per-run count matches the list: own replays and repeat runs left out
  renderRuns({ runs, replies: board.rows.map((row) => row.reply) });
}

window.addEventListener("hashchange", () => location.reload());

renderPlayerPage();

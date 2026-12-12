import { calculateMean, calculateStandardDeviation } from "./statistics.js";

// Per-question timeSpent in zAnswers counts timer ticks of 100 ms (quiz.js adds 1 per tick),
// unlike stats.timeSpent, which is in ms.
const TICK_MS = 100;

// Thresholds were tuned on the live results of 2026-12-12 (59 runs left after junk:
// under 10 s or fewer than 5 answers). Three kinds of players showed up: solvers
// (7–35 min, 60–100% right), clickers (under 6 min, ~1 s an answer, chance-level accuracy)
// and quitters (answered a few, skipped the rest). Every one of them gets 1–3 modifiers,
// and each modifier lands on a few percent to a third of the runs.

// ===== Helpers =====

function getMedian(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function getLongestCorrectStreak(answers) {
  let max = 0;
  let current = 0;
  for (const a of answers) {
    if (a.isCorrect === true) {
      current++;
      if (current > max) max = current;
    } else {
      current = 0;
    }
  }
  return max;
}

// right, wrong, right, wrong... among answered questions in a row
function getLongestAlternatingStreak(answers) {
  let max = 1;
  let current = 1;
  for (let i = 1; i < answers.length; i++) {
    const prev = answers[i - 1];
    const curr = answers[i];
    if (prev.isAnswered && curr.isAnswered && prev.isCorrect !== curr.isCorrect) {
      current++;
      if (current > max) max = current;
    } else {
      current = 1;
    }
  }
  return max;
}

// ===== Modifiers =====

// List order is priority: rarer, more telling modifiers first; only the first MAX_MODIFIERS show.
const MODIFIERS = [
  {
    label: "Bot",
    emoji: "🤖",
    color: "#e0e0e0",
    check: (ctx) => ctx.answeredCount <= 2,
  },
  {
    // a long run of right answers in a row
    label: "Streak God",
    emoji: "🔥",
    color: "#fff3e0",
    check: (ctx) => getLongestCorrectStreak(ctx.answers) >= 25,
  },
  {
    // right, wrong, right, wrong... six or more in a row
    label: "Quantum Potato",
    emoji: "🥔",
    color: "#f5f0e1",
    check: (ctx) => getLongestAlternatingStreak(ctx.answers) >= 6,
  },
  {
    // solved it by instinct: under 10 s a question, and mostly right
    label: "Reptile Brain",
    emoji: "🦎",
    color: "#e8f5e9",
    check: (ctx) =>
      ctx.answeredCount >= 30 && ctx.medianSec < 10 && ctx.accuracy >= 0.6,
  },
  {
    label: "Fast Thinker",
    emoji: "⚡️",
    color: "#e5f2fe",
    check: (ctx) =>
      ctx.answeredCount >= 30 && ctx.totalTimeMin < 20 && ctx.accuracy >= 0.6,
  },
  {
    label: "Slow and Steady",
    emoji: "🛡️",
    color: "#e8f5e9",
    check: (ctx) => ctx.totalTimeMin > 30 && ctx.accuracy >= 0.6,
  },
  {
    // got stuck on one question for over 3 minutes
    label: "Overthinker",
    emoji: "☁️",
    color: "#f3e8fd",
    check: (ctx) => ctx.maxSec >= 200,
  },
  {
    // a thinker whose pace jumps all over the place
    label: "Chaos",
    emoji: "⚔️",
    color: "#fedfe9",
    check: (ctx) => ctx.medianSec >= 5 && ctx.timeCv > 1.1,
  },
  {
    // a thinker with an even pace, question after question
    label: "Metronome",
    emoji: "🎯",
    color: "#e5f2fe",
    check: (ctx) =>
      ctx.answeredCount >= 30 && ctx.medianSec >= 5 && ctx.timeCv < 0.8,
  },
  {
    // more right in the second half than in the first
    label: "Second Wind",
    emoji: "🌬️",
    color: "#e8f5e9",
    check: (ctx) =>
      ctx.accuracy >= 0.4 && ctx.secondHalfCorrect > ctx.firstHalfCorrect,
  },
  {
    // the second half went worse: three or more right answers fewer
    label: "Running on Fumes",
    emoji: "🪫",
    color: "#fff3e0",
    check: (ctx) =>
      ctx.accuracy >= 0.4 && ctx.secondHalfCorrect <= ctx.firstHalfCorrect - 3,
  },
  {
    // thought at first, then rushed through the last ten
    label: "Panic Mode",
    emoji: "😱",
    color: "#fedfe9",
    check: (ctx) => {
      if (ctx.total <= 10) return false;
      const lastTen = ctx.answers.slice(-10);
      if (lastTen.filter((a) => a.isAnswered).length < 7) return false; // left, not rushed
      const firstAvg = calculateMean(ctx.perQuestionSec.slice(0, -10));
      const lastAvg = calculateMean(ctx.perQuestionSec.slice(-10));
      return firstAvg >= 5 && lastAvg < firstAvg * 0.5;
    },
  },
  {
    // most answers given in the last tenth of the time
    label: "Last Minute",
    emoji: "⏱️",
    color: "#fff3e0",
    check: (ctx) => {
      const timeThreshold = ctx.totalTimeMs * 0.9;
      let cumulative = 0;
      let count = 0;
      for (const a of ctx.answers) {
        cumulative += a.timeSpent * TICK_MS;
        if (cumulative > timeThreshold && a.isAnswered) count++;
      }
      return count / ctx.total > 0.6;
    },
  },
  {
    // answered a few carefully and right, then left
    label: "Rage Quit",
    emoji: "🚪",
    color: "#f6f7f9",
    check: (ctx) =>
      ctx.skippedShare > 0.25 &&
      ctx.answeredCount >= 3 &&
      ctx.answeredAccuracy >= 0.7,
  },
  {
    // skipped a lot, and the answers that are there are mostly wrong
    label: "Glitch",
    emoji: "🎮",
    color: "#f6f7f9",
    check: (ctx) => ctx.skippedShare > 0.15 && ctx.answeredAccuracy < 0.7,
  },
  {
    // clicks instantly, then suddenly stops to stare
    label: "Unpredictable",
    emoji: "🎲",
    color: "#fedfe9",
    check: (ctx) => ctx.medianSec < 5 && ctx.timeCv > 2,
  },
  {
    // the whole test at under a second an answer
    label: "Risk Taker",
    emoji: "🏎️",
    color: "#fdf4d2",
    check: (ctx) => ctx.answeredCount >= 20 && ctx.avgAnsweredSec < 1,
  },
  {
    // clicked through and still beat chance
    label: "Coinflip Master",
    emoji: "🎲",
    color: "#fdf4d2",
    check: (ctx) =>
      ctx.answeredCount >= 30 && ctx.medianSec < 3 && ctx.accuracy >= 0.175,
  },
  {
    // clicked through, at chance level or below
    label: "Pure Guess",
    emoji: "🎰",
    color: "#fdf4d2",
    check: (ctx) =>
      ctx.answeredCount >= 30 && ctx.medianSec < 3 && ctx.accuracy < 0.175,
  },
];

// ===== Brain avatar =====

// The first modifier of this list that the run has picks the brain on the result page.
// Order matters: a run can have Streak God and Reptile Brain at once. Originals of the
// pictures are in images/brains/originals/ (scripts/brains-to-webp.mjs makes the webp).
const BRAIN_BY_MODIFIER = [
  ["Quantum Potato", { img: "brain-potato.webp", label: "superposition of smart" }],
  ["Reptile Brain", { img: "brain-reptilian.webp", label: "pure instinct" }],
  ["Streak God", { img: "brain-cosmic.webp", label: "galaxy brain energy" }],
  ["Panic Mode", { img: "brain-panic-mode.webp", label: "this is fine. it is not." }],
  ["Rage Quit", { img: "brain-krang.webp", label: "too angry to finish" }],
  ["Overthinker", { img: "brain-overthinker.webp", label: "still thinking about Q12" }],
  ["Second Wind", { img: "brain-second-wind.webp", label: "just warming up" }],
  ["Slow and Steady", { img: "brain-slow-and-steady.webp", label: "slow, but gets there" }],
  ["Fast Thinker", { img: "brain-cyber.webp", label: "brain: overclocked" }],
  ["Chaos", { img: "brain-krang.webp", label: "unstable mutation" }],
  ["Metronome", { img: "brain-cyber.webp", label: "runs like clockwork" }],
  ["Unpredictable", { img: "brain-unpredictable.webp", label: "which way? yes." }],
  ["Risk Taker", { img: "brain-risk-taker.webp", label: "brakes are for cowards" }],
  ["Glitch", { img: "brain-smoker.webp", label: "some wires are loose" }],
  ["Running on Fumes", { img: "brain-smoker.webp", label: "needs a smoke break" }],
  ["Coinflip Master", { img: "brain-dead.webp", label: "BRAINZ!" }],
  ["Pure Guess", { img: "brain-dummy.webp", label: "thoughts not found (404)" }],
  ["Bot", { img: "brain-dummy.webp", label: "thoughts not found (404)" }],
];

const DEFAULT_BRAIN = { img: "brain-default.webp", label: "not bad for a human" };

/**
 * @param {Array<{label: string}>} modifiers from getModifiers
 * @returns {{img: string, label: string}} file in images/brains/ and its handwritten caption
 */
export function getBrain(modifiers) {
  const labels = new Set(modifiers.map((m) => m.label));
  return BRAIN_BY_MODIFIER.find(([label]) => labels.has(label))?.[1] ?? DEFAULT_BRAIN;
}

const MAX_MODIFIERS = 3;

// for a run nothing above describes, so everyone gets at least one
const FALLBACK_MODIFIER = { label: "Wildcard", emoji: "🃏", color: "#f3e8fd" };

/**
 * @param {Array<{isCorrect: boolean|null, isAnswered: boolean, timeSpent: number}>} answers
 *   per-question data, timeSpent in 100 ms ticks
 * @returns {Array<{label: string, emoji: string, color: string}>} 1 to MAX_MODIFIERS modifiers
 */
export function getModifiers(answers) {
  const total = answers.length;
  if (!total) return [FALLBACK_MODIFIER];

  const perQuestionSec = answers.map((a) => (a.timeSpent * TICK_MS) / 1000);
  const totalTimeMs = answers.reduce((s, a) => s + a.timeSpent * TICK_MS, 0);

  const answered = answers.filter((a) => a.isAnswered);
  const answeredSec = answered.map((a) => (a.timeSpent * TICK_MS) / 1000);
  const answeredCount = answered.length;
  const correctCount = answers.filter((a) => a.isCorrect === true).length;
  const avgAnsweredSec = answeredCount ? calculateMean(answeredSec) : 0;

  const half = Math.ceil(total / 2);
  const countCorrect = (list) => list.filter((a) => a.isCorrect === true).length;

  const ctx = {
    answers,
    total,
    totalTimeMs,
    totalTimeMin: totalTimeMs / 60_000,
    perQuestionSec,
    accuracy: correctCount / total,
    answeredCount,
    answeredAccuracy: answeredCount ? correctCount / answeredCount : 0,
    skippedShare: (total - answeredCount) / total,
    avgAnsweredSec,
    medianSec: getMedian(answeredSec),
    maxSec: answeredCount ? Math.max(...answeredSec) : 0,
    // spread of the pace, relative to the mean (coefficient of variation)
    timeCv: avgAnsweredSec
      ? calculateStandardDeviation(answeredSec, avgAnsweredSec) / avgAnsweredSec
      : 0,
    firstHalfCorrect: countCorrect(answers.slice(0, half)),
    secondHalfCorrect: countCorrect(answers.slice(half)),
  };

  const matched = MODIFIERS.filter((m) => m.check(ctx)).slice(0, MAX_MODIFIERS);
  return matched.length ? matched : [FALLBACK_MODIFIER];
}

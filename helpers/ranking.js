import { calcStaticIqByStats } from "../calc-iq.js";

// ===== Reference norm =====

// The IQ scale (calc-iq.js) comes from a reference test with a large real sample.
// Until we have that many real players ourselves, percentiles and the bell follow its norm.
export const REAL_NORM_MIN_PLAYERS = 500;
const NORM_MEAN = 100;
const NORM_SD = 15;

export function hasRealNorm(allBestIqs) {
  return allBestIqs.length >= REAL_NORM_MIN_PLAYERS;
}

// bell height at iq, 1 at the mean
export function getNormDensity(iq) {
  return Math.exp(-0.5 * ((iq - NORM_MEAN) / NORM_SD) ** 2);
}

// share of the reference population below iq, 0..1 (Abramowitz–Stegun erf, error < 1.5e-7)
function getNormCdf(iq) {
  const z = (iq - NORM_MEAN) / NORM_SD / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * Math.abs(z));
  const poly =
    t *
    (0.254829592 +
      t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-z * z);
  return 0.5 * (1 + Math.sign(z) * erf);
}

// "0.4", "15", "99.6": the norm's tails go below 1% and above 99%, where whole numbers read as 0 and 100
export function formatPercent(percent) {
  const clamped = Math.min(99.9, Math.max(0.1, percent));
  return clamped.toFixed(clamped < 1 || clamped > 99 ? 1 : 0);
}

// ===== Best IQ per user =====

export function getBestIqPerUser(allResults) {
  const bestIqByUser = {};
  for (const result of allResults) {
    const userId = result._userId;
    const iq = calcStaticIqByStats(result.stats);
    if (!(userId in bestIqByUser) || iq > bestIqByUser[userId]) {
      bestIqByUser[userId] = iq;
    }
  }
  return bestIqByUser;
}

// ===== Ranking stats for a given IQ =====

// globalRank is always among our players; the percentile follows the reference norm
// until there are REAL_NORM_MIN_PLAYERS of them
export function calcRankingStats(allBestIqs, targetIq) {
  const sorted = allBestIqs.toSorted((a, b) => b - a);
  const totalCount = sorted.length;

  const globalRank = 1 + sorted.filter((iq) => iq > targetIq).length;

  const belowCount = sorted.filter((iq) => iq < targetIq).length;
  const sameCount = sorted.filter((iq) => iq === targetIq).length;
  const percentileRank = hasRealNorm(allBestIqs)
    ? ((belowCount + sameCount / 2) / totalCount) * 100
    : getNormCdf(targetIq) * 100;
  const topPercent = 100 - percentileRank;

  return { globalRank, percentileRank, topPercent, totalCount };
}

// ===== "Challenge a friend" (docs/challenge-plan.md) =====
// A challenge is a link to the same test (same seed) that names the challenger's result:
// quiz.html#seed=<seed>&challenge=<resultId>. The friend's run is saved with challengeOf = resultId.

import { calcStaticIqByStats } from "../calc-iq.js";
import { getResultById } from "../endpoints/get-stats.js";
import { getPublicProfile } from "../endpoints/public-profile.js";
import { emojiFlags } from "../countries.mapping.js";
import { getDisplayName } from "./common.js";
import { getBrain, getModifiers } from "./modifiers.js";

export const CHALLENGE_HASH_PARAM = "challenge";

export function getChallengeLink({ resultId, seed }) {
  const url = new URL("./quiz.html", location.href);
  url.hash = new URLSearchParams({
    seed,
    [CHALLENGE_HASH_PARAM]: resultId,
  }).toString();

  return url.href;
}

// the challenger's result with name, flag, IQ and brain; null if it's gone or can't be read
export async function loadChallenge(resultId) {
  if (!resultId) return null;

  try {
    const result = await getResultById(resultId);
    const profile = (await getPublicProfile(result._userId)) ?? {};

    return {
      resultId,
      result,
      seed: result.seed,
      userId: result._userId,
      name: getDisplayName(profile),
      flag: emojiFlags[profile.countryCode] ?? emojiFlags.__,
      iq: calcStaticIqByStats(result.stats),
      // same brain as on their result page
      brain: getBrain(getModifiers(result.zAnswers ?? [])),
    };
  } catch (error) {
    console.warn("challenge: can't load", resultId, error);
    return null;
  }
}

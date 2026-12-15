import { calcStaticIqByStats } from "./calc-iq.js";
import { getAllResults, getResultById } from "./endpoints/get-stats.js";
import {
  findCognitiveGroup,
  findCognitiveSubgroup,
} from "./helpers/cognitive-classification-system.js";
import { formatTimeSpan, getDisplayName } from "./helpers/common.js";
import { getHashParameter, updateHashParameter } from "./helpers/hash-param.js";
import { getNormalizedSeed } from "./helpers/seeded-random.js";
import {
  calculateIQ,
  calculateMean,
  calculateStandardDeviation,
} from "./helpers/statistics.js";
import { getArchetype } from "./helpers/archetypes.js";
import { getModifiers, getBrain } from "./helpers/modifiers.js";

import "./result.fbq.js";
import "./result.ga.js";
import "./result.gtm.js";
import { analytics, logEvent } from "./endpoints/firebase.init.js";
import {
  signAnonUser,
  getCurrentUser,
  getSignedInUser,
} from "./endpoints/auth.js";
import { getUserData } from "./endpoints/user-data.js";
import {
  getPublicProfile,
  getPublicProfiles,
} from "./endpoints/public-profile.js";
import { sendFeedback, showFeedbackPopup } from "./helpers/feedback.helper.js";
import { initChart } from "./chart.js";
import {
  getBestIqPerUser,
  calcRankingStats,
  formatPercent,
} from "./helpers/ranking.js";
import { excludeJunkResults } from "./helpers/junk-results.js";
import { initAdminLinks } from "./helpers/admin-bar.js";
import { getResultQuips } from "./helpers/result-quips.js";
import {
  describeRun,
  getChallengeBoard,
  getChallengeLink,
  getPlayerLink,
  loadChallenge,
  renderVersus,
} from "./helpers/challenge.js";
import { getChallengeReplies } from "./endpoints/challenges.js";
import { shareLink } from "./helpers/share.js";

initAdminLinks();

function revealStat($el) {
  $el?.classList.remove("empty-loader");
  $el?.classList.add("stat-revealed");
}

function updateSeed() {
  const seed = getNormalizedSeed();

  updateHashParameter("seed", seed);
}

function onHashChanged() {
  const resultId = getHashParameter("id");

  if (!resultId) {
    // ===== Demo mode =====
    const TOTAL_QUESTIONS = 40;

    function buildMockData({ correct, timeSec }) {
      const mockTimeSpent = timeSec * 1000;
      const avgTimePerQ = mockTimeSpent / TOTAL_QUESTIONS;

      const zAnswers = Array.from({ length: TOTAL_QUESTIONS }, (_, i) => ({
        questionIndex: i,
        isAnswered: true,
        isCorrect: i < correct,
        timeSpent: avgTimePerQ / 100, // in 100 ms ticks, like real runs
      }));

      const userResult = {
        _userId: "demo-user",
        zAnswers,
        stats: {
          isCorrect: correct,
          isAnswered: TOTAL_QUESTIONS,
          total: TOTAL_QUESTIONS,
          timeSpent: mockTimeSpent,
        },
        datePassed: { toDate: () => new Date() },
      };

      // mock population to get meaningful ranking
      const allResults = [
        60, 65, 70, 75, 80, 85, 90, 95, 100, 100, 105, 110, 115, 120, 130, 140,
      ].map((mockIq, i) => {
        const c = Math.round(((mockIq - 60) / 80) * TOTAL_QUESTIONS);
        return {
          _userId: `mock-${i}`,
          stats: {
            isCorrect: c,
            isAnswered: TOTAL_QUESTIONS,
            total: TOTAL_QUESTIONS,
            timeSpent: 300_000,
          },
          datePassed: { toDate: () => new Date() },
        };
      });

      // inject current user into population
      allResults.push(userResult);

      return { userResult, allResults };
    }

    async function renderResultDemo() {
      const correct = Number($demoCorrectSlider.value);
      const timeSec = Number($demoTimeSlider.value);
      const { userResult, allResults } = buildMockData({ correct, timeSec });

      await displayResult({ userResult, allResults });
    }

    $resultDemo.hidden = false;
    $resultActions.hidden = false;
    renderResultDemo();

    $demoCorrectSlider.addEventListener("input", () => {
      $demoCorrectValue.textContent = `${$demoCorrectSlider.value}/${TOTAL_QUESTIONS}`;
      renderResultDemo();
    });

    $demoTimeSlider.addEventListener("input", () => {
      $demoTimeValue.textContent = formatTimeSpan(
        Number($demoTimeSlider.value) * 1000,
      );
      renderResultDemo();
    });

    return;
  }

  $testResultLink.value = location.href;

  // todo(vmyshko): get requested id

  (async () => {
    //
    // mean, std, ranking and chart are built from real runs only
    const allResults = excludeJunkResults(await getAllResults());
    const userResult = await getResultById(resultId);

    console.log({ allResults });
    console.log({ userResult });

    await displayResult({ userResult, allResults, resultId });
    await displayChallenge({ userResult: { id: resultId, ...userResult } });
  })();
}

// ===== Challenge a friend =====
// A reply gets the "X vs Y" card; every run links to its player's page,
// with the count of friends who took this run's challenge.
async function displayChallenge({ userResult }) {
  const [viewer, owner, replies] = await Promise.all([
    getSignedInUser(),
    getPublicProfile(userResult._userId),
    getChallengeReplies([userResult.id]),
  ]);
  const run = describeRun(userResult, owner ?? {});
  const isViewerOwner = viewer?.uid === run.userId;

  // sharing, the certificate and challenges speak in the owner's name: only for the owner.
  // Anyone else gets this run as a challenge to take
  $resultActions.hidden = !isViewerOwner;
  $btnVersusChallenge.hidden = !isViewerOwner;
  if (!isViewerOwner) {
    $linkBeatResult.href = getChallengeLink({
      resultId: run.resultId,
      seed: run.seed,
    });
    $linkBeatResult.textContent = `beat ${run.name}'s ${run.iq} ⚔️`;
    $linkBeatResult.hidden = false;
  }

  if (run.challengeOf) {
    const challenge = await loadChallenge(run.challengeOf);
    if (challenge) {
      renderVersus($versusCard, { reply: run, challenge, viewerId: viewer?.uid });
      $versusSection.hidden = false;
    }
  }

  const profiles = await getPublicProfiles(replies.map((r) => r._userId));
  const { score } = getChallengeBoard({
    challenges: [run],
    replies: replies.map((reply) => describeRun(reply, profiles[reply._userId])),
  });

  const who = isViewerOwner ? "you" : run.name;
  const whose = isViewerOwner ? "your" : `${run.name}'s`;
  $playerPageLinkText.textContent = score.played
    ? `⚔️ ${score.played} took ${whose} challenge · ${who} won ${score.won}`
    : `All ${whose} runs and challenges`;
  $playerPageLink.href = getPlayerLink(run.userId);
  $playerPageLink.hidden = false;
}

$btnVersusChallenge.addEventListener("click", () => $btnChallengeFriend.click());

async function displayResult({ userResult, allResults, resultId = null }) {
  // a challenge is the same test with this result to beat; the demo has no result to point at
  $testShareLink.value = resultId
    ? getChallengeLink({ resultId, seed: userResult.seed })
    : `${location.origin}#ref=${userResult._userId}`;

  const userData = (await getPublicProfile(userResult._userId)) ?? {};
  const playerName = getDisplayName(userData);

  const { stats: resultsStats, datePassed } = userResult;

  // all answer counts
  const sampleCorrectAnswers = allResults.map(
    (result) => result.stats.isCorrect,
  );

  const correctAnswersMean = calculateMean(sampleCorrectAnswers);
  const correctAnswersStd = calculateStandardDeviation(
    sampleCorrectAnswers,
    correctAnswersMean,
  );

  const scientificIq = calculateIQ({
    rawScore: userResult.stats.isCorrect,
    mean: correctAnswersMean,
    standardDeviation: correctAnswersStd,
  });

  const staticIq = calcStaticIqByStats(resultsStats);

  const bestIqByUser = getBestIqPerUser(allResults);
  const allBestIqs = Object.values(bestIqByUser);
  initChart({
    $container: $chartMain,
    $barTmpl: $tmplChartBar,
    $lineTmpl: $tmplChartLine,

    chartData: allBestIqs,
    highlightValue: staticIq,
  });

  const {
    globalRank,
    percentileRank: percetileRank,
    topPercent: topPt,
  } = calcRankingStats(allBestIqs, staticIq);
  console.log("🔥 [RANK DEBUG] staticIq:", staticIq);
  console.log("🔥 [RANK DEBUG] globalRank:", globalRank);

  //update values
  $iqScoreValue.textContent = `${staticIq.toFixed(0)}`;
  $scientificIqValue.textContent = `${scientificIq.toFixed(0)}`;
  $cognitiveGroupValue.textContent = findCognitiveGroup(staticIq).name;
  $cognitiveSubgroupValue.textContent = findCognitiveSubgroup(staticIq).name;

  // ===== GA: view_result =====
  logEvent(analytics, "view_result", {
    iq_score: Math.round(staticIq),
    percentile: Math.round(percetileRank),
    correct_answers: resultsStats.isCorrect,
    total_questions: resultsStats.total,
  });

  //

  const { isAnswered, isCorrect, timeSpent, total } = resultsStats;

  $brainImg.parentElement.classList.remove("blurred");

  $completionTimeValue.textContent = formatTimeSpan(timeSpent);

  $dateTakenValue.textContent = datePassed.toDate().toLocaleDateString();
  $globalRankValue.textContent = `#${globalRank.toFixed(0)}`;

  // captions that react to the score, a random variant each visit (helpers/result-quips.js)
  const quips = getResultQuips(topPt, percetileRank);

  // percentile rank card
  $percentileValue.textContent = `${formatPercent(topPt)}%`;
  $percentileDesc.textContent = quips.percentileDesc;

  // reveal stat values
  revealStat($percentileValue);
  revealStat($globalRankValue);
  revealStat($completionTimeValue);

  const accuracyRate = (isCorrect / total) * 100;
  const answerSpeed = timeSpent / 1000 / total;

  // ===== Archetype =====
  const archetype = getArchetype(answerSpeed, isCorrect / total);
  $cognitiveTypeName.textContent = archetype.name;
  $cognitiveTypeDesc.textContent = archetype.desc;
  $cognitiveTypeMotto.textContent = archetype.motto;

  $cognitiveTypeName.classList.remove("empty-loader");
  $cognitiveTypeDesc.classList.remove("empty-loader");
  $cognitiveTypeMotto.classList.remove("empty-loader");

  if (archetype.imgName) {
    $archetypeImg.src = `./images/archetypes/${archetype.imgName}`;
    $archetypeImg.hidden = false;
  }

  // ===== Modifiers =====
  const answers = userResult.zAnswers ?? [];
  const modifiers = getModifiers(answers);

  // brain image and label: the first of its modifiers that has a brain (helpers/modifiers.js)
  const brain = getBrain(modifiers);
  $brainImg.src = `./images/brains/${brain.img}`;
  $brainLabel.textContent = brain.label;

  $cognitiveTypeTags.innerHTML = modifiers
    .map(
      (m) =>
        `<span class="tag flex-row align-center gap-5" style="--color: ${m.color}">` +
        `${m.emoji} ${m.label}</span>`,
    )
    .join("");

  $correctAnswersValue.textContent = `${isCorrect}/${isAnswered}`; ///${total}`;
  // $topRankValue.textContent = `${topPt.toFixed(0)}%`;
  $accuracyRateValue.textContent = `${accuracyRate.toFixed(1)}%`;
  $answerSpeedValue.textContent = `${answerSpeed.toFixed(2)}s`;

  revealStat($correctAnswersValue);
  revealStat($accuracyRateValue);
  revealStat($answerSpeedValue);

  // sublabels
  $topRankLabel.textContent = quips.rankLabel;

  $heroDescription.textContent =
    staticIq >= 120
      ? "Impressive! You're a sharp thinker."
      : staticIq >= 100
        ? "Solid score! You're doing great."
        : staticIq >= 80
          ? "You're picking things up. Keep training that brain."
          : "Every brain has potential. Keep going!";

  const timeMinutes = timeSpent / 1000 / 60;
  $completionTimeSub.textContent =
    timeMinutes < 2
      ? "Fast and clean"
      : timeMinutes < 5
        ? "Steady pace"
        : "Took your time";

  $accuracyRateSub.textContent =
    accuracyRate >= 80
      ? "Sharpshooter"
      : accuracyRate >= 50
        ? "Getting there"
        : "Room to improve";

  $correctAnswersSub.textContent =
    isCorrect === total
      ? "All or nothing 😎"
      : isCorrect >= total * 0.8
        ? "Almost perfect"
        : `${total - isCorrect} missed`;

  $chartMainLegend.innerHTML = quips.legendHtml;

  // todo(vmyshko): update with real comparison?
  // ===== Smarter Than =====
  const smarterGamers = Math.min(percetileRank * 0.95, 99);
  const smarterCoders = Math.min(percetileRank * 0.8, 95);
  $smarterGamers.textContent = `${smarterGamers.toFixed(0)}%`;
  $smarterCoders.textContent = `${smarterCoders.toFixed(0)}%`;
  $smarterGoldfish.textContent = "100%";
}

window.addEventListener("hashchange", onHashChanged);

// hotkeys
function bindingsOnKeypress({ code, target }) {
  const targetTagsToIgnore = ["INPUT", "SELECT"];
  if (targetTagsToIgnore.includes(target.tagName)) return;

  const keyBindingsMap = new Map([["KeyG", () => updateSeed()]]);

  keyBindingsMap.get(code)?.();
}

document.addEventListener("keydown", bindingsOnKeypress);

onHashChanged();

function showToast(message) {
  $toast.textContent = message;
  $toast.hidden = false;
  setTimeout(() => {
    $toast.hidden = true;
  }, 2000);
}

$btnShareResult.addEventListener("click", () =>
  shareLink(
    {
      title: "My IQ Test Result",
      text: `I scored ${$iqScoreValue.textContent} on the IQ test! Can you beat me?`,
      url: $testResultLink.value,
    },
    () => showToast("Link copied to clipboard"),
  ),
);

$btnChallengeFriend.addEventListener("click", () =>
  shareLink(
    {
      title: "IQ Test Challenge",
      text: `I scored ${$iqScoreValue.textContent} IQ on this test. Think you can beat me?`,
      url: $testShareLink.value,
    },
    () => showToast("Link copied to clipboard"),
  ),
);

$btnDownloadCertificate.addEventListener("click", () => {
  const resultId = getHashParameter("id");
  if (resultId) {
    window.open(`./certificate.html#id=${resultId}`, "_blank");
  }
});

{
  const $fieldset = $formContact.querySelector("fieldset");

  // the fieldset is disabled in html: a submit before the handler below exists
  // would reload the page with the message in the url
  try {
    // ensure user is signed in (anon)
    await signAnonUser();

    // try to pre-fill form
    const user = await getCurrentUser();
    const userData = (await getUserData(user.uid)) ?? {};
    const { displayName = "", email = "" } = userData;
  } catch (error) {
    console.warn("feedback form: no prefill", error);
  }

  $fieldset.disabled = false;

  const $$emojiInputs = document.querySelectorAll(".feedback-emoji");

  $$emojiInputs.forEach(($input) => {
    $input.addEventListener("change", () => {
      $feedbackExtra.hidden = false;
    });
  });

  $formContact.addEventListener("submit", async (e) => {
    e.preventDefault();

    const formData = new FormData($formContact);
    //disabling fieldset disables formdata fields from reading
    $fieldset.disabled = true;

    const resultId = getHashParameter("id");
    const message = formData.get("message");
    const selectedReaction = formData.get("reaction");

    try {
      // a verdict with words goes to the public reviews on the landing too
      await sendFeedback(
        { message, resultId, reaction: selectedReaction },
        { publish: Boolean(message?.trim()) },
      );

      // clear form
      $formContact.message.value = "";
      showFeedbackPopup("sent");
    } catch (error) {
      console.error("feedback not sent", error);
      showFeedbackPopup("failed");
    } finally {
      $fieldset.disabled = false;
    }
  });
}

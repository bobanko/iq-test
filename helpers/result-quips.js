// Captions of the result page that react to the score: the percentile card, the global rank card
// and the line under the IQ chart. Three equal tiers by "top X%"; each caption picks one of its
// variants at random on every visit, so a second look may say something new.
//   top: you are in the top X%; smarter: you are smarter than Y% of people (top + smarter = 100)

import { formatPercent } from "./ranking.js";

const TIERS = [
  {
    // the top third: tease the smart ones
    upTo: 33,
    percentileDesc: [
      (top, smarter) => `You are smarter than ${smarter}% of people. They've noticed, and they're tired of it`,
      (top, smarter) => `You are smarter than ${smarter}% of people. Please stop explaining things to them`,
      (top, smarter) => `You are smarter than ${smarter}% of people. Still can't fold a fitted sheet, though`,
      (top, smarter) => `You are smarter than ${smarter}% of people. Your group chat already knows`,
    ],
    rankLabel: [
      (top) => `Top ${top}% of test takers. Lonely up there? ✨`,
      (top) => `Top ${top}% of test takers. Try to stay humble ✨`,
      (top) => `Top ${top}% of test takers. Don't make it your whole personality ✨`,
      (top) => `Top ${top}% of test takers. Your mom will tell everyone ✨`,
    ],
    legendTop: (top) => top,
    legendFootnote: [
      "*you probably knew that already. And told everyone.",
      "*this does not make you right in every argument.",
      "*screenshot it now, you'll bring it up at dinner anyway.",
      '*still no excuse to start sentences with "well, actually".',
    ],
  },
  {
    // the middle third
    upTo: 66,
    percentileDesc: [
      (top, smarter) => `You are smarter than ${smarter}% of people. Perfectly balanced, as all things should be`,
      (top, smarter) => `You are smarter than ${smarter}% of people. The bell curve's favorite`,
      (top, smarter) => `You are smarter than ${smarter}% of people. Not bad, not bragging material either`,
      (top, smarter) => `You are smarter than ${smarter}% of people. Solidly, reliably fine`,
    ],
    rankLabel: [
      (top) => `Top ${top}% of test takers. Right in the thick of it ✨`,
      (top) => `Top ${top}% of test takers. The comfy middle ✨`,
      (top) => `Top ${top}% of test takers. Room above, room below ✨`,
      (top) => `Top ${top}% of test takers. "Average" is such a strong word ✨`,
    ],
    legendTop: (top) => top,
    legendFootnote: [
      "*the middle of the bell curve is the warmest spot.",
      "*half the world is behind you. Don't look at the other half.",
      "*not bad, not great, beautifully average. We mean it nicely.",
      "*most people are here. Great company, honestly.",
    ],
  },
  {
    // the bottom third: own up to it with a wink
    upTo: Infinity,
    percentileDesc: [
      (top, smarter) => `You are smarter than ${smarter}% of people. We tried to make it sound better`,
      (top, smarter) => `You are smarter than ${smarter}% of people. That's still not zero!`,
      (top, smarter) => `You are smarter than ${smarter}% of people. Someone has to make the rest feel smart`,
      (top, smarter) => `You are smarter than ${smarter}% of people. The test was rigged (it wasn't)`,
    ],
    rankLabel: [
      (top) => `Top ${top}% of test takers. It's a roomy top ✨`,
      (top) => `Top ${top}% of test takers. Technically still a top ✨`,
      (top) => `Top ${top}% of test takers. Plenty of room to climb ✨`,
      (top) => `Top ${top}% of test takers. It's about the journey ✨`,
    ],
    // the same share counted from the bottom, which is technically true
    legendTop: (top, smarter) => smarter,
    legendFootnote: [
      "*counting from the other end. We tried to cheer you up.",
      "*counting from the bottom. Every list has two ends.",
      "*sorted ascending. Not lying, just creative.",
      "*if you hold the chart upside down.",
    ],
  },
];

const pickAny = (variants) => variants[Math.floor(Math.random() * variants.length)];

export function getResultQuips(topPt, smarterPt) {
  const top = formatPercent(topPt);
  const smarter = formatPercent(smarterPt);
  // by the shown, rounded number: "top 33%" is always in the same tier
  const tier = TIERS.find(({ upTo }) => Number(top) <= upTo);

  return {
    percentileDesc: pickAny(tier.percentileDesc)(top, smarter),
    rankLabel: pickAny(tier.rankLabel)(top, smarter),
    legendHtml: `You are in the top <b class="highlight">${tier.legendTop(top, smarter)}%</b> of the smartest people in the world*
      <br /><small class="legend-footnote">${pickAny(tier.legendFootnote)}</small>`,
  };
}

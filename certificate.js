import domtoimage from "https://cdn.jsdelivr.net/npm/dom-to-image-more@3/+esm";
import { jsPDF } from "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm";

import { calcStaticIqByStats } from "./calc-iq.js";
import { getResultById, getAllResults } from "./endpoints/get-stats.js";
import {
  findCognitiveSubgroup,
  findCognitiveGroup,
} from "./helpers/cognitive-classification-system.js";
import { formatTimeSpan, getDisplayName } from "./helpers/common.js";
import { getHashParameter } from "./helpers/hash-param.js";
import { getBestIqPerUser, calcRankingStats } from "./helpers/ranking.js";
import { getPublicProfile } from "./endpoints/public-profile.js";
import { generateCertificateText } from "./helpers/tier-generator.js";
import { stringToHash } from "./helpers/hash-string.js";
import { getArchetype } from "./helpers/archetypes.js";
import { getSeededRandom } from "./helpers/seeded-random.js";
import { getModifiers } from "./helpers/modifiers.js";
import "./certificate.fbq.js";
import "./certificate.ga.js";

// design widths of the two card layouts (see .cert-page / .is-portrait)
const PAGE_WIDTH_PX = { landscape: 1140, portrait: 620 };
// narrower screens get the vertical card
const PORTRAIT_MAX_VIEWPORT_PX = 700;

// IQ range produced by calcStaticIqByStats
const IQ_MIN = 60;
const IQ_MAX = 140;

// per-answer timeSpent is stored in tenths of a second
const FAST_ANSWER_DS = 100;

// one perforation column per test question
const PUNCH_COLUMNS = 40;

// ===== Load build version =====

let buildVersion = "V4.2";
try {
  const res = await fetch("./version.json", { cache: "no-store" });
  if (res.ok) {
    const data = await res.json();
    buildVersion = data.version ?? buildVersion;
  }
} catch {
  /* keep default */
}

// ===== Layout (landscape / portrait) + mobile scaling =====

// null = pick by viewport; the demo panel can force one
let layoutOverride = null;

function getLayout() {
  if (layoutOverride) return layoutOverride;
  // layout viewport: window.innerWidth grows when mobile browsers zoom out
  // to fit a not yet scaled card
  return document.documentElement.clientWidth <= PORTRAIT_MAX_VIEWPORT_PX
    ? "portrait"
    : "landscape";
}

function updateCertScale() {
  const layout = getLayout();
  $certPage.classList.toggle("is-portrait", layout === "portrait");

  const padding = 16;
  const pageWidth = PAGE_WIDTH_PX[layout];
  const available = document.documentElement.clientWidth - padding;
  if (available < pageWidth) {
    $certPage.style.setProperty("--cert-zoom", available / pageWidth);
  } else {
    $certPage.style.removeProperty("--cert-zoom");
  }
}

updateCertScale();
window.addEventListener("resize", updateCertScale);

// ===== Static form parts: rulers + paper grain =====

function createRuler($ruler, { columns, labelEvery }) {
  const $labels = document.createElement("div");
  const $marks = document.createElement("div");
  $labels.className = "cert-ruler-labels";
  $marks.className = "cert-ruler-marks";

  $ruler.style.setProperty("--cols", columns);

  for (let column = 1; column <= columns; column++) {
    const isMajor = column === 1 || column % labelEvery === 0;
    if (isMajor) {
      const $label = document.createElement("span");
      $label.textContent = column;
      // placed by CSS: as a column (landscape) or a row (portrait)
      $label.style.setProperty("--i", column);
      $labels.append($label);
    }
    const $mark = document.createElement("i");
    $mark.classList.toggle("major", isMajor);
    $marks.append($mark);
  }

  $ruler.replaceChildren($labels, $marks);
}

// draws a stroke on a tile and its wrapped copies, so the tile repeats seamlessly
function drawWrapped(ctx, size, draw) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, dy);
      draw();
      ctx.restore();
    }
  }
}

function makePaperGrain() {
  const size = 320;
  const rnd = getSeededRandom(420);

  // dark layer (multiplied): speckle noise + darker fibers
  const $dark = document.createElement("canvas");
  $dark.width = size;
  $dark.height = size;
  const dctx = $dark.getContext("2d");
  const pixels = dctx.createImageData(size, size);
  let seed = 420;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels.data[i] = 105;
    pixels.data[i + 1] = 78;
    pixels.data[i + 2] = 46;
    pixels.data[i + 3] = (seed >>> 24) % 34;
  }
  dctx.putImageData(pixels, 0, 0);

  // light layer: pale, slightly raised fibers
  const $light = document.createElement("canvas");
  $light.width = size;
  $light.height = size;
  const lctx = $light.getContext("2d");

  const fiber = (ctx, color, alpha, width, maxLen, curl) => {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 4 + rnd() ** 2 * maxLen;
    const angle = rnd() * Math.PI * 2;
    const bend = (rnd() - 0.5) * len * curl;
    const x2 = x + Math.cos(angle) * len;
    const y2 = y + Math.sin(angle) * len;
    const cx = (x + x2) / 2 + Math.cos(angle + Math.PI / 2) * bend;
    const cy = (y + y2) / 2 + Math.sin(angle + Math.PI / 2) * bend;

    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    drawWrapped(ctx, size, () => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
    });
  };

  for (let i = 0; i < 170; i++) {
    fiber(dctx, "#6b5232", 0.1 + rnd() * 0.2, 0.4 + rnd() * 0.5, 18, 0.3);
  }
  for (let i = 0; i < 140; i++) {
    fiber(lctx, "#fffaf0", 0.35 + rnd() * 0.45, 0.6 + rnd() * 1.1, 30, 0.5);
  }

  $certPage.style.setProperty("--grain", `url("${$dark.toDataURL()}")`);
  $certPage.style.setProperty("--fibers", `url("${$light.toDataURL()}")`);
}

// ===== Paper wear: fingerprint + coffee ring (SVG) =====

function renderFingerprint($svg) {
  const rng = getSeededRandom(7);
  const f = (n) => n.toFixed(1);
  // broken ridges read as real skin minutiae
  const dash = () =>
    rng() < 0.35 ? "" : `stroke-dasharray="${f(18 + rng() * 70)} ${f(2 + rng() * 4)}"`;

  const ridges = [];

  // core loop: nested inverted U's with legs sweeping left
  for (let i = 0; i < 11; i++) {
    const rx = 3 + i * 4.3;
    const ry = 5 + i * 5.2;
    const top = -ry * 1.3;
    ridges.push(
      `<path d="M ${f(-rx - 10 - i)} 72 Q ${f(-rx)} 38 ${f(-rx)} 0 ` +
        `C ${f(-rx)} ${f(top)} ${f(rx)} ${f(top)} ${f(rx)} 0 ` +
        `Q ${f(rx)} 30 ${f(rx - 14 - i * 1.4)} 72" ${dash()} />`,
    );
  }

  // arches above the loop
  const loopPeak = -0.975 * (5 + 10 * 5.2);
  for (let k = 1; k <= 9; k++) {
    const peak = loopPeak - k * 4.4;
    const y0 = peak + 46 + k * 3;
    ridges.push(
      `<path d="M -78 ${f(y0)} Q ${f(-6 + rng() * 8)} ${f(2 * peak - y0)} 78 ${f(y0 - 6)}" ${dash()} />`,
    );
  }

  // flat ridges at the base of the finger
  for (let k = 0; k < 5; k++) {
    const y = 66 + k * 4.4;
    ridges.push(
      `<path d="M -78 ${f(y + 4)} Q 0 ${f(y - 8)} 78 ${f(y + 2)}" ${dash()} />`,
    );
  }

  $svg.innerHTML = `
    <defs>
      <filter id="fp-wobble" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves="2" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="d" />
        <feGaussianBlur in="d" stdDeviation="0.35" />
      </filter>
      <radialGradient id="fp-fade" cx="50%" cy="46%" r="50%">
        <stop offset="0%" stop-color="#fff" />
        <stop offset="62%" stop-color="#fff" stop-opacity="0.85" />
        <stop offset="100%" stop-color="#fff" stop-opacity="0" />
      </radialGradient>
      <mask id="fp-mask">
        <ellipse cx="0" cy="2" rx="62" ry="84" fill="url(#fp-fade)" />
      </mask>
    </defs>
    <g mask="url(#fp-mask)">
      <ellipse cx="0" cy="4" rx="58" ry="80" fill="#5c4f44" opacity="0.07" />
      <g filter="url(#fp-wobble)" fill="none" stroke="#4a3f36" stroke-width="1.7" stroke-linecap="round">
        ${ridges.join("")}
      </g>
    </g>`;
}

function renderCoffeeRing($svg) {
  const rng = getSeededRandom(19);
  const R = 104;
  const STEPS = 240;
  const TAU = Math.PI * 2;

  // smooth periodic noise: a few sines with random phases
  const waves = (amps) => {
    const parts = amps.map(([freq, amp]) => [freq, amp, rng() * TAU]);
    return (t) => parts.reduce((sum, [f, a, p]) => sum + a * Math.sin(f * t + p), 0);
  };
  const angleDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const bump = (t, center, spread) => Math.exp(-((angleDist(t, center) / spread) ** 2));

  const wobble = waves([[3, 1.6], [7, 0.9], [13, 0.5]]);
  const thicknessNoise = waves([[5, 0.9], [11, 0.6], [23, 0.35]]);

  // the cup was tilted: coffee pooled on the upper-left side, which is the
  // part of the ring lying on the card
  const DARK_SIDE = -2.55;
  const POOL = -1.75;

  const width = (t) =>
    Math.max(
      1,
      2.2 +
        thicknessNoise(t) +
        7 * bump(t, DARK_SIDE, 0.75) +
        6 * bump(t, POOL, 0.12),
    );

  const ringPath = (getWidth, from = 0, to = TAU) => {
    const outer = [];
    const inner = [];
    for (let i = 0; i <= STEPS; i++) {
      const t = from + ((to - from) * i) / STEPS;
      const r = R + wobble(t);
      const w = getWidth(t);
      outer.push([Math.cos(t) * r, Math.sin(t) * r]);
      inner.push([Math.cos(t) * (r - w), Math.sin(t) * (r - w)]);
    }
    const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L ");
    const isFull = to - from >= TAU;
    return isFull
      ? `M ${pts(outer)} Z M ${pts(inner.reverse())} Z`
      : `M ${pts(outer)} L ${pts(inner.reverse())} Z`;
  };

  // full light ring + darker band on the pooled side
  const baseRing = ringPath(width);
  const darkBand = ringPath(
    (t) => width(t) * (0.35 + 0.55 * bump(t, DARK_SIDE, 0.9)),
    DARK_SIDE - 1.5,
    DARK_SIDE + 1.5,
  );

  const splashes = Array.from({ length: 9 }, () => {
    const t = DARK_SIDE - 1 + rng() * 1.9;
    const dist = R + (rng() < 0.5 ? -1 : 1) * (8 + rng() * 16);
    const r = 0.5 + rng() ** 2.5 * 2.6;
    return `<circle cx="${(Math.cos(t) * dist).toFixed(1)}" cy="${(Math.sin(t) * dist).toFixed(1)}" r="${r.toFixed(1)}" />`;
  }).join("");

  $svg.innerHTML = `
    <defs>
      <filter id="coffee-stain" x="-10%" y="-10%" width="120%" height="120%">
        <!-- ragged, absorbed edges -->
        <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="11" result="edgeNoise" />
        <feDisplacementMap in="SourceGraphic" in2="edgeNoise" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="ragged" />
        <!-- uneven soak: modulate alpha with low-frequency noise -->
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="5" result="soak" />
        <feColorMatrix in="soak" type="matrix" values="
          0 0 0 0 1
          0 0 0 0 1
          0 0 0 0 1
          0.9 0 0 0 0.35" result="soakAlpha" />
        <feComposite in="ragged" in2="soakAlpha" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" />
      </filter>
    </defs>
    <g filter="url(#coffee-stain)">
      <path d="${baseRing}" fill="#5a3214" fill-opacity="0.62"
        stroke="#2e1606" stroke-width="0.7" stroke-opacity="0.6" />
      <path d="${darkBand}" fill="#241005" fill-opacity="0.75" />
      <g fill="#3d1f0a" fill-opacity="0.6">${splashes}</g>
    </g>`;
}

// ===== Torn card edge =====

const EDGE_CUT = 46; // matches --cut in certificate.css
const EDGE_INSET = 3; // room for the displaced edge to wander outward

function getCardPath(w, h) {
  const i = EDGE_INSET;
  const r = 12;
  return [
    `M ${EDGE_CUT} ${i}`,
    `H ${w - i - r} Q ${w - i} ${i} ${w - i} ${i + r}`,
    `V ${h - i - r} Q ${w - i} ${h - i} ${w - i - r} ${h - i}`,
    `H ${i + r} Q ${i} ${h - i} ${i} ${h - i - r}`,
    `V ${EDGE_CUT} Z`,
  ].join(" ");
}

// same noise for mask and rim, so the rim follows the torn edge exactly
function getEdgeFilter(id) {
  return `
    <filter id="${id}" x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="4" seed="7" result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" />
    </filter>`;
}

function applyCardEdge() {
  const w = Math.round($certPage.offsetWidth);
  const h = Math.round($certPage.offsetHeight);
  if (!w || !h) return;

  const d = getCardPath(w, h);
  const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${getEdgeFilter("e")}<path d="${d}" fill="#fff" filter="url(#e)"/></svg>`;
  $certPage.style.setProperty(
    "--edge-mask",
    `url("data:image/svg+xml,${encodeURIComponent(mask)}")`,
  );
  $certPage.classList.add("has-edge-mask");

  $certEdge.setAttribute("viewBox", `0 0 ${w} ${h}`);
  $certEdge.innerHTML = `${getEdgeFilter("edge-rim")}
    <path d="${d}" fill="none" stroke="#fbf7ea" stroke-width="3" opacity="0.7" filter="url(#edge-rim)" />
    <path d="${d}" fill="none" stroke="#8a7553" stroke-width="0.8" opacity="0.35" filter="url(#edge-rim)" />`;
}

new ResizeObserver(applyCardEdge).observe($certPage);

// where the cup and the thumb landed: stable per certificate (seeded)
function placeWear(seed) {
  // decorrelate from the other seeded generators that share this seed
  const rng = getSeededRandom((Math.imul(seed, 2654435761) >>> 0) || 1);
  const range = (min, max) => min + rng() * (max - min);

  // coffee: 0..90deg turn, ~150px of travel around the bottom-right corner
  $certPage.style.setProperty("--coffee-rot", `${range(0, 90).toFixed(1)}deg`);
  $certPage.style.setProperty("--coffee-dx", `${range(-110, 40).toFixed(0)}px`);
  $certPage.style.setProperty("--coffee-dy", `${range(-60, 40).toFixed(0)}px`);

  // thumb: stays on the first punch columns, clear of the row labels
  $certPage.style.setProperty("--fp-rot", `${range(30, 60).toFixed(1)}deg`);
  $certPage.style.setProperty("--fp-dx", `${range(0, 60).toFixed(0)}px`);
  $certPage.style.setProperty("--fp-dy", `${range(-12, 12).toFixed(0)}px`);
}

createRuler($certRuler, { columns: PUNCH_COLUMNS, labelEvery: 5 });
createRuler($certPunchRuler, { columns: PUNCH_COLUMNS, labelEvery: 5 });
makePaperGrain();
renderFingerprint($certFingerprint);
renderCoffeeRing($certCoffee);

// ===== Fill template slots =====

function fillTemplate($root, data) {
  const $$slots = $root.querySelectorAll("[data-cert]");
  $$slots.forEach(($el) => {
    const key = $el.dataset.cert;
    if (key in data) {
      $el.textContent = data[key];
    }
  });
}

function stripEmoji(text) {
  return text.replace(/[\p{Extended_Pictographic}️‍]/gu, "").trim();
}

// ===== Fun stats generator =====

function generateFunStats({ accuracy, speed, seed }) {
  const rng = getSeededRandom(seed);
  const patternRecognition = Math.min(
    99,
    Math.max(5, Math.round(accuracy * 100 + (rng() * 10 - 5))),
  );
  const logicStability = Math.min(
    99,
    Math.max(5, Math.round(accuracy * 70 + rng() * 30)),
  );
  const reactionSpeed = Math.min(
    99,
    Math.max(5, Math.round(Math.max(0, 100 - speed * 2) + rng() * 10)),
  );
  const sanity = Math.round(rng() * 25 + 5);
  return { patternRecognition, logicStability, reactionSpeed, sanity };
}

// ===== Telemetry (thermal-printed bars) =====

const STAT_BAR_CELLS = 14;

function renderStats(stats) {
  $certStats.replaceChildren(
    ...stats.flatMap(([label, value]) => {
      const $dt = document.createElement("dt");
      $dt.textContent = label;

      // thermal-printed blocks: solid for filled, dot-screen for empty
      const filled = Math.round((value / 100) * STAT_BAR_CELLS);
      const $bar = document.createElement("span");
      $bar.className = "cert-stat-bar";
      for (let i = 0; i < STAT_BAR_CELLS; i++) {
        const $cell = document.createElement("i");
        $cell.classList.toggle("filled", i < filled);
        $bar.append($cell);
      }

      const $value = document.createElement("span");
      $value.textContent = `${value}%`;

      const $dd = document.createElement("dd");
      $dd.className = "imprint";
      $dd.append($bar, $value);

      return [$dt, $dd];
    }),
  );
}

// ===== Score distribution =====

function getDensityCurve(iqs) {
  const STEP = 2;
  const xs = [];
  for (let x = IQ_MIN; x <= IQ_MAX; x += STEP) xs.push(x);

  // too few results for a meaningful shape: fall back to the textbook bell
  if (iqs.length < 5) {
    return {
      xs,
      ys: xs.map((x) => Math.exp(-0.5 * ((x - 100) / 15) ** 2)),
      step: STEP,
    };
  }

  // gaussian KDE with Silverman's bandwidth, so small samples stay smooth
  const mean = iqs.reduce((sum, v) => sum + v, 0) / iqs.length;
  const sd = Math.sqrt(
    iqs.reduce((sum, v) => sum + (v - mean) ** 2, 0) / iqs.length,
  );
  const bandwidth = Math.max(3, 1.06 * (sd || 15) * iqs.length ** -0.2);

  const ys = xs.map((x) =>
    iqs.reduce((sum, v) => sum + Math.exp(-0.5 * ((x - v) / bandwidth) ** 2), 0),
  );

  return { xs, ys, step: STEP };
}

function renderDistribution(iqs, userIq) {
  const { xs, ys, step } = getDensityCurve(iqs);
  const peak = Math.max(...ys) || 1;
  const range = IQ_MAX - IQ_MIN;

  // viewBox is 0..100 on both axes; keep headroom for the YOU tag
  const toX = (iq) => ((Math.min(IQ_MAX, Math.max(IQ_MIN, iq)) - IQ_MIN) / range) * 100;
  const toY = (density) => 100 - (density / peak) * 76;

  // stepped "plotter" line
  let line = "";
  xs.forEach((x, i) => {
    const x0 = toX(x - step / 2).toFixed(2);
    const x1 = toX(x + step / 2).toFixed(2);
    const y = toY(ys[i]).toFixed(2);
    line += i === 0 ? `M ${x0} ${y} H ${x1}` : ` V ${y} H ${x1}`;
  });

  $certPlot.querySelector(".cert-plot-line").setAttribute("d", line);
  $certPlot
    .querySelector(".cert-plot-area")
    .setAttribute("d", `${line} V 100 H 0 Z`);

  const userIndex = Math.round(
    (Math.min(IQ_MAX, Math.max(IQ_MIN, userIq)) - IQ_MIN) / step,
  );
  const userX = toX(userIq);
  const userY = toY(ys[userIndex]);

  $certPlot.style.setProperty("--x", `${userX}%`);
  $certPlot.style.setProperty("--y", `${userY}%`);
  $certPlot.style.setProperty(
    "--tag-shift",
    userX > 82 ? "calc(-100% + 6px)" : userX < 18 ? "-6px" : "-50%",
  );
}

// ===== Grade (felt marker) =====

function getGrade(iq) {
  // one red felt marker for every grade: green/blue read poorly on the cream card
  const color = "#c81e1e";
  if (iq >= 132) return { grade: "S+", color };
  if (iq >= 120) return { grade: "A+", color };
  if (iq >= 98) return { grade: "B-", color };
  if (iq >= 75) return { grade: "C", color };
  return { grade: "D-", color };
}

// hand-drawn glyph strokes, one felt-tip pass each
const MARKER_STROKES = {
  S: "M 34 10 C 16 4, 4 16, 18 26 C 34 36, 36 52, 12 52 C 4 52, 2 46, 5 42",
  A: "M 6 52 L 21 6 L 35 53 M 10 35 C 18 33, 27 33, 33 34",
  B: "M 9 7 L 8 52 M 8 8 C 28 5, 34 21, 10 28 C 33 29, 37 49, 8 52",
  C: "M 34 14 C 22 3, 5 12, 6 31 C 7 49, 23 55, 35 45",
  D: "M 9 7 L 8 52 M 8 8 C 33 8, 36 49, 8 52",
  F: "M 10 8 L 9 53 M 9 9 L 33 7 M 9 29 L 27 28",
  "+": "M 49 18 L 48 41 M 38 30 L 60 29",
  "-": "M 40 31 L 60 30",
  "?": "M 41 16 C 43 7, 58 7, 57 18 C 56 26, 47 28, 48 36 M 48 46 L 48 49",
};

function renderGrade(iq) {
  const { grade, color } = getGrade(iq);
  const chars = grade.split("");

  const letters = chars
    .map((ch, idx) => {
      const d = MARKER_STROKES[ch];
      if (!d) return "";
      const dx = idx === 0 ? 0 : 4;
      return `
        <path d="${d}" transform="translate(${dx} 0)" stroke-width="6.4" opacity="0.82" />
        <path d="${d}" transform="translate(${dx + 0.4} 0.3)" stroke-width="3.2" opacity="0.55" />`;
    })
    .join("");

  const hasSecond = chars.length > 1;
  const rx = hasSecond ? 45 : 33;
  const cx = hasSecond ? 33 : 21;

  $certGrade.setAttribute("aria-label", `Grade ${grade}`);
  $certGrade.innerHTML = `
    <defs>
      <filter id="marker-felt" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.35" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
    <g filter="url(#marker-felt)" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">
      <!-- open hand-drawn oval around the grade -->
      <path d="M ${cx - rx + 6} 8 C ${cx - rx - 10} 26, ${cx - rx + 4} 64, ${cx + 4} 63 C ${cx + rx + 8} 62, ${cx + rx + 6} 12, ${cx + 2} 4 C ${cx - 16} 1, ${cx - rx + 14} 11, ${cx - rx + 10} 18"
        stroke-width="3.6" opacity="0.78" />
      <!-- double underline swoosh -->
      <path d="M -6 68 Q ${cx} 63 ${cx + rx + 6} 66" stroke-width="4.2" opacity="0.84" />
      <path d="M 4 74 Q ${cx + 4} 70 ${cx + rx - 2} 72" stroke-width="2.5" opacity="0.65" />
      ${letters}
    </g>`;
}

// ===== Name underline (same felt marker as the grade) =====

function renderNameMark() {
  const w = Math.round($certName.offsetWidth) + 10;
  if (w < 20) return;
  const h = 16;
  const color = getGrade(0).color;
  const rng = getSeededRandom(w * 7919);
  const j = (n) => ((rng() - 0.5) * n).toFixed(1);

  const main = `M 2 ${5 + +j(1.5)} Q ${(w * 0.42).toFixed(1)} ${1.5 + +j(2)} ${w - 2} ${4 + +j(1.5)}`;
  const second = `M 9 ${11 + +j(1)} Q ${(w * 0.55).toFixed(1)} ${8 + +j(2)} ${w - 12} ${10 + +j(1)}`;

  $certNameMark.setAttribute("viewBox", `0 0 ${w} ${h}`);
  $certNameMark.setAttribute("width", w);
  $certNameMark.innerHTML = `
    <defs>
      <filter id="name-felt" x="-4%" y="-60%" width="108%" height="220%">
        <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
    <g filter="url(#name-felt)" fill="none" stroke="${color}" stroke-linecap="round">
      <path d="${main}" stroke-width="3.8" opacity="0.84" />
      <path d="${main}" transform="translate(0.4 0.3)" stroke-width="1.9" opacity="0.5" />
      <path d="${second}" stroke-width="2.3" opacity="0.65" />
    </g>`;
}

// name width changes with web fonts loading and with the layout
new ResizeObserver(renderNameMark).observe($certName);

// ===== Perforations =====

const PUNCH_ROWS = [
  ["OK", (a) => a.isCorrect === true],
  ["ERR", (a) => a.isAnswered && a.isCorrect === false],
  ["SKP", (a) => !a.isAnswered],
  ["FST", (a) => a.isAnswered && a.timeSpent != null && a.timeSpent < FAST_ANSWER_DS],
];

function renderPerforations(answers) {
  $certPunchGrid.style.setProperty("--cols", PUNCH_COLUMNS);
  $certPunchGrid.replaceChildren(
    ...PUNCH_ROWS.map(([label, isPunched]) => {
      const $row = document.createElement("div");
      $row.className = "cert-punch-row";

      const $label = document.createElement("span");
      $label.className = "cert-punch-label";
      $label.textContent = label;
      $row.append($label);

      for (let column = 0; column < PUNCH_COLUMNS; column++) {
        const $cell = document.createElement("i");
        $cell.className = "cert-punch-cell";
        const answer = answers[column];
        $cell.classList.toggle("punched", Boolean(answer && isPunched(answer)));
        $row.append($cell);
      }
      return $row;
    }),
  );
}

// ===== Inline fonts for dom-to-image =====

// families the certificate actually renders with
const EXPORT_FONT_FAMILIES = [
  "Inter",
  "IBM Plex Mono",
  "Permanent Marker",
  "Gloria Hallelujah",
];
const EXPORT_FONT_SUBSETS = ["latin", "latin-ext", "cyrillic", "cyrillic-ext"];

async function toDataUrl(url) {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

function collectRules(sheet, out = []) {
  let rules;
  try {
    rules = sheet.cssRules;
  } catch {
    return out; // cross-origin sheet
  }
  for (const rule of rules) {
    out.push(rule);
    if (rule instanceof CSSImportRule && rule.styleSheet) {
      collectRules(rule.styleSheet, out);
    }
  }
  return out;
}

async function inlineFonts() {
  const rules = [...document.styleSheets].flatMap((sheet) =>
    collectRules(sheet),
  );

  // local @font-face rules (e.g. Caveat Adjusted)
  const localChunks = await Promise.all(
    rules
      .filter((rule) => rule instanceof CSSFontFaceRule)
      .map(async (rule) => {
        const src = rule.style.getPropertyValue("src");
        const urlMatch = src.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/);
        if (!urlMatch) return rule.cssText;
        try {
          return rule.cssText.replace(
            urlMatch[0],
            `url(${await toDataUrl(urlMatch[1])})`,
          );
        } catch {
          return rule.cssText;
        }
      }),
  );

  // Google Fonts @imports: only used families and subsets
  const importUrls = [
    ...new Set(
      rules
        .filter(
          (rule) =>
            rule instanceof CSSImportRule &&
            rule.href?.includes("fonts.googleapis.com"),
        )
        .map((rule) => rule.href),
    ),
  ];

  const importChunks = await Promise.all(
    importUrls.map(async (url) => {
      try {
        const cssText = await (await fetch(url)).text();
        const faces = [
          ...cssText.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*{[^}]*})/g),
        ].filter(
          ([, subset, face]) =>
            EXPORT_FONT_SUBSETS.includes(subset) &&
            EXPORT_FONT_FAMILIES.some((family) =>
              face.includes(`font-family: '${family}'`),
            ),
        );

        const inlined = await Promise.all(
          faces.map(async ([, , face]) => {
            const urlMatch = face.match(/url\((https?:\/\/[^)]+)\)/);
            if (!urlMatch) return face;
            try {
              return face.replace(
                urlMatch[0],
                `url(${await toDataUrl(urlMatch[1])})`,
              );
            } catch {
              return face;
            }
          }),
        );
        return inlined.join("\n");
      } catch {
        return "";
      }
    }),
  );

  const $style = document.createElement("style");
  $style.textContent = [...localChunks, ...importChunks].join("\n");
  return $style;
}

// ===== Render canvas from cert page =====

async function renderCanvas() {
  // Reset zoom so the element renders at native width
  $certPage.style.zoom = "1";
  $certPage.style.removeProperty("--cert-zoom");
  void $certPage.offsetHeight;

  // Inline fonts as base64 for SVG foreignObject
  const $fontStyle = await inlineFonts();
  $certPage.prepend($fontStyle);

  try {
    return await domtoimage.toCanvas($certPage, { scale: 2 });
  } finally {
    $fontStyle.remove();
    $certPage.style.removeProperty("zoom");
    updateCertScale();
  }
}

// ===== Download handlers =====

$btnDownloadPdf.addEventListener("click", async () => {
  const canvas = await renderCanvas();

  // flatten the clipped corner onto white, JPEG has no alpha
  const flat = document.createElement("canvas");
  flat.width = canvas.width;
  flat.height = canvas.height;
  const ctx = flat.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, flat.width, flat.height);
  ctx.drawImage(canvas, 0, 0);
  const imgData = flat.toDataURL("image/jpeg", 0.95);

  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: flat.height > flat.width ? "portrait" : "landscape",
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const scale = Math.min(
    (pageW - margin * 2) / flat.width,
    (pageH - margin * 2) / flat.height,
  );
  const imgW = flat.width * scale;
  const imgH = flat.height * scale;
  pdf.addImage(
    imgData,
    "JPEG",
    (pageW - imgW) / 2,
    (pageH - imgH) / 2,
    imgW,
    imgH,
  );
  pdf.save(`iq-certificate-${safeDate}.pdf`);
});

$btnDownloadPng.addEventListener("click", async () => {
  const canvas = await renderCanvas();

  const $link = document.createElement("a");
  $link.download = `iq-certificate-${safeDate}.png`;
  $link.href = canvas.toDataURL("image/png");
  $link.click();
});

// ===== Load result and fill certificate =====

let safeDate = "certificate";

function fillCertificate({
  playerName,
  staticIq,
  topPt,
  percentileRank,
  isCorrect,
  isAnswered,
  timeSpent,
  seed,
  allBestIqs,
  dateStr,
  resultId: rid,
  answers,
}) {
  const accuracy = isAnswered ? isCorrect / isAnswered : 0;
  const accuracyPct = Math.round(accuracy * 100);
  const answerSpeed = isAnswered ? timeSpent / 1000 / isAnswered : 0;

  const group = findCognitiveGroup(staticIq);

  const certText = generateCertificateText({
    name: playerName,
    iq: staticIq,
    accuracy: accuracyPct,
    time: formatTimeSpan(timeSpent),
    correct: isCorrect,
    total: isAnswered,
    topPt: topPt.toFixed(0),
    subgroup: findCognitiveSubgroup(staticIq).name,
    seed,
  });

  const archetype = getArchetype(answerSpeed, accuracy);
  const funStats = generateFunStats({ accuracy, speed: answerSpeed, seed });
  const modifiers = getModifiers(answers ?? []);

  // ===== Test ID =====
  const rng = getSeededRandom(seed);
  const testIdHex = Math.floor(rng() * 0xffff)
    .toString(16)
    .toUpperCase()
    .padStart(4, "0");
  const testId = `420-${testIdHex.slice(0, 2)}${staticIq.toFixed(0).slice(-1)}${testIdHex.slice(2)}-FF`;

  const iqText = staticIq.toFixed(0);

  fillTemplate($certPage, {
    iqScore: iqText,
    youTag: `YOU: ${iqText}`,
    playerName,
    status: group.name,
    percentile: `${percentileRank.toFixed(1)}th percentile`,
    thinkingType: certText.thinkingType,
    archetype: stripEmoji(archetype.name),
    archetypeTraits: certText.thinkingBullets.join(" · "),
    testId,
    timestamp: dateStr || new Date().toISOString().slice(0, 10),
    verifiedBy: "NOBODY",
    trustedBy: "YOU",
    evaluator: `ARTIFICIAL ${buildVersion}`,
  });

  $certPage.querySelector(".cert-chart-legend").innerHTML =
    `TOP <b>${Math.max(topPt, 0.1).toFixed(topPt < 1 ? 1 : 0)}%</b> OF TEST TAKERS`;

  renderStats([
    ["PATTERN RECOGNITION", funStats.patternRecognition],
    ["LOGIC STABILITY", funStats.logicStability],
    ["REACTION SPEED", funStats.reactionSpeed],
    ["SANITY", funStats.sanity],
  ]);

  // ===== Modifiers =====
  $certModifiers.textContent = modifiers.length
    ? modifiers.map((m) => m.label.toUpperCase()).join(" · ")
    : "NONE";

  // ===== QR code =====
  const certUrl = rid
    ? `https://420iq.lol/certificate.html#id=${rid}`
    : "https://420iq.lol/certificate.html";
  $certQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(certUrl)}&size=200x200&margin=0&format=svg`;

  renderGrade(staticIq);
  placeWear(seed);
  renderPerforations(answers ?? []);
  renderDistribution(allBestIqs ?? [], staticIq);
}

const resultId = getHashParameter("id");

if (!resultId) {
  // ===== Demo mode =====
  let demoSeed = 42;
  const TOTAL_QUESTIONS = 40;
  const DEMO_IQS = [60, 70, 80, 90, 95, 100, 100, 105, 110, 115, 120, 130, 140];

  function getDemoValues() {
    return {
      correct: Number($demoCorrectSlider.value),
      timeSec: Number($demoTimeSlider.value),
    };
  }

  function buildDemoAnswers({ correct, timeSec }) {
    const rng = getSeededRandom(demoSeed);
    const avgDs = (timeSec * 10) / TOTAL_QUESTIONS;

    // scatter correct answers across the card instead of the first N
    const order = Array.from({ length: TOTAL_QUESTIONS }, (_, i) => i).sort(
      () => rng() - 0.5,
    );
    const correctSet = new Set(order.slice(0, correct));

    return Array.from({ length: TOTAL_QUESTIONS }, (_, i) => {
      const isAnswered = correctSet.has(i) || rng() > 0.08;
      return {
        questionIndex: i,
        isAnswered,
        isCorrect: isAnswered ? correctSet.has(i) : null,
        timeSpent: Math.round(avgDs * (0.3 + rng() * 1.4)),
      };
    });
  }

  function renderDemo() {
    const { correct, timeSec } = getDemoValues();
    const timeSpent = timeSec * 1000;
    const iq = calcStaticIqByStats({
      isCorrect: correct,
      total: TOTAL_QUESTIONS,
    });

    const { topPercent: topPt, percentileRank } = calcRankingStats(
      DEMO_IQS,
      iq,
    );

    const demoAnswers = buildDemoAnswers({ correct, timeSec });

    fillCertificate({
      playerName: "John Doe",
      staticIq: iq,
      isCorrect: correct,
      isAnswered: demoAnswers.filter((a) => a.isAnswered).length,
      timeSpent,
      topPt,
      percentileRank,
      seed: demoSeed,
      allBestIqs: DEMO_IQS,
      dateStr: new Date().toISOString().slice(0, 10).replaceAll("-", "."),
      resultId: null,
      answers: demoAnswers,
    });
  }

  renderDemo();

  $btnDemoShuffle.addEventListener("click", () => {
    demoSeed = Math.floor(Math.random() * 2 ** 32);
    renderDemo();
  });

  $demoCorrectSlider.addEventListener("input", () => {
    $demoCorrectValue.textContent = `${$demoCorrectSlider.value}/${TOTAL_QUESTIONS}`;
    renderDemo();
  });

  $demoTimeSlider.addEventListener("input", () => {
    $demoTimeValue.textContent = formatTimeSpan(
      Number($demoTimeSlider.value) * 1000,
    );
    renderDemo();
  });

  const LAYOUTS = [null, "landscape", "portrait"];
  $btnDemoLayout.addEventListener("click", () => {
    layoutOverride = LAYOUTS[(LAYOUTS.indexOf(layoutOverride) + 1) % LAYOUTS.length];
    $btnDemoLayout.textContent = `⇄ Layout: ${layoutOverride ?? "auto"}`;
    updateCertScale();
  });

  $certLoading.hidden = true;
  $certDemo.hidden = false;
  $certActions.hidden = false;
  $btnBackToResult.hidden = true;
} else {
  try {
    const [userResult, allResults] = await Promise.all([
      getResultById(resultId),
      getAllResults(),
    ]);

    const userData = (await getPublicProfile(userResult._userId)) ?? {};
    const playerName = getDisplayName(userData);

    const { stats, datePassed } = userResult;
    const staticIq = calcStaticIqByStats(stats);

    const bestIqByUser = getBestIqPerUser(allResults);
    const allBestIqs = Object.values(bestIqByUser);
    const { topPercent: topPt, percentileRank } = calcRankingStats(
      allBestIqs,
      staticIq,
    );

    const { isAnswered, isCorrect, timeSpent } = stats;
    const dateObj = datePassed.toDate();
    safeDate = dateObj.toLocaleDateString().replaceAll("/", "-");
    const dateStr = `${dateObj.getFullYear()}.${String(dateObj.getMonth() + 1).padStart(2, "0")}.${String(dateObj.getDate()).padStart(2, "0")}`;

    fillCertificate({
      playerName,
      staticIq,
      topPt,
      percentileRank,
      isCorrect,
      isAnswered,
      timeSpent,
      seed: stringToHash(resultId),
      allBestIqs,
      dateStr,
      resultId,
      answers: userResult.zAnswers ?? [],
    });

    $btnBackToResult.href = `./result.html#id=${resultId}`;

    $certLoading.hidden = true;
    $certActions.hidden = false;
  } catch (err) {
    console.error("🔥 Failed to load certificate:", err);
    $certLoading.hidden = true;
    $certError.hidden = false;
  }
}

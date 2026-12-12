import "./404.fbq.js";
import "./404.ga.js";
import "./404.gtm.js";

// the "0" in "404" is a random brain from the result page
const BRAINS = [
  "brain-default.webp",
  "brain-dead.webp",
  "brain-dummy.webp",
  "brain-potato.webp",
  "brain-reptilian.webp",
  "brain-smoker.webp",
  "brain-cosmic.webp",
  "brain-cyber.webp",
  "brain-krang.webp",
  "brain-overthinker.webp",
  "brain-panic-mode.webp",
  "brain-risk-taker.webp",
  "brain-second-wind.webp",
  "brain-slow-and-steady.webp",
  "brain-unpredictable.webp",
];

const brain = BRAINS[Math.floor(Math.random() * BRAINS.length)];
$brainImg.src = `/images/brains/${brain}`;

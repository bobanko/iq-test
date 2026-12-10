import "./404.fbq.js";
import "./404.ga.js";

// the "0" in "404" is a random brain from the result page
const BRAINS = [
  "brain-default.webp",
  "brain-dead.webp",
  "brain-dummy.webp",
  "brain-potato.webp",
  "brain-reptilian.webp",
  "brain-smoker.webp",
];

const brain = BRAINS[Math.floor(Math.random() * BRAINS.length)];
$brainImg.src = `/images/brains/${brain}`;

import "./404.fbq.js";
import "./404.ga.js";

// the "0" in "404" is a random brain from the result page
const BRAINS = [
  "brain-default.png",
  "brain-dead.png",
  "brain-dummy.png",
  "brain-potato.png",
  "brain-reptilian.png",
  "brain-smoker.png",
];

const brain = BRAINS[Math.floor(Math.random() * BRAINS.length)];
$brainImg.src = `/images/brains/${brain}`;

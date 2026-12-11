import { emojiFlags, countries } from "../countries.mapping.js";
import { getDisplayName } from "./common.js";

// Verdicts of the result page form, shared by the public reviews and the admin feedback page.
// color: card hue, like the stat cards of the result page; translation: key in translations.js
export const REACTIONS = {
  "too-easy": {
    emoji: "😎",
    label: "Too easy",
    color: "#eaf4fe",
    translation: "reaction-too-easy",
  },
  hard: { emoji: "🤯", label: "Hard", color: "#fef8e2", translation: "reaction-hard" },
  guessed: {
    emoji: "💀",
    label: "I guessed everything",
    color: "#feebee",
    translation: "reaction-guessed",
  },
};

const timeAgo = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

function formatTimeAgo(date) {
  const seconds = (date - Date.now()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return timeAgo.format(Math.round(seconds / size), unit);
  }
  return timeAgo.format(0, "minute");
}

function createElement(tag, className, text) {
  const $el = document.createElement(tag);
  if (className) $el.className = className;
  if (text != null) $el.textContent = text;
  return $el;
}

// a public review (endpoints/public-feedback.js) as a card, styles/reviews.css
export function renderReviewCard({ message, reaction, displayName, countryCode, createdAt }) {
  const kind = REACTIONS[reaction] ?? { emoji: "💬", label: "Verdict", color: "#f6f7f9" };

  const $card = createElement("article", "review-card");
  $card.style.setProperty("--color", kind.color);

  const $head = createElement("div", "review-card-head");
  $head.append(createElement("span", "review-card-emoji", kind.emoji));
  const $label = createElement("span", "review-card-reaction", kind.label);
  if (kind.translation) $label.dataset.translation = kind.translation;
  $head.append($label);
  $card.append($head);

  $card.append(createElement("p", "review-card-message", message));

  const $foot = createElement("div", "review-card-foot");
  const flag = emojiFlags[countryCode];
  const $who = createElement(
    "span",
    "review-card-who",
    `${flag ? flag + " " : ""}${getDisplayName({ displayName })}`,
  );
  if (countryCode) $who.title = countries[countryCode] || countryCode;
  $foot.append($who);

  const date = createdAt?.toDate?.();
  if (date) {
    const $date = createElement("time", "review-card-date", formatTimeAgo(date));
    $date.dateTime = date.toISOString();
    $date.title = date.toLocaleString();
    $foot.append($date);
  }
  $card.append($foot);

  return $card;
}

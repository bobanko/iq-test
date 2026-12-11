import { getAllFeedback } from "./endpoints/get-feedback.js";
import { getUserData } from "./endpoints/user-data.js";
import { deleteFeedback } from "./endpoints/delete-feedback.js";
import { initAdminBar } from "./helpers/admin-bar.js";
import { emojiFlags, countries } from "./countries.mapping.js";
import { getPublicFeedback, unpublishFeedback } from "./endpoints/public-feedback.js";
import { REACTIONS } from "./helpers/reviews.js";

// Admin only: feedback has emails, firestore.rules let only admins read it.
// Two kinds of feedback: the landing contact form (name, email, subject, message)
// and the verdict on the result page (reaction, resultId, optional message).
// A verdict with words is also published right away as a public review (public-feedback/{id}):
// an admin can take it down here.
// Styled like the result page cards: styles/feedback.css.

const CONTACT = { emoji: "✉️", label: "Message", color: "#f6f7f9" };
const OTHER_REACTION_COLOR = "#f3e8fd"; // old verdicts stored the emoji itself

function getKind({ reaction, subject }) {
  if (!reaction) return { ...CONTACT, label: subject || CONTACT.label };
  return (
    REACTIONS[reaction] ?? { emoji: reaction, label: "Verdict", color: OTHER_REACTION_COLOR }
  );
}

function createElement(tag, className, text) {
  const $el = document.createElement(tag);
  if (className) $el.className = className;
  if (text != null) $el.textContent = text;
  return $el;
}

// ===== Summary cards =====

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function renderStats(feedbacks) {
  const verdicts = feedbacks.filter((fb) => fb.reaction);
  const cards = [
    {
      emoji: "💬",
      label: "total",
      value: feedbacks.length,
      sub: `${plural(feedbacks.length - verdicts.length, "message")} · ${plural(verdicts.length, "verdict")}`,
      color: "#eaf4fe",
    },
    ...Object.entries(REACTIONS).map(([key, { emoji, label, color }]) => ({
      emoji,
      label,
      value: verdicts.filter((fb) => fb.reaction === key).length,
      color,
    })),
  ];

  $feedbackStats.replaceChildren(
    ...cards.map(({ emoji, label, value, sub, color }) => {
      const $card = createElement("div", "feedback-stat");
      $card.style.setProperty("--color", color);

      const $row = createElement("div", "flex-row align-center gap-10");
      $row.append(
        createElement("span", "feedback-stat-icon", emoji),
        (() => {
          const $col = createElement("div", "flex-col");
          $col.append(
            createElement("span", "feedback-stat-label", label),
            createElement("span", "feedback-stat-value", value),
          );
          return $col;
        })(),
      );
      $card.append($row);
      if (sub) $card.append(createElement("span", "feedback-stat-sub", sub));
      return $card;
    }),
  );
  $feedbackStats.hidden = false;
}

// ===== Feedback cards =====

// isPublic: shown in the public reviews (landing, reviews.html)
function renderFeedbackItem(feedback, { isPublic = false } = {}) {
  const { id, message, email, displayName, userName, countryCode, createdAt, resultId } =
    feedback;
  const kind = getKind(feedback);

  const $card = createElement("article", "feedback-card");
  $card.style.setProperty("--color", kind.color);

  $card.append(createElement("span", "feedback-card-icon", kind.emoji));

  const $body = createElement("div", "feedback-card-body");

  // title, date, delete
  const $head = createElement("div", "feedback-card-head");
  $head.append(createElement("span", "feedback-card-title", kind.label));

  const date = createdAt ? new Date(createdAt.seconds * 1000) : null;
  const $date = createElement(
    "time",
    "feedback-card-date",
    date ? date.toLocaleString() : "no date",
  );
  if (date) $date.dateTime = date.toISOString();
  $head.append($date);

  if (isPublic) {
    const $btnHide = createElement("button", "feedback-card-public", "📢 public · hide");
    $btnHide.title = "Shown in the reviews on the landing: take it down (the feedback stays here)";
    $btnHide.addEventListener("click", async () => {
      if (!confirm("Take this review down from the site?")) return;
      try {
        await unpublishFeedback(id);
        $btnHide.remove();
      } catch (err) {
        alert("Failed to hide: " + err.message);
      }
    });
    $head.append($btnHide);
  }

  const $btnDelete = createElement("button", "feedback-card-delete", "🗑️");
  $btnDelete.title = "Delete feedback";
  $btnDelete.addEventListener("click", async () => {
    if (!confirm("Delete this feedback?" + (isPublic ? " It goes from the site too." : "")))
      return;
    try {
      if (isPublic) await unpublishFeedback(id);
      await deleteFeedback(id);
      $card.remove();
    } catch (err) {
      alert("Failed to delete: " + err.message);
    }
  });
  $head.append($btnDelete);
  $body.append($head);

  if (message) $body.append(createElement("p", "feedback-card-message", message));

  // who + links
  const $meta = createElement("div", "feedback-card-meta");
  const flag = emojiFlags[countryCode];
  const $who = createElement(
    "span",
    null,
    `${flag ? flag + " " : ""}${displayName || userName || "anon"}`,
  );
  if (countryCode) $who.title = countries[countryCode] || countryCode;
  $meta.append($who);

  if (email) {
    const $email = createElement("a", null, email);
    $email.href = `mailto:${email}`;
    $meta.append($email);
  }
  if (resultId) {
    const $result = createElement("a", null, "result →");
    $result.href = `./result.html#id=${encodeURIComponent(resultId)}`;
    $meta.append($result);
  }
  $body.append($meta);

  $card.append($body);
  return $card;
}

// ===== Loading =====

async function loadFeedback() {
  $feedbackList.textContent = "Loading...";
  try {
    const [feedbacks, publicIds] = await Promise.all([
      getAllFeedback(),
      getPublicFeedback()
        .then((reviews) => new Set(reviews.map((review) => review.id)))
        .catch(() => new Set()),
    ]);
    renderStats(feedbacks);

    if (!feedbacks.length) {
      $feedbackList.innerHTML = "<i>No feedback yet.</i>";
      return;
    }

    // names of players who sent a verdict (the contact form has its own name field)
    const userIds = new Set(
      feedbacks.filter((fb) => !fb.displayName && fb._userId).map((fb) => fb._userId),
    );
    const userNames = {};
    await Promise.all(
      [...userIds].map(async (userId) => {
        const userData = await getUserData(userId).catch(() => null);
        userNames[userId] = userData?.name || userData?.displayName || null;
      }),
    );

    $feedbackList.replaceChildren(
      ...feedbacks.map((fb) =>
        renderFeedbackItem(
          { ...fb, userName: userNames[fb._userId] },
          { isPublic: publicIds.has(fb.id) },
        ),
      ),
    );
  } catch (e) {
    const $error = createElement("span", null, `Failed to load feedback: ${e.message}`);
    $error.style.color = "red";
    $feedbackList.replaceChildren($error);
  }
}

initAdminBar(({ isAdmin }) => {
  if (isAdmin) {
    loadFeedback();
  } else {
    $feedbackStats.hidden = true;
    $feedbackList.innerHTML = "<i>Admins only: sign in below.</i>";
  }
});

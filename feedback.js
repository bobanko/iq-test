import { getAllFeedback } from "./endpoints/get-feedback.js";
import { getUserData } from "./endpoints/user-data.js";
import { deleteFeedback } from "./endpoints/delete-feedback.js";
import { initAdminBar } from "./helpers/admin-bar.js";

// Admin only: feedback has emails, firestore.rules let only admins read it.

const $feedbackList = document.getElementById("$feedbackList");

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderFeedbackItem({
  message,
  subject,
  email,
  displayName,
  reaction,
  createdAt,
  _userId,
  userName,
  id,
}) {
  const $item = document.createElement("div");
  $item.className = "feedback-item flex-col gap-1";

  if (subject) {
    const $subject = document.createElement("div");
    $subject.className = "feedback-subject";
    $subject.textContent = subject;
    $item.appendChild($subject);
  }

  const $message = document.createElement("div");
  $message.className = "feedback-message";
  $message.textContent = message || "";
  $item.appendChild($message);

  const $meta = document.createElement("div");
  $meta.className = "feedback-meta";

  const nameDisplay = displayName || userName || _userId || "anon";
  const dateStr = createdAt
    ? new Date(createdAt.seconds * 1000).toLocaleString()
    : "-";

  const parts = [nameDisplay];
  if (email) parts.push(email);
  if (reaction) parts.push(reaction);
  parts.push(dateStr);

  $meta.textContent = parts.join(" · ");

  $item.appendChild($meta);

  {
    const $btnDelete = document.createElement("button");
    $btnDelete.className = "delete-feedback-btn";
    $btnDelete.textContent = "🗑️";
    $btnDelete.addEventListener("click", async () => {
      if (!confirm("Delete this feedback?")) return;
      try {
        await deleteFeedback(id);
        $item.remove();
      } catch (err) {
        alert("Failed to delete: " + err.message);
      }
    });
    $meta.appendChild($btnDelete);
  }

  return $item;
}

async function loadFeedback() {
  $feedbackList.innerHTML = "Loading...";
  try {
    const feedbacks = await getAllFeedback();
    if (!feedbacks.length) {
      $feedbackList.innerHTML = "<i>No feedback yet.</i>";
      return;
    }
    // Fetch user names in parallel
    const userIdSet = new Set(
      feedbacks.map((fb) => fb._userId).filter(Boolean),
    );
    const userIdToName = {};
    await Promise.all(
      Array.from(userIdSet).map(async (userId) => {
        const userData = await getUserData(userId);
        userIdToName[userId] = userData?.name || userData?.displayName || null;
      }),
    );
    $feedbackList.innerHTML = "";
    feedbacks.forEach((fb) => {
      $feedbackList.appendChild(
        renderFeedbackItem({ ...fb, userName: userIdToName[fb._userId] }),
      );
    });
  } catch (e) {
    const $error = document.createElement("span");
    $error.style.color = "red";
    $error.textContent = `Failed to load feedback: ${e.message}`;
    $feedbackList.replaceChildren($error);
  }
}

initAdminBar(({ isAdmin }) => {
  if (isAdmin) {
    loadFeedback();
  } else {
    $feedbackList.innerHTML = "<i>Admins only: sign in below.</i>";
  }
});

import { getClientIpInfo, getIpCountryCode } from "../endpoints/ip-info.js";
import { saveFeedback } from "../endpoints/save-feedback.endpoint.js";
import { publishFeedback } from "../endpoints/public-feedback.js";

// Feedback forms (landing contact form, results verdict) share sending and the popup after it.

// publish: also show it in the public reviews (landing, reviews.html), without email and ip info
export async function sendFeedback(data, { publish = false } = {}) {
  const ipInfo = await getClientIpInfo();
  const countryCode = getIpCountryCode(ipInfo);

  const feedbackId = await saveFeedback({ ...data, countryCode, ipInfo });

  if (publish) {
    // the private copy is saved: a failed public one is not worth an error popup
    await publishFeedback(feedbackId, { ...data, countryCode }).catch((error) =>
      console.warn("feedback not published", error),
    );
  }

  return feedbackId;
}

// state: "sent" | "failed" - shows the matching [data-state] block of <dialog id="$dialogFeedback">
export function showFeedbackPopup(state) {
  const $dialog = document.getElementById("$dialogFeedback");

  $dialog.querySelectorAll("[data-state]").forEach(($block) => {
    $block.hidden = $block.dataset.state !== state;
  });

  $dialog.showModal();
}

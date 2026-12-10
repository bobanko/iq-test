import { getClientIpInfo, getIpCountryCode } from "../endpoints/ip-info.js";
import { saveFeedback } from "../endpoints/save-feedback.endpoint.js";

// Feedback forms (landing contact form, results verdict) share sending and the popup after it.

export async function sendFeedback(data) {
  const ipInfo = await getClientIpInfo();

  return saveFeedback({
    ...data,
    countryCode: getIpCountryCode(ipInfo),
    ipInfo,
  });
}

// state: "sent" | "failed" - shows the matching [data-state] block of <dialog id="$dialogFeedback">
export function showFeedbackPopup(state) {
  const $dialog = document.getElementById("$dialogFeedback");

  $dialog.querySelectorAll("[data-state]").forEach(($block) => {
    $block.hidden = $block.dataset.state !== state;
  });

  $dialog.showModal();
}

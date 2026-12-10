import { getCached } from "./local-cache.helper.js";
import { fetchClientIpInfo } from "../endpoints/ip-info.js";
import { saveFeedback } from "../endpoints/save-feedback.endpoint.js";

// Feedback forms (landing contact form, results verdict) share sending and the popup after it.

// ip info is only nice to have: an ad blocker or an ipregistry error must not lose the message
async function getIpInfo() {
  try {
    return await getCached({ fn: fetchClientIpInfo, cacheKey: "client-ip-info" });
  } catch (error) {
    console.warn("feedback: no ip info", error);
    return null;
  }
}

export async function sendFeedback(data) {
  const ipInfo = await getIpInfo();

  return saveFeedback({
    ...data,
    countryCode: ipInfo?.location?.country?.code ?? null,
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

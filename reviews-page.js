import { getPublicFeedback } from "./endpoints/public-feedback.js";
import { renderReviewCard } from "./helpers/reviews.js";
import { initAdminLinks } from "./helpers/admin-bar.js";

// page view + data-ga / data-fbq clicks, like the other public pages
import "./meta-data-fbq.js";
import "./meta-pixel-code.js";
import "./data-ga.js";
import "./data-gtm.js";

// All public reviews, newest first (the landing shows the 10 newest).

initAdminLinks();

try {
  const reviews = await getPublicFeedback();

  if (reviews.length) {
    $reviewsList.replaceChildren(...reviews.map(renderReviewCard));
  } else {
    const $empty = document.createElement("p");
    $empty.className = "reviews-empty";
    $empty.textContent = "No reviews yet. Take the test and be the first!";
    $reviewsList.replaceChildren($empty);
  }
} catch (error) {
  console.error("reviews not loaded", error);
  $reviewsList.textContent = "Couldn't load the reviews, try again later.";
}

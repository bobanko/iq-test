import "./gtm-code.js";

/**
 * how to use:
 *
  <button
    data-gtm="start_quiz"
    data-gtm-params='{"source": "landing_header"}'>
    start test
  </button>

  OR

  <a
    href="./quiz.html"
    data-gtm="open_discord"
    data-gtm-params='{"source": "footer"}'>
    discord
  </a>

  pushes { event: "start_quiz", source: "landing_header" } to dataLayer,
  catch it in GTM with a "Custom Event" trigger

  # GTM dataLayer reference
  https://developers.google.com/tag-platform/tag-manager/datalayer

 */
document.addEventListener("click", function (event) {
  const $gtmEl = event.target.closest("[data-gtm]");
  if (!$gtmEl) return;

  const eventName = $gtmEl.dataset.gtm;
  if (!eventName) return;

  let params = {};
  if ($gtmEl.dataset.gtmParams) {
    try {
      params = JSON.parse($gtmEl.dataset.gtmParams);
    } catch (err) {
      console.error("Invalid JSON in data-gtm-params", $gtmEl);
    }
  }
  console.log(`🏷️ gtm`, { event: eventName }, params);

  window.dataLayer.push({ event: eventName, ...params });
});

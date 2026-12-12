import { getHash, setHash } from "./helpers/hash-param.js";
import { getSafeIndex } from "./helpers/safe-index.js";
import { Timer } from "./helpers/timer.js";
import {
  applyTranslations,
  translationLangKeys,
} from "./helpers/translation.helper.js";

import { showResults } from "./stats-results.js";
import { countries, emojiFlags } from "./countries.mapping.js";

import {
  getResultsLast10,
  getResultsLast24hCount,
  getResultsTotalCount,
  getStatsByCountry,
  getTop10AllTime,
} from "./endpoints/get-stats.js";
import { getCurrentUser, signAnonUser } from "./endpoints/auth.js";
import { getUserData } from "./endpoints/user-data.js";
import { sendFeedback, showFeedbackPopup } from "./helpers/feedback.helper.js";
import { calcStaticIqByStats } from "./calc-iq.js";
import { getDisplayName } from "./helpers/common.js";
import { initAdminLinks } from "./helpers/admin-bar.js";
import { getPublicFeedback } from "./endpoints/public-feedback.js";
import { renderReviewCard } from "./helpers/reviews.js";

import "./landing.fbq.js";
import "./landing.ga.js";
import "./landing.gtm.js";

let currentLang = null; // set by switchLang, null: the page's own English

// handle menu item highlights
const menuItems = $navMenu.querySelectorAll("a");
function onHashChanged() {
  const pageHash = getHash();

  if (pageHash === "") {
    //select first?
    // const miHash = menuItems[0].getAttribute("href").substring(1);
    // setHash(miHash);
    return;
  }

  menuItems.forEach((mi) => {
    const miHash = mi.getAttribute("href").substring(1);

    mi.classList.toggle("selected", pageHash === miHash);
  });
}

{
  window.addEventListener("hashchange", onHashChanged);
  // window.onload
  onHashChanged();
}

function initSlider() {
  const slides = Array.from({ length: 9 }, (_, index) => {
    const $imgSlide = document.createElement("img");

    const imgName = index.toString().padStart(2, 0);

    $imgSlide.src = `./images/app-preview/${imgName}.png`;

    return $imgSlide;
  });

  slides.forEach(($imgSlide) => $appPreviewSlider.appendChild($imgSlide));

  const timer = new Timer({ intervalMs: 5000 });

  const slideCount = slides.length;
  let currentSlideIndex = 0;

  timer.onUpdate((diff) => {
    currentSlideIndex = getSafeIndex({
      length: slideCount,
      index: currentSlideIndex + 1,
    });

    slides.forEach(($imgSlide) => $imgSlide.classList.remove("active"));
    slides[currentSlideIndex].classList.add("active");

    const currentDate = new Date();
    $phoneClock.textContent = currentDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  });

  timer.start();
}

initSlider();
initAdminLinks();
loadReviews();

// the 10 newest public reviews, the rest on reviews.html
async function loadReviews() {
  try {
    const reviews = await getPublicFeedback({ max: 10 });

    if (!reviews.length) {
      const $empty = document.createElement("p");
      $empty.className = "reviews-empty";
      $empty.dataset.translation = "reviews-empty";
      $empty.textContent = "No reviews yet. Take the test and be the first!";
      $reviewsList.replaceWith($empty);
    } else {
      $reviewsList.replaceChildren(...reviews.map(renderReviewCard));
    }

    if (currentLang) applyTranslations(currentLang); // the new cards
  } catch (error) {
    console.warn("reviews not loaded", error);
    $reviewsList.closest("section").hidden = true;
  }
}

// -----

async function loadStatsFb() {
  const { locale: defaultLocale } = Intl.DateTimeFormat().resolvedOptions();

  //real stats

  getResultsTotalCount().then((data) => {
    $statsTotal.textContent = data;
  });

  getResultsLast24hCount().then((data) => {
    $statsLast24h.textContent = data;
  });

  const data_results_recent_stub = Array(10).fill({
    countryCode: "__",
    displayName: "...",
    value: "...",
    date: new Date(),
  });

  $results_recent.classList.add("is-loading");
  showResults({
    $container: $results_recent,
    data: data_results_recent_stub,
    locale: defaultLocale,
  });

  getResultsLast10().then((data) => {
    const last10results = data;
    console.log({ last10results });

    const data_results_recent = last10results.map((data) => ({
      displayName: getDisplayName(data.user),
      countryCode: data.user?.countryCode ?? "__",
      value: calcStaticIqByStats(data.stats),
      date: data.datePassed.toDate(),
      resultId: data.id,
    }));

    showResults({
      $container: $results_recent,
      data: data_results_recent,
      locale: defaultLocale,
    });
    $results_recent.classList.remove("is-loading");
  });

  //stubs
  const data_top10_stub = Array(10).fill({
    countryCode: "__",
    displayName: "...",
    value: "...",
  });

  $results_top10.classList.add("is-loading");
  showResults({
    $container: $results_top10,
    data: data_top10_stub,
    locale: defaultLocale,
  });

  getTop10AllTime().then((data) => {
    const data_top10 = data.map((data, index) => ({
      displayName: getDisplayName(data.user),
      countryCode: data.user?.countryCode ?? "__",
      value: calcStaticIqByStats(data.stats),
      date: data.datePassed.toDate(),
      resultId: data.id,
      rank: index + 1,
    }));

    showResults({
      $container: $results_top10,
      data: data_top10,
      locale: defaultLocale,
    });
    $results_top10.classList.remove("is-loading");
  });

  const data_perCountry_stub = Array(10).fill({
    countryCode: "__",
    displayName: "...",
    value: "...",
  });

  $results_perCountry.classList.add("is-loading");
  showResults({
    $container: $results_perCountry,
    data: data_perCountry_stub,
    locale: defaultLocale,
  });

  getStatsByCountry().then((data) => {
    const data_perCountry = data
      .slice(0, 10)
      .map(({ countryCode, count, avgIq }) => ({
        countryCode,
        displayName: countries[countryCode] ?? countryCode,
        value: avgIq,
        date: `${count} players`,
      }));

    showResults({
      $container: $results_perCountry,
      data: data_perCountry,
      locale: defaultLocale,
    });
    $results_perCountry.classList.remove("is-loading");
  });
}

loadStatsFb();

// page init
{
  // no await: the rest of the page must not wait for (or die with) ipregistry
  // getClientIpInfo().then((ipInfo) => switchLang(getIpCountryCode(ipInfo) ?? "US"));
}

// lang menu

function switchLang(countryCode) {
  currentLang = countryCode;
  $langFlag.textContent = emojiFlags[countryCode];
  $langCountryCode.textContent = countryCode;

  applyTranslations(countryCode);
}

function toggleLangMenu(open = $btnLangClose.hidden) {
  $navMenu.hidden = open;
  $btnBurgerMenu.hidden = open;

  $btnLangClose.hidden = !open;
  $popupMenu.hidden = !open;
  $mobileMenuOverlay.hidden = !open;
}

$btnLangMenu.addEventListener("click", () => toggleLangMenu(true));
$btnBurgerMenu.addEventListener("click", () => toggleLangMenu(true));

$btnLangClose.addEventListener("click", () => toggleLangMenu(false));
$mobileMenuOverlay.addEventListener("click", () => toggleLangMenu(false));

$mobileNavPopupMenuList.addEventListener("click", () => toggleLangMenu(false));

function createBtnLang({ countryCode }) {
  const $resultItem = $tmplBtnLang.content.firstElementChild.cloneNode(true);

  const $itemCountry = $resultItem.querySelector(".icon-emoji");
  $itemCountry.textContent = emojiFlags[countryCode];

  const $itemName = $resultItem.querySelector(".button-text");
  $itemName.textContent = countryCode;

  return $resultItem;
}

function loadLanguages({ $container, data, callbackFn }) {
  data.forEach((itemData) => {
    const $resultItem = createBtnLang(itemData);

    $resultItem.addEventListener("click", () => callbackFn(itemData));

    $container.appendChild($resultItem);
  });
}

const langsCountryCodes = translationLangKeys.map((key) => ({
  countryCode: key,
}));

{
  // on page load
  loadLanguages({
    $container: $navLangItemList,
    data: langsCountryCodes,
    callbackFn: ({ countryCode }) => {
      switchLang(countryCode);
      toggleLangMenu(false);
    },
  });
}

{
  const $fieldset = $formContact.querySelector("fieldset");

  // the fieldset is disabled in html: a submit before the handler below exists
  // would reload the page with the name, email and message in the url
  try {
    await signAnonUser();

    // try to pre-fill form
    const user = await getCurrentUser();
    const userData = (await getUserData(user.uid)) ?? {};
    const { displayName = "", email = "" } = userData;
    const formData = { displayName, email };

    for (let [key, value] of Object.entries(formData)) {
      const input = $formContact.elements[key];

      input.value = value ?? "";
    }
  } catch (error) {
    console.warn("contact form: no prefill", error);
  }

  $fieldset.disabled = false;
  // ---

  $formContact.addEventListener("submit", async (e) => {
    e.preventDefault();

    const formData = new FormData($formContact);
    //disabling fieldset disables formdata fields from reading
    $fieldset.disabled = true;

    const email = formData.get("email");
    const displayName = formData.get("displayName");
    const subject = formData.get("subject");
    const message = formData.get("message");

    try {
      await sendFeedback({ email, displayName, subject, message });

      // clear form
      $formContact.subject.value = "";
      $formContact.message.value = "";
      showFeedbackPopup("sent");
    } catch (error) {
      console.error("feedback not sent", error);
      showFeedbackPopup("failed");
    } finally {
      $fieldset.disabled = false;
    }
  });
}

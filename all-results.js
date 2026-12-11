import {
  collection,
  getDocs,
  query,
  orderBy,
} from "./endpoints/firebase.js";
import { db } from "./endpoints/firebase.init.js";
import { deleteResult } from "./endpoints/delete-result.js";
import { getPublicProfiles } from "./endpoints/public-profile.js";
import { calcStaticIqByStats } from "./calc-iq.js";
import { emojiFlags, countries } from "./countries.mapping.js";
import { formatTimeSpan, getDisplayName } from "./helpers/common.js";
import { initAdminBar } from "./helpers/admin-bar.js";

// ===== Junk runs =====

// clicked through too fast or barely answered: such a result says nothing about the player.
// Marked in the table, the broken criterion in red.
const MIN_TIME_MS = 10_000;
const MIN_ANSWERED = 5;

function getJunkReasons({ timeSpent, isAnswered }) {
  return {
    tooFast: timeSpent < MIN_TIME_MS,
    fewAnswers: isAnswered < MIN_ANSWERED,
  };
}

function isJunk(result) {
  const { tooFast, fewAnswers } = getJunkReasons(result);
  return tooFast || fewAnswers;
}

// ===== Repeats =====

// Runs of one player (same _userId) at most this far apart make one group.
// On the live data, retakes come within minutes, at most ~3 h; the next gaps are days.
const REPEAT_GAP_MS = 3 * 60 * 60 * 1000;

// -> [{ main, others }]: main is the best run (highest IQ, then the latest), others newest first
function groupRepeats(results) {
  const byUser = new Map();
  const groups = [];

  for (const result of results) {
    if (!result.userId || !result.datePassed) {
      groups.push([result]);
      continue;
    }
    if (!byUser.has(result.userId)) byUser.set(result.userId, []);
    byUser.get(result.userId).push(result);
  }

  for (const runs of byUser.values()) {
    runs.sort((a, b) => a.datePassed - b.datePassed);

    let group = [runs[0]];
    for (const run of runs.slice(1)) {
      if (run.datePassed - group.at(-1).datePassed > REPEAT_GAP_MS) {
        groups.push(group);
        group = [];
      }
      group.push(run);
    }
    groups.push(group);
  }

  return groups.map((runs) => {
    const byDateDesc = [...runs].sort(
      (a, b) => (b.datePassed || 0) - (a.datePassed || 0),
    );
    const main = byDateDesc.reduce((best, run) => (run.iq > best.iq ? run : best));
    return { main, others: byDateDesc.filter((run) => run !== main) };
  });
}

// ===== State =====

let isAdmin = false;
let allResults = [];
let sortColumn = "date";
let sortDirection = "desc";
const expandedGroups = new Set(); // ids of the main runs whose repeats are shown

// ===== Data Loading =====

async function loadAllResults() {
  const quizResultsCol = collection(db, "quiz-results");
  const resultsSnapshot = await getDocs(
    query(quizResultsCol, orderBy("datePassed", "desc")),
  );

  const results = resultsSnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  const users = await getPublicProfiles(results.map((r) => r._userId));

  return results.map((result) => {
    const user = users[result._userId] || {};
    const iq = calcStaticIqByStats(result.stats || { isCorrect: 0, total: 1 });
    const datePassed = result.datePassed?.toDate?.() || null;

    return {
      id: result.id,
      userId: result._userId || null,
      iq,
      countryCode: user.countryCode || "__",
      displayName: getDisplayName(user),
      datePassed,
      timeSpent: result.stats?.timeSpent || 0,
      isAnswered: result.stats?.isAnswered ?? 0,
      isCorrect: result.stats?.isCorrect ?? 0,
      total: result.stats?.total ?? 0,
    };
  });
}

// ===== Sorting =====

function compareResults(a, b, column) {
  switch (column) {
    case "iq":
      return a.iq - b.iq;
    case "country":
      return (a.countryCode || "").localeCompare(b.countryCode || "");
    case "name":
      return (a.displayName || "").localeCompare(b.displayName || "");
    case "date":
      return (a.datePassed?.getTime() || 0) - (b.datePassed?.getTime() || 0);
    case "time":
      return a.timeSpent - b.timeSpent;
    case "answered":
      return a.isAnswered - b.isAnswered;
    case "correct":
      return a.isCorrect / a.total - b.isCorrect / b.total;
    default:
      return 0;
  }
}

function handleSort(column) {
  if (sortColumn === column) {
    sortDirection = sortDirection === "asc" ? "desc" : "asc";
  } else {
    sortColumn = column;
    sortDirection = "desc";
  }
  renderResults();
}

// ===== Rendering =====

const COLUMNS = [
  "#",
  "iq",
  "country",
  "name",
  "date",
  "time",
  "answered",
  "correct",
  "actions",
];

function renderResults() {
  const groups = $groupRepeats.checked
    ? groupRepeats(allResults)
    : allResults.map((main) => ({ main, others: [] }));

  const dir = sortDirection === "asc" ? 1 : -1;
  groups.sort((a, b) => compareResults(a.main, b.main, sortColumn) * dir);

  // update sort indicators
  const $$headers = $resultsTable.querySelectorAll("thead th");
  $$headers.forEach(($th) => {
    $th.classList.remove("sort-asc", "sort-desc");
  });
  $$headers[COLUMNS.indexOf(sortColumn)]?.classList.add(
    sortDirection === "asc" ? "sort-asc" : "sort-desc",
  );

  $resultsBody.replaceChildren();

  groups.forEach(({ main, others }, index) => {
    const isExpanded = expandedGroups.has(main.id);
    $resultsBody.appendChild(renderRow(main, { number: index + 1, others, isExpanded }));

    if (isExpanded) {
      others.forEach((run) => $resultsBody.appendChild(renderRow(run, { isRepeat: true })));
    }
  });

  const players = new Set(allResults.map((r) => r.userId || r.id)).size;
  const junkCount = allResults.filter(isJunk).length;
  $resultsCount.textContent =
    `Total: ${allResults.length} results from ${players} players, ` +
    `⚠️ ${junkCount} junk (under ${MIN_TIME_MS / 1000}s or fewer than ${MIN_ANSWERED} answers)`;
}

// number: shown for a group's main row; others: its repeats (a toggle shows them under it)
function renderRow(result, { number, others = [], isExpanded = false, isRepeat = false }) {
  const $tr = document.createElement("tr");
  const junk = getJunkReasons(result);
  $tr.classList.toggle("is-junk", junk.tooFast || junk.fewAnswers);
  $tr.classList.toggle("is-repeat", isRepeat);

  // # (row number), junk mark, repeats toggle
  const $tdIndex = document.createElement("td");
  $tdIndex.className = "col-index";
  $tdIndex.textContent = isRepeat ? "↳" : number;
  if (junk.tooFast || junk.fewAnswers) {
    const $mark = document.createElement("span");
    $mark.className = "junk-mark";
    $mark.textContent = "⚠️";
    $mark.title = [
      junk.tooFast && `faster than ${MIN_TIME_MS / 1000}s`,
      junk.fewAnswers && `fewer than ${MIN_ANSWERED} answers`,
    ]
      .filter(Boolean)
      .join(", ");
    $tdIndex.append(" ", $mark);
  }
  if (others.length) {
    const $toggle = document.createElement("button");
    $toggle.className = "repeats-toggle";
    $toggle.textContent = `${isExpanded ? "▾" : "▸"} ×${others.length + 1}`;
    $toggle.title = `${others.length + 1} runs in a row by this player, the best one shown`;
    $toggle.setAttribute("aria-expanded", isExpanded);
    $toggle.addEventListener("click", () => {
      if (isExpanded) expandedGroups.delete(result.id);
      else expandedGroups.add(result.id);
      renderResults();
    });
    $tdIndex.append(" ", $toggle);
  }
  $tr.appendChild($tdIndex);

  // IQ
  const $tdIq = document.createElement("td");
  $tdIq.className = "col-iq";
  const $iqLink = document.createElement("a");
  $iqLink.className = "result-link";
  $iqLink.href = `./result.html#id=${result.id}`;
  $iqLink.textContent = result.iq;
  $tdIq.appendChild($iqLink);
  $tr.appendChild($tdIq);

  // Country
  const $tdCountry = document.createElement("td");
  $tdCountry.className = "col-country";
  const flag = emojiFlags[result.countryCode];
  $tdCountry.textContent = flag || result.countryCode;
  $tdCountry.title = countries[result.countryCode] || result.countryCode;
  $tr.appendChild($tdCountry);

  // Name
  const $tdName = document.createElement("td");
  $tdName.className = "col-name";
  $tdName.textContent = result.displayName;
  $tdName.title = result.displayName;
  $tr.appendChild($tdName);

  // Date
  const $tdDate = document.createElement("td");
  $tdDate.textContent = result.datePassed
    ? result.datePassed.toLocaleString()
    : "—";
  $tr.appendChild($tdDate);

  // Time spent
  const $tdTime = document.createElement("td");
  $tdTime.textContent = formatTimeSpan(result.timeSpent);
  if (junk.tooFast) {
    $tdTime.classList.add("cell-junk");
    $tdTime.title = `faster than ${MIN_TIME_MS / 1000}s`;
  }
  $tr.appendChild($tdTime);

  // Answered / Total
  const $tdAnswered = document.createElement("td");
  $tdAnswered.className = "col-correct";
  $tdAnswered.textContent = `${result.isAnswered}/${result.total}`;
  if (junk.fewAnswers) {
    $tdAnswered.classList.add("cell-junk");
    $tdAnswered.title = `fewer than ${MIN_ANSWERED} answers`;
  }
  $tr.appendChild($tdAnswered);

  // Correct / Total
  const $tdCorrect = document.createElement("td");
  $tdCorrect.className = "col-correct";
  $tdCorrect.textContent = `${result.isCorrect}/${result.total}`;
  $tr.appendChild($tdCorrect);

  // Actions (admin only)
  if (isAdmin) {
    const $tdActions = document.createElement("td");
    $tdActions.className = "col-actions";
    const $btnDelete = document.createElement("button");
    $btnDelete.className = "btn-delete-result";
    $btnDelete.textContent = "🗑️";
    $btnDelete.title = "Delete result";
    $btnDelete.addEventListener("click", async () => {
      const when = result.datePassed?.toLocaleString() ?? "no date";
      if (!confirm(`Delete result IQ ${result.iq}, ${result.displayName}, ${when}?`))
        return;
      try {
        await deleteResult(result.id);
        allResults = allResults.filter((r) => r.id !== result.id);
        renderResults();
        console.log("🔥 Result deleted:", result.id);
      } catch (err) {
        alert("Failed to delete: " + err.message);
      }
    });
    $tdActions.appendChild($btnDelete);
    $tr.appendChild($tdActions);
  }

  return $tr;
}

// ===== Init =====

function init() {
  // setup sort handlers
  const $$headers = $resultsTable.querySelectorAll("thead th");
  $$headers.forEach(($th, i) => {
    const column = COLUMNS[i];
    if (column !== "#" && column !== "actions") {
      $th.addEventListener("click", () => handleSort(column));
    }
  });

  $groupRepeats.addEventListener("change", renderResults);

  // the whole page is for admins (Google sign in + admins/{uid});
  // delete is also checked by firestore.rules
  initAdminBar((state) => {
    isAdmin = state.isAdmin;
    $colActions.hidden = !isAdmin;
    $resultsTableWrap.hidden = !isAdmin;
    $resultsToolbar.hidden = !isAdmin;
    $loadingIndicator.style.color = "";

    if (!isAdmin) {
      allResults = [];
      $resultsBody.innerHTML = "";
      $resultsCount.textContent = "";
      $loadingIndicator.hidden = false;
      $loadingIndicator.innerHTML = "<i>Admins only: sign in below.</i>";
      return;
    }

    loadAndRender();
  });
}

async function loadAndRender() {
  $loadingIndicator.hidden = false;
  $loadingIndicator.textContent = "Loading...";
  try {
    allResults = await loadAllResults();
    $loadingIndicator.hidden = true;
    renderResults();
  } catch (e) {
    $loadingIndicator.textContent = `Failed to load results: ${e.message}`;
    $loadingIndicator.style.color = "red";
    console.error("🔥 Failed to load results:", e);
  }
}

init();

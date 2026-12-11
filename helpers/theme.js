// Light / dark theme for the landing, result, 404 and admin pages (the quiz has no dark styles yet).
// A plain script in <head>: it sets <html data-theme> before the first paint, so a dark page doesn't flash white.
// With no saved choice the system setting wins, live. Colors are in styles/theme.css.
// A toggle is any button with data-theme-toggle.

(() => {
  const KEY = "theme";
  const systemDark = matchMedia("(prefers-color-scheme: dark)");

  function getSaved() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null; // storage blocked
    }
  }

  function save(theme) {
    try {
      // a choice equal to the system one is dropped: the page follows the system again
      if ((theme === "dark") === systemDark.matches) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, theme);
    } catch {}
  }

  function apply() {
    const saved = getSaved();
    const theme =
      saved === "dark" || saved === "light"
        ? saved
        : systemDark.matches
          ? "dark"
          : "light";

    document.documentElement.dataset.theme = theme;

    const next = theme === "dark" ? "light" : "dark";
    document.querySelectorAll("[data-theme-toggle]").forEach(($button) => {
      $button.textContent = theme === "dark" ? "☀️" : "🌙";
      $button.title = `${next} theme`;
      $button.setAttribute("aria-label", `switch to ${next} theme`);
    });

    return theme;
  }

  apply();
  systemDark.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", apply); // labels the toggles

  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-theme-toggle]")) return;

    const current = document.documentElement.dataset.theme;
    save(current === "dark" ? "light" : "dark");
    apply();
  });
})();

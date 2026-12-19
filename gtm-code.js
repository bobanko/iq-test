const GTM_ID = "GTM-WR3CSM99";

(function (w, d, s, l, i) {
  // own flag: Firebase Analytics (getAnalytics) also defines window.gtag,
  // so checking w.gtag here would skip GTM entirely
  if (w.__gtmLoaded) return;
  w.__gtmLoaded = true;
  w[l] = w[l] || [];
  w.gtag =
    w.gtag ||
    function () {
      w[l].push(arguments);
    };
  w[l].push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
  const $script = d.createElement(s);
  $script.async = true;
  $script.src = `https://www.googletagmanager.com/gtm.js?id=${i}`;
  const $firstScript = d.getElementsByTagName(s)[0];
  $firstScript.parentNode.insertBefore($script, $firstScript);
})(window, document, "script", "dataLayer", GTM_ID);

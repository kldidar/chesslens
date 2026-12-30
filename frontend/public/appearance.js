// Sets <html data-theme> before the first paint, so a Paper reader never sees a Graphite flash (ADR-0016).
// It is a classic script because the Content-Security-Policy allows no inline script. The key, the values
// and the share-page default are mirrored in src/lib/appearance.ts; appearance.test.ts keeps them in step.
(function () {
  var theme = location.pathname.indexOf("/s/") === 0 ? "system" : "graphite";
  try {
    var stored = window.localStorage.getItem("chesslens.appearance");
    if (stored === "graphite" || stored === "paper" || stored === "system") theme = stored;
  } catch (error) {
    // Storage can be blocked (private modes, strict settings): keep the default.
  }
  document.documentElement.setAttribute("data-theme", theme);
})();

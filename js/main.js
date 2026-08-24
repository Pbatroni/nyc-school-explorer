(async function bootstrap() {
  const app = document.getElementById("app");
  const statusEl = document.getElementById("app-status");
  const statusTextEl = document.getElementById("app-status-text");
  const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

  function setStatus(text, isError) {
    statusTextEl.textContent = text;
    statusEl.classList.toggle("app-nav__status--error", Boolean(isError));
  }

  async function loadDirectory({ isRefresh } = {}) {
    setStatus(isRefresh ? "Refreshing…" : "Loading NYC school data…", false);
    try {
      const { directory, latestYear } = await SchoolAPI.fetchDirectoryAndLatestYear();
      AppState.setLatestYear(latestYear);
      AppState.setDirectory(directory);
      setStatus(`${directory.length} schools · school year ${latestYear} · updated ${new Date().toLocaleTimeString()}`, false);
      return true;
    } catch (err) {
      console.error("Directory load error:", err);
      setStatus("Couldn't reach NYC Open Data. Retrying automatically.", true);
      return false;
    }
  }

  app.innerHTML = "";
  app.appendChild(
    Dom.el("div", { class: "loading-row" }, [Dom.el("span", { class: "spinner", "aria-hidden": "true" }), "Loading NYC school data…"])
  );

  const ok = await loadDirectory();
  if (ok) {
    Router.start();
  } else {
    // Keep retrying at a short interval until the first load succeeds, then
    // fall back to the normal refresh cadence.
    const retry = setInterval(async () => {
      if (await loadDirectory({ isRefresh: true })) {
        clearInterval(retry);
        Router.start();
      }
    }, 15000);
  }

  setInterval(async () => {
    const wasOk = await loadDirectory({ isRefresh: true });
    // Only force a re-render on the directory itself — School Profile and
    // Compare have their own manual refresh buttons, and re-rendering them
    // here would blow away in-progress selections (e.g. the equity dropdown).
    const onDirectory = !location.hash || location.hash === "#" || location.hash === "#/";
    if (wasOk && onDirectory) Router.route();
  }, REFRESH_INTERVAL_MS);
})();

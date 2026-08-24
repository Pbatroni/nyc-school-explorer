const Router = (() => {
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    return raw
      .split("/")
      .filter(Boolean)
      .map(part => {
        try {
          return decodeURIComponent(part);
        } catch {
          // Malformed percent-encoding (e.g. a stray "%") — treat as a
          // literal segment rather than throwing and stranding the router.
          return part;
        }
      });
  }

  function route() {
    const app = document.getElementById("app");
    const parts = parseHash();

    if (parts[0] === "school" && parts[1]) {
      Profile.render(app, parts[1]);
    } else if (parts[0] === "compare") {
      const dbns = parts[1] ? parts[1].split(",").filter(Boolean) : [];
      Compare.render(app, dbns);
    } else {
      Directory.render(app);
    }
    CompareBar.render();
    window.scrollTo(0, 0);
    // Move focus to the new view's content on every route change — otherwise
    // it stays on whatever element the previous view had, or is dropped
    // entirely if that element was removed from the DOM. preventScroll stops
    // the browser's default scroll-into-view from fighting the scrollTo
    // above — without it, focusing #app re-scrolls past the header on every
    // navigation since #app is almost always taller than the viewport.
    // js-focus-silent (see styles.css) suppresses the visible ring for this
    // scripted focus, since this browser's :focus-visible still matches a
    // plain .focus() call. It's added once and left on — removing it after
    // a rAF (tried first) doesn't work: the class is gone again well before
    // anything observes the focused state, so the ring comes right back.
    app.classList.add("js-focus-silent");
    app.focus({ preventScroll: true });
  }

  function start() {
    window.addEventListener("hashchange", route);
    route();
  }

  return { start, route };
})();

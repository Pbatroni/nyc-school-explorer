// Persistent footer bar showing the current compare selection. Rendered
// fresh into a fixed slot on every route change and every toggle so it never
// gets out of sync with AppState.
const CompareBar = (() => {
  function render() {
    const slot = document.getElementById("compare-bar-slot");
    Dom.clear(slot);
    const dbns = AppState.getCompareSet();
    document.body.classList.toggle("has-compare-bar", dbns.length > 0);
    if (dbns.length === 0) return;

    const directory = AppState.getDirectory() || [];
    const byDbn = new Map(directory.map(s => [s.dbn, s]));

    const chips = dbns.map(dbn => {
      const school = byDbn.get(dbn);
      const chip = Dom.el("span", { class: "compare-chip" }, [
        school ? school.school_name : dbn,
        Dom.el("button", {
          type: "button",
          "aria-label": `Remove ${school ? school.school_name : dbn} from comparison`,
          onclick: () => {
            AppState.toggleCompare(dbn);
            render();
            if (location.hash.startsWith("#/compare")) window.dispatchEvent(new HashChangeEvent("hashchange"));
          },
        }, "×"),
      ]);
      return chip;
    });

    const bar = Dom.el("div", { class: "compare-bar" }, [
      Dom.el("div", { class: "compare-bar__inner" }, [
        ...chips,
        Dom.el(
          "a",
          { class: "btn btn-primary", href: `#/compare/${dbns.map(encodeURIComponent).join(",")}` },
          `Compare (${dbns.length})`
        ),
        Dom.el("button", {
          type: "button",
          class: "btn btn-ghost",
          onclick: () => {
            AppState.clearCompare();
            render();
            if (location.hash.startsWith("#/compare")) window.dispatchEvent(new HashChangeEvent("hashchange"));
          },
        }, "Clear"),
      ]),
    ]);
    slot.appendChild(bar);
  }

  return { render };
})();

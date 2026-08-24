const Directory = (() => {
  const RESULT_CAP = 200;
  let filterState = { search: "", borough: "", schoolType: "" };

  function boroughOf(dbn) {
    return SchoolAPI.parseDbn(dbn).borough;
  }

  function matches(school, filters) {
    if (filters.borough && boroughOf(school.dbn) !== filters.borough) return false;
    if (filters.schoolType && school.school_type !== filters.schoolType) return false;
    if (filters.search) {
      const needle = filters.search.toLowerCase();
      if (!school.school_name.toLowerCase().includes(needle) && !school.dbn.toLowerCase().includes(needle)) {
        return false;
      }
    }
    return true;
  }

  function render(container) {
    const directory = AppState.getDirectory() || [];
    Dom.clear(container);

    const boroughs = Array.from(new Set(directory.map(s => boroughOf(s.dbn)))).sort();
    const schoolTypes = Array.from(new Set(directory.map(s => s.school_type))).sort();

    const searchInput = Dom.el("input", {
      type: "search",
      placeholder: "Search by school name or DBN…",
      "aria-label": "Search schools",
      value: filterState.search,
    });
    const boroughSelect = Dom.el("select", { "aria-label": "Filter by borough" }, [
      Dom.el("option", { value: "" }, "All boroughs"),
      ...boroughs.map(b => Dom.el("option", { value: b, selected: filterState.borough === b ? "" : null }, b)),
    ]);
    boroughSelect.value = filterState.borough;
    const typeSelect = Dom.el("select", { "aria-label": "Filter by school type" }, [
      Dom.el("option", { value: "" }, "All school types"),
      ...schoolTypes.map(t => Dom.el("option", { value: t }, t)),
    ]);
    typeSelect.value = filterState.schoolType;

    const resultCount = Dom.el("p", { class: "result-count" });
    const grid = Dom.el("div", { class: "school-grid" });

    function renderResults() {
      const filtered = directory.filter(s => matches(s, filterState));
      const shown = filtered.slice(0, RESULT_CAP);
      resultCount.textContent =
        filtered.length > RESULT_CAP
          ? `Showing ${RESULT_CAP} of ${filtered.length} matching schools — narrow your search to see more.`
          : `${filtered.length} school${filtered.length === 1 ? "" : "s"}`;

      Dom.clear(grid);
      if (shown.length === 0) {
        grid.appendChild(Dom.el("p", { class: "empty-state" }, "No schools match those filters."));
        return;
      }

      shown.forEach(school => {
        const meta = SchoolAPI.parseDbn(school.dbn);
        const checked = AppState.isComparing(school.dbn);
        const checkbox = Dom.el("input", {
          type: "checkbox",
          class: "compare-check",
          "aria-label": `${checked ? "Remove" : "Add"} ${school.school_name} ${checked ? "from" : "to"} comparison`,
          onclick: e => {
            e.stopPropagation();
            const result = AppState.toggleCompare(school.dbn);
            if (result === "full") {
              e.target.checked = false;
              alert(`You can compare up to ${AppState.MAX_COMPARE} schools at a time. Remove one first.`);
              return;
            }
            e.target.setAttribute(
              "aria-label",
              `${result === "added" ? "Remove" : "Add"} ${school.school_name} ${result === "added" ? "from" : "to"} comparison`
            );
            CompareBar.render();
          },
        });
        checkbox.checked = checked;
        checkbox.addEventListener("pointerdown", e => e.stopPropagation());

        const link = Dom.el(
          "a",
          { class: "school-tile-link", href: `#/school/${encodeURIComponent(school.dbn)}` },
          [
            Dom.el("h3", {}, school.school_name),
            Dom.el("p", { class: "school-meta" }, [
              Dom.el("span", { class: "badge badge--district" }, `District ${meta.district}`),
              Dom.el("span", { class: "badge badge--borough" }, meta.borough),
              Dom.el("span", { class: "badge badge--type" }, school.school_type),
            ]),
          ]
        );

        // A checkbox can't legally nest inside <a> (both are interactive
        // content) — keep them as siblings in a wrapper instead.
        const tile = Dom.el("div", { class: "school-tile" }, [checkbox, link]);
        grid.appendChild(tile);
      });
    }

    searchInput.addEventListener(
      "input",
      Dom.debounce(e => {
        filterState.search = e.target.value;
        renderResults();
      }, 150)
    );
    boroughSelect.addEventListener("change", e => {
      filterState.borough = e.target.value;
      renderResults();
    });
    typeSelect.addEventListener("change", e => {
      filterState.schoolType = e.target.value;
      renderResults();
    });

    container.appendChild(
      Dom.el("div", { class: "filter-row" }, [searchInput, boroughSelect, typeSelect])
    );
    container.appendChild(resultCount);
    container.appendChild(grid);
    renderResults();
  }

  return { render };
})();

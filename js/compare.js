const Compare = (() => {
  async function render(container, dbns) {
    Dom.clear(container);

    if (dbns.length === 0) {
      container.appendChild(
        Dom.el("div", { class: "empty-state" }, [
          Dom.el("p", {}, "Select up to 3 schools from the directory to compare them side by side."),
          Dom.el("a", { class: "btn btn-primary", href: "#/" }, "Go to directory"),
        ])
      );
      return;
    }

    const directory = AppState.getDirectory() || [];
    const schools = dbns.map(dbn => directory.find(s => s.dbn === dbn)).filter(Boolean);
    if (schools.length === 0) {
      container.appendChild(Dom.el("div", { class: "empty-state" }, "None of the selected schools could be found."));
      return;
    }

    const reportType = schools[0].report_type;
    const mismatched = schools.filter(s => s.report_type !== reportType);
    const comparable = schools.filter(s => s.report_type === reportType);

    container.appendChild(Dom.el("h2", {}, "Compare schools"));

    if (mismatched.length > 0) {
      container.appendChild(
        Dom.el(
          "p",
          { class: "error-banner" },
          `${mismatched.map(s => s.school_name).join(", ")} ${mismatched.length === 1 ? "uses" : "use"} a different metric set (elementary/middle vs. high school) and can't be compared on the same chart. Showing only ${reportType === "HS" ? "high schools" : "elementary/middle schools"} below.`
        )
      );
    }

    const kpis = Metrics.kpisFor(reportType);
    const year = AppState.getLatestYear();
    const statusText = Dom.el("p", { class: "status-text" }, "Loading…");
    container.appendChild(statusText);

    const tableSlot = Dom.el("div");
    const chartsSlot = Dom.el("div");
    container.appendChild(tableSlot);
    container.appendChild(chartsSlot);

    try {
      const rows = await SchoolAPI.fetchCompare(
        comparable.map(s => s.dbn),
        kpis.map(k => k.key),
        year
      );
      const byDbnMetric = new Map();
      rows.forEach(r => {
        const key = `${r.dbn}::${r.metric_variable_name}`;
        byDbnMetric.set(key, r);
      });

      // Table
      const table = Dom.el("table", { class: "compare-table" });
      const headRow = Dom.el("tr", {}, [Dom.el("th", {}, "Metric"), ...comparable.map(s => Dom.el("th", {}, s.school_name))]);
      table.appendChild(Dom.el("thead", {}, headRow));
      const tbody = Dom.el("tbody");
      kpis.forEach(kpi => {
        const tr = Dom.el("tr", {}, [Dom.el("td", {}, kpi.label)]);
        comparable.forEach(s => {
          const row = byDbnMetric.get(`${s.dbn}::${kpi.key}`);
          const value = row && row.metric_value !== undefined && row.metric_value !== null ? Number(row.metric_value) : null;
          tr.appendChild(Dom.el("td", {}, value === null ? "N/A" : Metrics.formatValue(value, kpi.format)));
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableSlot.appendChild(table);

      // Charts
      kpis.forEach(kpi => {
        const card = Dom.el("div", { class: "chart-card" }, [Dom.el("h3", {}, kpi.label)]);
        const chartContainer = Dom.el("div", { class: "chart-container" });
        card.appendChild(chartContainer);
        chartsSlot.appendChild(card);

        const schoolValues = comparable.map(s => {
          const row = byDbnMetric.get(`${s.dbn}::${kpi.key}`);
          const raw = row && row.metric_value !== undefined && row.metric_value !== null ? Number(row.metric_value) : null;
          return { name: s.school_name, value: raw === null ? null : Metrics.toComparableNumber(raw, kpi.format) };
        });

        Charts.compareBarChart(chartContainer, {
          metricLabel: kpi.label,
          schools: schoolValues,
          format: v => Metrics.formatValue(kpi.format === "ratio" ? v / 100 : v, kpi.format),
        });
      });

      statusText.textContent = `Data current through school year ${year}`;
    } catch (err) {
      console.error("Compare load error:", err);
      statusText.textContent = "";
      tableSlot.appendChild(Dom.el("p", { class: "error-banner" }, "Couldn't load comparison data. Try again."));
    }
  }

  return { render };
})();

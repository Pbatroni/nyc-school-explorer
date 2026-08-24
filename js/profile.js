const Profile = (() => {
  async function render(container, dbn) {
    Dom.clear(container);
    const directory = AppState.getDirectory() || [];
    const school = directory.find(s => s.dbn === dbn);

    if (!school) {
      container.appendChild(
        Dom.el("div", { class: "empty-state" }, [
          Dom.el("p", {}, `No school found for DBN "${dbn}".`),
          Dom.el("a", { class: "btn btn-primary", href: "#/" }, "Back to directory"),
        ])
      );
      return;
    }

    const kpis = Metrics.kpisFor(school.report_type);
    const meta = SchoolAPI.parseDbn(dbn);
    const year = AppState.getLatestYear();

    const header = Dom.el("div", { class: "profile-header" }, [
      Dom.el("a", { href: "#/" }, "← Back to directory"),
      Dom.el("h2", {}, school.school_name),
      Dom.el("p", { class: "school-meta" }, [
        Dom.el("span", { class: "badge badge--district" }, `District ${meta.district}`),
        Dom.el("span", { class: "badge badge--borough" }, meta.borough),
        Dom.el("span", { class: "badge badge--type" }, school.school_type),
        ` · DBN ${dbn}`,
      ]),
    ]);
    container.appendChild(header);

    const compareBtn = Dom.el("button", { type: "button", class: "btn" });
    const refreshBtn = Dom.el("button", { type: "button", class: "btn btn-ghost" }, "↻ Refresh data");
    const statusText = Dom.el("span", { class: "status-text" });

    function syncCompareBtn() {
      const on = AppState.isComparing(dbn);
      compareBtn.textContent = on ? "Remove from comparison" : "+ Add to comparison";
      compareBtn.className = on ? "btn" : "btn btn-primary";
    }
    syncCompareBtn();
    compareBtn.addEventListener("click", () => {
      const result = AppState.toggleCompare(dbn);
      if (result === "full") {
        alert(`You can compare up to ${AppState.MAX_COMPARE} schools at a time. Remove one first.`);
        return;
      }
      syncCompareBtn();
      CompareBar.render();
    });

    container.appendChild(Dom.el("div", { class: "btn-row" }, [compareBtn, refreshBtn, statusText]));

    const kpiRow = Dom.el("div", { class: "kpi-row" });
    const errorSlot = Dom.el("div");
    const trendSection = Dom.el("div");
    const equitySection = Dom.el("div");
    container.appendChild(errorSlot);
    container.appendChild(kpiRow);
    container.appendChild(trendSection);
    container.appendChild(equitySection);

    let latestByKey = new Map();
    let loadController = null;

    async function loadAll() {
      // Cancel a still-in-flight load (e.g. a previous refresh click) so its
      // response can't land after this one and overwrite newer data.
      if (loadController) loadController.abort();
      const controller = new AbortController();
      loadController = controller;

      Dom.clear(errorSlot);
      statusText.textContent = "Loading…";
      refreshBtn.disabled = true;
      try {
        const [latestRows, trendRows] = await Promise.all([
          SchoolAPI.fetchLatestMetrics(dbn, kpis.map(k => k.key), year, { signal: controller.signal }),
          SchoolAPI.fetchTrend(dbn, kpis.map(k => k.key), { signal: controller.signal }),
        ]);

        latestByKey = new Map(latestRows.map(r => [r.metric_variable_name, r]));
        renderKpiRow(latestByKey);
        renderTrendCharts(trendRows);
        renderEquitySection(latestByKey);

        statusText.textContent = `Data current through school year ${year} · Last refreshed ${new Date().toLocaleTimeString()}`;
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("Profile load error:", err);
        errorSlot.appendChild(
          Dom.el("p", { class: "error-banner" }, "Couldn't load this school's data. Check your connection and try refreshing.")
        );
        statusText.textContent = "Load failed.";
      } finally {
        if (loadController === controller) refreshBtn.disabled = false;
      }
    }

    function renderKpiRow(byKey) {
      Dom.clear(kpiRow);
      kpis.forEach(kpi => {
        const row = byKey.get(kpi.key);
        const hasValue = row && row.metric_value !== null && row.metric_value !== undefined;
        const hasCityAvg = row && row.comparison_group_average !== null && row.comparison_group_average !== undefined;
        const value = hasValue ? Number(row.metric_value) : null;
        const cityAvg = hasCityAvg ? Number(row.comparison_group_average) : null;
        const valueDisplay = hasValue ? Metrics.formatValue(value, kpi.format) : "N/A";

        const tile = Dom.el("div", { class: "kpi-tile" }, [
          Dom.el("p", { class: "kpi-tile__label" }, kpi.label),
          Dom.el("p", { class: "kpi-tile__value" }, valueDisplay),
        ]);

        if (value !== null && cityAvg !== null && !Number.isNaN(value) && !Number.isNaN(cityAvg)) {
          const comparable = Metrics.toComparableNumber(value, kpi.format);
          const comparableAvg = Metrics.toComparableNumber(cityAvg, kpi.format);
          const diff = comparable - comparableAvg;
          const cls = Math.abs(diff) < 0.05 ? "flat" : diff > 0 ? "good" : "bad";
          const arrow = cls === "flat" ? "≈" : diff > 0 ? "▲" : "▼";
          const sign = diff > 0 ? "+" : "";
          const unit = kpi.format === "score" ? "" : " pts";
          tile.appendChild(
            Dom.el("p", { class: `kpi-tile__delta kpi-tile__delta--${cls}` }, [
              Dom.el("span", { "aria-hidden": "true" }, arrow),
              `${sign}${diff.toFixed(1)}${unit} vs. citywide avg`,
            ])
          );
        } else {
          tile.appendChild(Dom.el("p", { class: "kpi-tile__delta kpi-tile__delta--flat" }, "No comparison available"));
        }
        kpiRow.appendChild(tile);
      });
    }

    function renderTrendCharts(trendRows) {
      Dom.clear(trendSection);
      trendSection.appendChild(Dom.el("h3", { style: "margin: 24px 0 4px;" }, "Trends over time"));

      const byMetric = new Map();
      trendRows.forEach(row => {
        if (!byMetric.has(row.metric_variable_name)) byMetric.set(row.metric_variable_name, []);
        byMetric.get(row.metric_variable_name).push(row);
      });

      kpis.forEach(kpi => {
        const rows = (byMetric.get(kpi.key) || []).slice().sort((a, b) => Number(a.school_year) - Number(b.school_year));
        const card = Dom.el("div", { class: "chart-card" }, [
          Dom.el("h3", {}, kpi.label),
          Dom.el("p", { class: "chart-card__subtitle" }, "This school (solid) vs. citywide average for its peer group (dashed)"),
        ]);
        const chartContainer = Dom.el("div", { class: "chart-container" });
        card.appendChild(chartContainer);
        trendSection.appendChild(card);

        Charts.trendChart(chartContainer, {
          years: rows.map(r => r.school_year),
          schoolValues: rows.map(r => (r.metric_value === undefined || r.metric_value === null ? null : Number(r.metric_value))),
          cityValues: rows.map(r =>
            r.comparison_group_average === undefined || r.comparison_group_average === null ? null : Number(r.comparison_group_average)
          ),
          format: v => Metrics.formatValue(v, kpi.format),
          schoolLabel: school.school_name,
          cityLabel: "Citywide average",
        });
      });
    }

    function renderEquitySection(byKey) {
      Dom.clear(equitySection);
      const subgroupKpis = kpis.filter(k => k.hasSubgroups);
      if (subgroupKpis.length === 0) return;

      equitySection.appendChild(Dom.el("h3", { style: "margin: 24px 0 4px;" }, "Equity breakdown"));
      equitySection.appendChild(
        Dom.el("p", { class: "chart-card__subtitle" }, "How this metric varies across student groups, latest year. Dashed line is the schoolwide citywide comparison.")
      );

      const select = Dom.el(
        "select",
        { class: "subgroup-select", "aria-label": "Choose a metric for the equity breakdown" },
        subgroupKpis.map(k => Dom.el("option", { value: k.key }, k.label))
      );
      const chartCard = Dom.el("div", { class: "chart-card" });
      const chartContainer = Dom.el("div", { class: "chart-container" });
      chartCard.appendChild(chartContainer);
      equitySection.appendChild(select);
      equitySection.appendChild(chartCard);

      let subgroupController = null;
      async function loadSubgroups(kpi) {
        if (subgroupController) subgroupController.abort();
        const controller = new AbortController();
        subgroupController = controller;

        Dom.clear(chartContainer);
        chartContainer.appendChild(Dom.el("p", { class: "chart-empty" }, "Loading…"));
        const subgroupKeys = Metrics.SUBGROUPS.map(s => Metrics.subgroupKey(kpi.key, s.code));
        try {
          const rows = await SchoolAPI.fetchLatestMetrics(dbn, subgroupKeys, year, { signal: controller.signal });
          const byMetric = new Map(rows.map(r => [r.metric_variable_name, r]));
          const items = Metrics.SUBGROUPS.map(s => {
            const row = byMetric.get(Metrics.subgroupKey(kpi.key, s.code));
            const raw = row && row.metric_value !== undefined && row.metric_value !== null ? Number(row.metric_value) : null;
            return { label: s.label, value: raw === null ? null : Metrics.toComparableNumber(raw, kpi.format) };
          });
          const overallRow = byKey.get(kpi.key);
          const cityAvg =
            overallRow && overallRow.comparison_group_average !== undefined && overallRow.comparison_group_average !== null
              ? Metrics.toComparableNumber(Number(overallRow.comparison_group_average), kpi.format)
              : null;

          Dom.clear(chartContainer);
          Charts.subgroupBarChart(chartContainer, {
            items,
            referenceValue: cityAvg,
            referenceLabel: "Citywide avg",
            format: v => Metrics.formatValue(kpi.format === "ratio" ? v / 100 : v, kpi.format),
          });
        } catch (err) {
          if (err.name === "AbortError") return;
          console.error("Equity breakdown load error:", err);
          Dom.clear(chartContainer);
          chartContainer.appendChild(Dom.el("p", { class: "error-banner" }, "Couldn't load the equity breakdown."));
        }
      }

      select.addEventListener("change", () => {
        const kpi = subgroupKpis.find(k => k.key === select.value);
        loadSubgroups(kpi);
      });
      loadSubgroups(subgroupKpis[0]);
    }

    refreshBtn.addEventListener("click", loadAll);
    await loadAll();
  }

  return { render };
})();

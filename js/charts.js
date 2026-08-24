// Inline-SVG charts. No external chart library — see dataviz skill guidance:
// forms picked by job (emphasis line for trend-vs-baseline, sequential bar
// for magnitude comparison, categorical bar for identity comparison), color
// last, hover layer shipped by default.
const Charts = (() => {
  const NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  // Finer step table than the classic [1,2,5,10]: a rawMax just above a
  // power of ten (e.g. 0.933, extremely common for percentage metrics near
  // 90-100%) used to jump the whole 1/2/5 ladder to the next order of
  // magnitude, doubling the axis. Headroom comes from picking the first
  // step *strictly greater* than the raw value, not from pre-padding it.
  const NICE_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  function niceMax(rawMax) {
    if (rawMax <= 0) return 1;
    const exponent = Math.floor(Math.log10(rawMax));
    const base = Math.pow(10, exponent);
    const fraction = rawMax / base;
    const step = NICE_STEPS.find(s => s > fraction * 1.001) ?? 10;
    return step * base;
  }

  function makeTooltip(container) {
    const tip = Dom.el("div", { class: "chart-tooltip", role: "status", "aria-live": "polite" });
    tip.style.display = "none";
    container.appendChild(tip);
    return tip;
  }

  function positionTooltip(tip, container, x, y) {
    const rect = container.getBoundingClientRect();
    const tipWidth = 180;
    let left = x + 12;
    if (left + tipWidth > rect.width) left = x - tipWidth - 12;
    tip.style.left = `${Math.max(4, left)}px`;
    tip.style.top = `${Math.max(4, y - 12)}px`;
  }

  // Emphasis line chart: one accent series (the school) plus a muted gray
  // context series (citywide average) — this is a "one series is the point,
  // rest is context" job, not a categorical multi-series job.
  function trendChart(container, { years, schoolValues, cityValues, format, schoolLabel, cityLabel }) {
    Dom.clear(container);
    const width = 640;
    const height = 260;
    const margin = { top: 16, right: 16, bottom: 28, left: 44 };
    const plotW = width - margin.left - margin.right;
    const plotH = height - margin.top - margin.bottom;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${width} ${height}`,
      class: "chart-svg",
      role: "img",
      "aria-label": `${schoolLabel} trend compared with ${cityLabel}`,
    });

    const allValues = schoolValues.concat(cityValues).filter(v => v !== null && v !== undefined);
    if (allValues.length === 0) {
      container.appendChild(Dom.el("p", { class: "chart-empty" }, "Not enough data to chart a trend."));
      return;
    }
    const dataMax = Math.max(...allValues);
    const dataMin = Math.min(0, Math.min(...allValues));
    const yMax = niceMax(dataMax);
    const yMin = dataMin < 0 ? -niceMax(-dataMin) : 0;

    const xStep = years.length > 1 ? plotW / (years.length - 1) : 0;
    const xAt = i => margin.left + i * xStep;
    const yAt = v => margin.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

    // Gridlines (y-axis ticks)
    const tickCount = 4;
    for (let t = 0; t <= tickCount; t++) {
      const value = yMin + ((yMax - yMin) * t) / tickCount;
      const y = yAt(value);
      svg.appendChild(svgEl("line", { x1: margin.left, x2: width - margin.right, y1: y, y2: y, class: "chart-gridline" }));
      const label = svgEl("text", { x: margin.left - 8, y: y + 4, class: "chart-axis-label", "text-anchor": "end" });
      label.textContent = format(value);
      svg.appendChild(label);
    }

    // X-axis year labels (thin out if crowded)
    const labelEvery = Math.ceil(years.length / 8);
    years.forEach((year, i) => {
      if (i % labelEvery !== 0 && i !== years.length - 1) return;
      const label = svgEl("text", { x: xAt(i), y: height - 6, class: "chart-axis-label", "text-anchor": "middle" });
      label.textContent = year;
      svg.appendChild(label);
    });

    function buildPath(values) {
      let d = "";
      values.forEach((v, i) => {
        if (v === null || v === undefined) return;
        const cmd = d === "" ? "M" : "L";
        d += `${cmd}${xAt(i)},${yAt(v)} `;
      });
      return d.trim();
    }

    // Context series (citywide average) drawn first, underneath.
    svg.appendChild(svgEl("path", { d: buildPath(cityValues), class: "chart-line chart-line--context" }));
    // Accent series (this school).
    svg.appendChild(svgEl("path", { d: buildPath(schoolValues), class: "chart-line chart-line--accent" }));

    const dotGroups = [];
    years.forEach((year, i) => {
      [
        { values: schoolValues, cls: "chart-dot--accent" },
        { values: cityValues, cls: "chart-dot--context" },
      ].forEach(({ values, cls }) => {
        const v = values[i];
        if (v === null || v === undefined) return;
        svg.appendChild(svgEl("circle", { cx: xAt(i), cy: yAt(v), r: 3.5, class: `chart-dot ${cls}` }));
      });
      const schoolText = schoolValues[i] === null || schoolValues[i] === undefined ? "N/A" : format(schoolValues[i]);
      const cityText = cityValues[i] === null || cityValues[i] === undefined ? "N/A" : format(cityValues[i]);
      const hit = svgEl("rect", {
        x: xAt(i) - xStep / 2,
        y: margin.top,
        width: Math.max(xStep, 8),
        height: plotH,
        class: "chart-hit",
        "data-index": i,
        tabindex: "0",
        role: "img",
        "aria-label": `${year}: ${schoolLabel} ${schoolText}, ${cityLabel} ${cityText}`,
      });
      dotGroups.push(hit);
      svg.appendChild(hit);
    });

    const crosshair = svgEl("line", { class: "chart-crosshair", y1: margin.top, y2: margin.top + plotH });
    crosshair.style.display = "none";
    svg.appendChild(crosshair);

    container.appendChild(svg);
    const tip = makeTooltip(container);

    function showIndex(i, clientX, clientY, containerRect) {
      const year = years[i];
      const schoolVal = schoolValues[i];
      const cityVal = cityValues[i];
      crosshair.setAttribute("x1", xAt(i));
      crosshair.setAttribute("x2", xAt(i));
      crosshair.style.display = "block";

      Dom.clear(tip);
      tip.appendChild(Dom.el("div", { class: "chart-tooltip-title" }, String(year)));
      tip.appendChild(
        Dom.el("div", { class: "chart-tooltip-row" }, [
          Dom.el("span", { class: "chart-tooltip-key chart-tooltip-key--accent" }, ""),
          Dom.el("span", {}, `${schoolLabel}: ${schoolVal === null || schoolVal === undefined ? "N/A" : format(schoolVal)}`),
        ])
      );
      tip.appendChild(
        Dom.el("div", { class: "chart-tooltip-row" }, [
          Dom.el("span", { class: "chart-tooltip-key chart-tooltip-key--context" }, ""),
          Dom.el("span", {}, `${cityLabel}: ${cityVal === null || cityVal === undefined ? "N/A" : format(cityVal)}`),
        ])
      );
      tip.style.display = "block";
      const x = (clientX ?? 0) - containerRect.left;
      const y = (clientY ?? 0) - containerRect.top;
      positionTooltip(tip, container, x, y);
    }

    function hide() {
      crosshair.style.display = "none";
      tip.style.display = "none";
    }

    dotGroups.forEach(hit => {
      const i = Number(hit.getAttribute("data-index"));
      hit.addEventListener("pointermove", e => showIndex(i, e.clientX, e.clientY, container.getBoundingClientRect()));
      hit.addEventListener("pointerenter", e => showIndex(i, e.clientX, e.clientY, container.getBoundingClientRect()));
      hit.addEventListener("focus", () => {
        const rect = hit.getBoundingClientRect();
        showIndex(i, rect.left, rect.top, container.getBoundingClientRect());
      });
    });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide, true);

    // Legend — two series on screen, so it's mandatory even though one is context.
    const legend = Dom.el("div", { class: "chart-legend" }, [
      Dom.el("span", { class: "chart-legend-item" }, [Dom.el("span", { class: "chart-legend-swatch chart-legend-swatch--accent" }), schoolLabel]),
      Dom.el("span", { class: "chart-legend-item" }, [Dom.el("span", { class: "chart-legend-swatch chart-legend-swatch--context" }), cityLabel]),
    ]);
    container.appendChild(legend);
  }

  // Sequential single-hue bar chart for magnitude comparison (subgroup
  // breakdown at one school), with a dashed reference line for context.
  function subgroupBarChart(container, { items, referenceValue, referenceLabel, format }) {
    Dom.clear(container);
    const filtered = items.filter(it => it.value !== null && it.value !== undefined);
    if (filtered.length === 0) {
      container.appendChild(Dom.el("p", { class: "chart-empty" }, "No subgroup data reported for this metric."));
      return;
    }
    filtered.sort((a, b) => b.value - a.value);

    const width = 640;
    const barHeight = 28;
    const gap = 14;
    const margin = { top: 8, right: 56, bottom: 8, left: 140 };
    const plotW = width - margin.left - margin.right;
    const height = margin.top + margin.bottom + filtered.length * (barHeight + gap);

    const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart-svg", role: "img", "aria-label": "Subgroup comparison" });

    const values = filtered.map(it => it.value).concat(referenceValue !== null && referenceValue !== undefined ? [referenceValue] : []);
    const max = niceMax(Math.max(...values));
    const xAt = v => margin.left + (v / max) * plotW;

    container.appendChild(svg);
    const tip = makeTooltip(container);
    tip.style.display = "none";

    filtered.forEach((item, i) => {
      const y = margin.top + i * (barHeight + gap);
      const barW = Math.max(0, xAt(item.value) - margin.left);

      const label = svgEl("text", { x: margin.left - 10, y: y + barHeight / 2 + 4, class: "chart-axis-label", "text-anchor": "end" });
      label.textContent = item.label;
      svg.appendChild(label);

      const bar = svgEl("rect", {
        x: margin.left,
        y,
        width: barW,
        height: barHeight,
        rx: 4,
        class: "chart-bar chart-bar--sequential",
      });
      svg.appendChild(bar);

      const valueLabel = svgEl("text", { x: margin.left + barW + 8, y: y + barHeight / 2 + 4, class: "chart-bar-value" });
      valueLabel.textContent = format(item.value);
      svg.appendChild(valueLabel);

      const hit = svgEl("rect", {
        x: 0,
        y,
        width,
        height: barHeight,
        class: "chart-hit",
        tabindex: "0",
        role: "img",
        "aria-label": `${item.label}: ${format(item.value)}`,
      });
      svg.appendChild(hit);

      function show(clientX, clientY) {
        Dom.clear(tip);
        tip.appendChild(Dom.el("div", { class: "chart-tooltip-title" }, item.label));
        tip.appendChild(Dom.el("div", { class: "chart-tooltip-row" }, `Value: ${format(item.value)}`));
        tip.style.display = "block";
        const rect = container.getBoundingClientRect();
        positionTooltip(tip, container, clientX - rect.left, clientY - rect.top);
      }
      hit.addEventListener("pointermove", e => show(e.clientX, e.clientY));
      hit.addEventListener("pointerenter", e => show(e.clientX, e.clientY));
      hit.addEventListener("pointerleave", () => (tip.style.display = "none"));
      hit.addEventListener("focus", () => {
        const r = hit.getBoundingClientRect();
        show(r.left, r.top);
      });
      hit.addEventListener("blur", () => (tip.style.display = "none"));
    });

    if (referenceValue !== null && referenceValue !== undefined) {
      const refX = xAt(referenceValue);
      svg.appendChild(
        svgEl("line", {
          x1: refX,
          x2: refX,
          y1: margin.top - 2,
          y2: height - margin.bottom + 2,
          class: "chart-reference-line",
        })
      );
      const refLabel = svgEl("text", { x: refX, y: margin.top - 4, class: "chart-axis-label", "text-anchor": "middle" });
      refLabel.textContent = referenceLabel;
      svg.appendChild(refLabel);
    }
  }

  // Categorical grouped bar chart for comparing up to three schools —
  // identity is the job here, so each school gets a fixed categorical slot.
  function compareBarChart(container, { metricLabel, schools, format }) {
    Dom.clear(container);
    const filtered = schools.filter(s => s.value !== null && s.value !== undefined);
    const width = 640;
    const barHeight = 24;
    const gap = 10;
    const margin = { top: 8, right: 56, bottom: 8, left: 160 };
    const plotW = width - margin.left - margin.right;
    const height = margin.top + margin.bottom + Math.max(schools.length, 1) * (barHeight + gap);

    const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart-svg", role: "img", "aria-label": `${metricLabel} by school` });

    if (filtered.length === 0) {
      container.appendChild(Dom.el("p", { class: "chart-empty" }, "No data for this metric."));
      return;
    }

    const max = niceMax(Math.max(...filtered.map(s => s.value)));
    const xAt = v => margin.left + (v / max) * plotW;

    schools.forEach((s, i) => {
      const y = margin.top + i * (barHeight + gap);
      const label = svgEl("text", { x: margin.left - 10, y: y + barHeight / 2 + 4, class: "chart-axis-label", "text-anchor": "end" });
      label.textContent = s.name;
      svg.appendChild(label);

      if (s.value === null || s.value === undefined) {
        const naLabel = svgEl("text", { x: margin.left + 6, y: y + barHeight / 2 + 4, class: "chart-bar-value" });
        naLabel.textContent = "N/A";
        svg.appendChild(naLabel);
        return;
      }

      const barW = Math.max(0, xAt(s.value) - margin.left);
      svg.appendChild(
        svgEl("rect", { x: margin.left, y, width: barW, height: barHeight, rx: 4, class: `chart-bar chart-bar--slot${(i % 3) + 1}` })
      );
      const valueLabel = svgEl("text", { x: margin.left + barW + 8, y: y + barHeight / 2 + 4, class: "chart-bar-value" });
      valueLabel.textContent = format(s.value);
      svg.appendChild(valueLabel);
    });

    container.appendChild(svg);
  }

  return { trendChart, subgroupBarChart, compareBarChart };
})();

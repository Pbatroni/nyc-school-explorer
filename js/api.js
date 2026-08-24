// Thin client for the NYC DOE "School Quality Reports Data" Socrata dataset.
// https://data.cityofnewyork.us/resource/dnpx-dfnc.json
const SchoolAPI = (() => {
  const BASE_URL = "https://data.cityofnewyork.us/resource/dnpx-dfnc.json";
  const CACHE_TTL_MS = 5 * 60 * 1000;

  // In-memory cache only (not sessionStorage) — this dataset changes annually,
  // so cross-tab persistence buys nothing and just risks serving stale data
  // after a real DOE update.
  const cache = new Map();

  const BOROUGH_NAMES = {
    M: "Manhattan",
    K: "Brooklyn",
    Q: "Queens",
    X: "Bronx",
    R: "Staten Island",
  };

  // Values interpolated into $where always come from our own catalog (js/metrics.js)
  // or from dbn/school_name fields the API itself returned — never raw user input —
  // but they're escaped anyway as a defense-in-depth habit for building SoQL strings.
  function soqlEscape(value) {
    return String(value).replace(/'/g, "''");
  }

  function quotedList(values) {
    return values.map(v => `'${soqlEscape(v)}'`).join(",");
  }

  async function soqlQuery(params, { signal } = {}) {
    const key = JSON.stringify(params);
    const cached = cache.get(key);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.data;
    }

    const url = new URL(BASE_URL);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }

    const response = await fetch(url.toString(), { signal });
    if (!response.ok) {
      throw new Error(`NYC Open Data request failed: ${response.status}`);
    }

    const data = await response.json();
    cache.set(key, { data, ts: Date.now() });
    return data;
  }

  function parseDbn(dbn) {
    const district = dbn.slice(0, 2);
    const boroughCode = dbn.slice(2, 3);
    return {
      district,
      boroughCode,
      borough: BOROUGH_NAMES[boroughCode] || "Other",
    };
  }

  // Every mainstream school reports exactly one of these two attendance
  // metrics every year it's open (attendance_k8_all for EMS, attendance_hs_all
  // for HS), so filtering on them gives one row per school per year without a
  // $group — and a $group over this dataset (1.49M rows) is what was making
  // the app boot take 3+ seconds: a plain $where+$limit scan runs in ~1.1-1.4s,
  // versus ~2.9s for the equivalent GROUP BY dbn/name/type. Ordering by
  // school_year DESC and keeping the first row seen per dbn (client-side,
  // below) also lets this single request double as the "what's the latest
  // year" lookup, cutting the old sequential fetchLatestYear-then-
  // fetchDirectory round trip down to one request instead of two.
  async function fetchDirectoryAndLatestYear(opts) {
    const rows = await soqlQuery(
      {
        $select: "dbn,school_name,school_type,report_type,school_year",
        $where: `metric_variable_name IN('attendance_k8_all','attendance_hs_all') AND report_type IN('EMS','HS')`,
        $order: "school_year DESC",
        $limit: 20000,
      },
      opts
    );

    const byDbn = new Map();
    let latestYear = null;
    for (const row of rows) {
      if (latestYear === null) latestYear = row.school_year;
      if (!byDbn.has(row.dbn)) byDbn.set(row.dbn, row);
    }

    return { directory: Array.from(byDbn.values()), latestYear };
  }

  async function fetchLatestMetrics(dbn, metricKeys, year, opts) {
    return soqlQuery(
      {
        $select:
          "school_year,metric_variable_name,metric_value,comparison_group_average,number_of_students",
        $where: `dbn='${soqlEscape(dbn)}' AND school_year='${soqlEscape(year)}' AND metric_variable_name IN(${quotedList(metricKeys)})`,
        $limit: 1000,
      },
      opts
    );
  }

  async function fetchTrend(dbn, metricKeys, opts) {
    return soqlQuery(
      {
        $select: "school_year,metric_variable_name,metric_value,comparison_group_average",
        $where: `dbn='${soqlEscape(dbn)}' AND metric_variable_name IN(${quotedList(metricKeys)})`,
        $order: "school_year",
        $limit: 1000,
      },
      opts
    );
  }

  async function fetchCompare(dbns, metricKeys, year, opts) {
    return soqlQuery(
      {
        $select: "dbn,metric_variable_name,metric_value,comparison_group_average",
        $where: `dbn IN(${quotedList(dbns)}) AND school_year='${soqlEscape(year)}' AND metric_variable_name IN(${quotedList(metricKeys)})`,
        $limit: 1000,
      },
      opts
    );
  }

  return {
    parseDbn,
    fetchDirectoryAndLatestYear,
    fetchLatestMetrics,
    fetchTrend,
    fetchCompare,
  };
})();

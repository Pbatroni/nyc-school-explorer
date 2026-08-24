// Curated headline metrics, chosen because every one of them ships with a
// citywide comparison_group_average and a demographic-subgroup breakdown in
// the source dataset. report_type EMS covers Elementary/Middle/K-8; HS covers
// high schools — those are the two mainstream program types this app targets.
const Metrics = (() => {
  // Race/gender subgroup codes follow a consistent "<base_metric>_all" + code
  // pattern across every metric below (verified against the live dataset).
  // English Language Learner and "lowest third" breakdowns use inconsistent,
  // metric-specific suffixes, so they're intentionally left out rather than
  // guessed at.
  const SUBGROUPS = [
    { code: "eb", label: "Black" },
    { code: "eh", label: "Hispanic/Latinx" },
    { code: "ea", label: "Asian" },
    { code: "ew", label: "White" },
    { code: "em", label: "Multiracial" },
    { code: "gf", label: "Female" },
    { code: "gm", label: "Male" },
  ];

  const CATALOG = {
    EMS: [
      { key: "attendance_k8_all", label: "Average Attendance", format: "ratio", hasSubgroups: false },
      { key: "chronic_absent_ems_all", label: "Students with 90%+ Attendance", format: "ratio", hasSubgroups: true },
      { key: "rating_mean_ela_all", label: "ELA Proficiency", format: "score", hasSubgroups: true },
      { key: "rating_mean_mth_all", label: "Math Proficiency", format: "score", hasSubgroups: true },
    ],
    HS: [
      { key: "attendance_hs_all", label: "Average Attendance", format: "ratio", hasSubgroups: false },
      { key: "grad_pct_4_all", label: "4-Year Graduation Rate", format: "ratio", hasSubgroups: true },
      { key: "grad_pct_6_all", label: "6-Year Graduation Rate", format: "ratio", hasSubgroups: true },
      { key: "ccr_4yr_all", label: "College & Career Readiness", format: "rawPercent", hasSubgroups: true },
    ],
  };

  // Every catalog metric is oriented so higher = better, which keeps delta
  // coloring (vs. citywide average) uniform across the whole app.
  function kpisFor(reportType) {
    return CATALOG[reportType] || [];
  }

  function subgroupKey(baseKey, code) {
    return baseKey + code;
  }

  function formatValue(value, format) {
    if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
    const num = Number(value);
    if (format === "ratio") return `${(num * 100).toFixed(1)}%`;
    if (format === "rawPercent") return `${num.toFixed(1)}%`;
    if (format === "score") return num.toFixed(2);
    return String(num);
  }

  function toComparableNumber(value, format) {
    if (value === null || value === undefined) return null;
    const num = Number(value);
    if (Number.isNaN(num)) return null;
    return format === "ratio" ? num * 100 : num;
  }

  return { CATALOG, SUBGROUPS, kpisFor, subgroupKey, formatValue, toComparableNumber };
})();

// Small shared state: the school directory (loaded once) and the compare
// selection (persisted for the session only — no need to survive a reload).
const AppState = (() => {
  let directory = null;
  let latestYear = null;
  const compareSet = new Set();
  const MAX_COMPARE = 3;

  function setDirectory(rows) {
    directory = rows;
  }
  function getDirectory() {
    return directory;
  }
  function setLatestYear(year) {
    latestYear = year;
  }
  function getLatestYear() {
    return latestYear;
  }

  // Returns "added" | "removed" | "full" so callers can message the user.
  function toggleCompare(dbn) {
    if (compareSet.has(dbn)) {
      compareSet.delete(dbn);
      return "removed";
    }
    if (compareSet.size >= MAX_COMPARE) return "full";
    compareSet.add(dbn);
    return "added";
  }

  function isComparing(dbn) {
    return compareSet.has(dbn);
  }
  function getCompareSet() {
    return Array.from(compareSet);
  }
  function clearCompare() {
    compareSet.clear();
  }

  return {
    MAX_COMPARE,
    setDirectory,
    getDirectory,
    setLatestYear,
    getLatestYear,
    toggleCompare,
    isComparing,
    getCompareSet,
    clearCompare,
  };
})();

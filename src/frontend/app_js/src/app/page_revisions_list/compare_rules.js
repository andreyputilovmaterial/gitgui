// Single source of truth for "which revision entries can be picked as a compare
// side". The per-row radio boxes, the "do we have anything to compare" check,
// and any future changes (e.g. allowing "worktree" as a side) all live here so
// they can't drift apart.

// Entries that cannot be selected as the Left side of a comparison.
const NOT_COMPARABLE_AS_LEFT = ['worktree', 'index'];
// Entries that cannot be selected as the Right side of a comparison.
const NOT_COMPARABLE_AS_RIGHT = ['worktree'];

export function canBeComparedLeft(hash) {
  return !NOT_COMPARABLE_AS_LEFT.includes(hash);
}

export function canBeComparedRight(hash) {
  return !NOT_COMPARABLE_AS_RIGHT.includes(hash);
}

// An entry is comparable when it can be picked as at least one side.
export function isComparable(hash) {
  return canBeComparedLeft(hash) || canBeComparedRight(hash);
}

// Whether the git status cache reports at least one staged entry (index !== '.').
export function hasStagedChanges(statusData) {
  return Array.isArray(statusData?.status) && statusData.status.some(f => f.index !== '.');
}

// The full history view shows a synthetic "worktree" entry, a synthetic "index"
// entry when something is staged, then the real commits. Returns how many of
// those entries can be picked as a compare side.
export function countComparableEntries(history, statusData) {
  const hashes = [
    'worktree',
    ...(hasStagedChanges(statusData) ? ['index'] : []),
    ...(Array.isArray(history) ? history.map(h => h.hash) : []),
  ];
  return hashes.filter(isComparable).length;
}

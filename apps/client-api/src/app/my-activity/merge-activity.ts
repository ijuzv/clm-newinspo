type Timed = { sortAt: number };

/** Newest-first merge then slice — shared by MyActivityService. */
export function mergeAndLimit<T extends Timed>(items: T[], limit: number): T[] {
  return [...items].sort((a, b) => b.sortAt - a.sortAt).slice(0, limit);
}

/**
 * ponytail: assert-based self-check for mergeAndLimit (keep in sync with merge-activity.ts).
 * Run: `node --experimental-strip-types apps/client-api/src/app/my-activity/merge-activity.self-check.ts`
 */

type Timed = { sortAt: number };

function mergeAndLimit<T extends Timed>(items: T[], limit: number): T[] {
  return [...items].sort((a, b) => b.sortAt - a.sortAt).slice(0, limit);
}

const merged = mergeAndLimit(
  [
    { id: 'a', sortAt: 1 },
    { id: 'b', sortAt: 3 },
    { id: 'c', sortAt: 2 },
  ],
  2,
);

if (merged.length !== 2 || merged[0]?.id !== 'b' || merged[1]?.id !== 'c') {
  throw new Error(`mergeAndLimit failed: ${JSON.stringify(merged)}`);
}

console.log('merge-activity.self-check: ok');

/** ponytail: runnable self-check for carousel index wrap */
export function normalizeSlideIndex(index: number, count: number): number {
  return ((index % count) + count) % count;
}

if (typeof process !== 'undefined' && process && process.argv && import.meta.url === `file://${process.argv[1]}`) {
  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(msg);
  };
  assert(normalizeSlideIndex(0, 3) === 0, 'zero');
  assert(normalizeSlideIndex(4, 3) === 1, 'wrap forward');
  assert(normalizeSlideIndex(-1, 3) === 2, 'wrap backward');
  console.log('auth-ui carousel self-check ok');
}

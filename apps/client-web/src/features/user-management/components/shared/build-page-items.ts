/**
 * Build a compact page list with ellipsis (1 … 4 5 6 … 20).
 */
export function buildPageItems(
  page: number,
  totalPages: number,
  siblingCount = 1,
): (number | 'ellipsis')[] {
  const total = Math.max(1, totalPages);
  const current = Math.min(Math.max(1, page), total);

  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const left = Math.max(2, current - siblingCount);
  const right = Math.min(total - 1, current + siblingCount);
  const items: (number | 'ellipsis')[] = [1];

  if (left > 2) items.push('ellipsis');
  for (let p = left; p <= right; p++) items.push(p);
  if (right < total - 1) items.push('ellipsis');
  items.push(total);

  return items;
}

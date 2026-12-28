/** True when `el` can still move vertically in the direction of `deltaY`. */
export function canScrollYFurther(el: HTMLElement, deltaY: number): boolean {
  if (!deltaY) return false;
  const max = el.scrollHeight - el.clientHeight;
  if (max <= 1) return false;
  if (deltaY < 0) return el.scrollTop > 0;
  return el.scrollTop < max - 1;
}

function nearestYScrollParent(el: HTMLElement): HTMLElement | null {
  let parent = el.parentElement;
  while (parent) {
    const { overflowY } = getComputedStyle(parent);
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      parent.scrollHeight > parent.clientHeight + 1
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

/**
 * When the hovered scroll box can't move further on Y, apply `deltaY` to the
 * nearest outer Y scroller. Returns true if the parent was scrolled.
 */
export function chainWheelYToParent(el: HTMLElement, deltaY: number): boolean {
  if (!deltaY || canScrollYFurther(el, deltaY)) return false;
  const parent = nearestYScrollParent(el);
  if (!parent) return false;
  parent.scrollTop += deltaY;
  return true;
}

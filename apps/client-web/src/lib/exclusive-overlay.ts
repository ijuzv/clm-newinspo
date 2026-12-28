type Closer = () => void;

let active: Closer | null = null;

/**
 * Exclusive open for portaled menus (select / multiselect / popover / date).
 * Call when an overlay opens; returns release() for close/unmount.
 */
export function claimOverlay(close: Closer): () => void {
  if (active && active !== close) active();
  active = close;
  return () => {
    if (active === close) active = null;
  };
}

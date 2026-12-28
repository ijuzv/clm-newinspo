export type HelpTipCoords = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'above' | 'below';
};

export function tipWidthForViewport(vw: number): number {
  if (vw >= 1024) return Math.min(320, vw - 48);
  if (vw >= 768) return Math.min(288, vw - 40);
  if (vw >= 640) return Math.min(256, vw - 32);
  return Math.min(224, vw - 24);
}

/** Viewport-clamped fixed coords for a help tip anchored to `anchor`. */
export function computeHelpTipCoords(anchor: DOMRect): HelpTipCoords {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 8;
  const pad = 12;
  const width = tipWidthForViewport(vw);
  const maxHeight = Math.min(vh * 0.4, vw < 640 ? 256 : 320);

  let left = anchor.left;
  if (left + width > vw - pad) left = vw - pad - width;
  if (left < pad) left = pad;

  const spaceBelow = vh - anchor.bottom - gap - pad;
  const spaceAbove = anchor.top - gap - pad;
  const placeBelow =
    spaceBelow >= Math.min(maxHeight, 120) || spaceBelow >= spaceAbove;

  if (placeBelow) {
    return {
      top: anchor.bottom + gap,
      left,
      width,
      maxHeight: Math.max(96, Math.min(maxHeight, spaceBelow)),
      placement: 'below',
    };
  }
  return {
    top: Math.max(pad, anchor.top - gap - maxHeight),
    left,
    width,
    maxHeight: Math.max(96, Math.min(maxHeight, spaceAbove)),
    placement: 'above',
  };
}

/** Shared surface classes for portaled / hover help panels (light + dark). */
export const HELP_TIP_PANEL_CLASS =
  'rounded-lg border border-brand-border bg-clm-surface p-2.5 text-foreground shadow-lg sm:rounded-xl sm:p-3 text-[0.6875rem] leading-relaxed sm:text-xs text-brand-ink/70 dark:text-brand-ink/45';

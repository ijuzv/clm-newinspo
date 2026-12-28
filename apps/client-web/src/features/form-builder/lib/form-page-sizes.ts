import type { FormPageSizeId, FormSettings } from './form-types.js';

/** Screen px at 96 DPI — matches common print CSS page sizes */
const mmToPx = (mm: number) => Math.round((mm / 25.4) * 96);
const inToPx = (inch: number) => Math.round(inch * 96);

export const FORM_PAGE_SIZES = {
  a4: { label: 'A4', width: mmToPx(210), height: mmToPx(297) },
  a3: { label: 'A3', width: mmToPx(297), height: mmToPx(420) },
  a5: { label: 'A5', width: mmToPx(148), height: mmToPx(210) },
  letter: { label: 'US Letter', width: inToPx(8.5), height: inToPx(11) },
  legal: { label: 'US Legal', width: inToPx(8.5), height: inToPx(14) },
  tabloid: { label: 'Tabloid', width: inToPx(11), height: inToPx(17) },
} as const;

export const DEFAULT_PAGE_SIZE: FormPageSizeId = 'a4';

export const FORM_PAGE_SIZE_OPTIONS = (
  Object.entries(FORM_PAGE_SIZES) as [
    FormPageSizeId,
    (typeof FORM_PAGE_SIZES)[FormPageSizeId],
  ][]
).map(([id, size]) => ({
  id,
  label: size.label,
  width: size.width,
  height: size.height,
}));

export function getPageSizeDimensions(id: FormPageSizeId) {
  return FORM_PAGE_SIZES[id];
}

export function resolvePageSizeId(settings: FormSettings): FormPageSizeId {
  if (settings.pageSize && settings.pageSize in FORM_PAGE_SIZES) {
    return settings.pageSize;
  }
  const match = FORM_PAGE_SIZE_OPTIONS.find(
    (o) =>
      o.width === settings.canvasWidth && o.height === settings.canvasHeight,
  );
  return match?.id ?? DEFAULT_PAGE_SIZE;
}

export function withPageSizeDefaults(settings: FormSettings): FormSettings {
  const pageSize = resolvePageSizeId(settings);
  const { width, height } = getPageSizeDimensions(pageSize);
  return { ...settings, pageSize, canvasWidth: width, canvasHeight: height };
}

export function formatPageSizeHint(id: FormPageSizeId): string {
  const { label, width, height } = FORM_PAGE_SIZES[id];
  return `${label} · ${width} × ${height} px`;
}

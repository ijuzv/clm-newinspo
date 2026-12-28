import type { FormField } from './form-types.js';

export type PlatformBrandHeader = {
  title?: string | null;
  imageUrl?: string | null;
  darkImageUrl?: string | null;
};

/** Overlay platform branding onto formheader fields (new-form seeds). */
export function applyPlatformBrandToHeaders(
  fields: FormField[],
  brand: PlatformBrandHeader | null | undefined,
): FormField[] {
  const title = brand?.title?.trim();
  const imageUrl = brand?.imageUrl?.trim();
  const darkImageUrl = brand?.darkImageUrl?.trim();
  if (!title && !imageUrl && !darkImageUrl) return fields;

  return fields.map((field) => {
    if (field.type !== 'formheader') return field;
    return {
      ...field,
      ...(title ? { label: title } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(darkImageUrl ? { darkImageUrl } : {}),
    };
  });
}

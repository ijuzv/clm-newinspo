import { dropDownApi } from '../../form-builder/api/drop-down-api.js';

/** First published contract form template, same resolution as New Contract list. */
export async function resolvePublishedContractTemplateId(
  formType = 'contract',
): Promise<string | null> {
  const templates = await dropDownApi.templates(formType, 'published');
  return templates[0]?.id ?? null;
}

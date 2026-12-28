import { SAMPLE_VALUES } from '../constants.js';

const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/** Replace `{{variable}}` tokens with sample preview values. */
export function interpolateVariables(text: string): string {
  if (!text) return '';
  return text.replace(TOKEN_RE, (_match, key: string) => {
    return SAMPLE_VALUES[key] ?? `{{${key}}}`;
  });
}

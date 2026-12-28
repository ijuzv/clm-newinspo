/**
 * Slug and unique-code helpers for user-management entities.
 */

import { ApiError } from './api-error.js';

const MAX_CODE_LEN = 50;

/**
 * Convert a display name to UPPER_SNAKE_CASE (e.g. Legal Ops → LEGAL_OPS).
 * Prefer `toLowerSnake` for new entity codes.
 */
export function toUpperSnake(name: string): string {
  const slug = name
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .toUpperCase();
  return (slug || 'ITEM').slice(0, MAX_CODE_LEN);
}

/**
 * Convert a display name to lower_snake_case (e.g. Legal Ops → legal_ops).
 */
export function toLowerSnake(name: string): string {
  const slug = name
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .toLowerCase();
  return (slug || 'item').slice(0, MAX_CODE_LEN);
}

/**
 * Return `base` when free. Throws if taken — never invents `_2` / `_3` suffixes.
 */
export async function uniqueCode(
  base: string,
  exists: (code: string) => Promise<boolean>,
  alreadyExistsMessage = 'Already exists.',
): Promise<string> {
  const root = base.slice(0, MAX_CODE_LEN) || 'item';
  if (await exists(root)) {
    throw new ApiError('CODE_ALREADY_EXISTS', alreadyExistsMessage);
  }
  return root;
}

/**
 * Build permission key `{moduleCode}.{nameSlug}_page|_tab`.
 * Throws if that key is taken — never invents `_2` variants.
 */
export async function uniquePermissionKey(
  moduleCode: string,
  name: string,
  type: 'page' | 'tab',
  exists: (code: string) => Promise<boolean>,
  alreadyExistsMessage = 'Permission already exists.',
): Promise<string> {
  let nameSlug = toLowerSnake(name).replace(/_?(page|tab)$/i, '');
  if (!nameSlug) nameSlug = toLowerSnake(name);
  const key = `${moduleCode}.${nameSlug}_${type}`;
  if (await exists(key)) {
    throw new ApiError('CODE_ALREADY_EXISTS', alreadyExistsMessage);
  }
  return key;
}

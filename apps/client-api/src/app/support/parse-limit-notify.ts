import {
  LIMIT_NOTIFY_BODY_MAX_LENGTH,
  LIMIT_NOTIFY_TYPE,
  LIMIT_NOTIFY_TYPES,
  type LimitNotifyType,
} from './support.constants.js';

export type LimitNotifyInput = {
  type: unknown;
  body?: unknown;
};

export type ParsedLimitNotify = {
  type: LimitNotifyType;
  body: string | null;
};

/**
 * Validate limit-notify payload.
 * body is required only when type is OTHER.
 */
export function parseLimitNotify(
  input: LimitNotifyInput,
): ParsedLimitNotify | { error: string } {
  const typeRaw = typeof input.type === 'string' ? input.type.trim() : '';
  if (!LIMIT_NOTIFY_TYPES.includes(typeRaw as LimitNotifyType)) {
    return {
      error: `type must be one of: ${LIMIT_NOTIFY_TYPES.join(', ')}.`,
    };
  }

  const type = typeRaw as LimitNotifyType;
  const bodyRaw =
    typeof input.body === 'string' ? input.body.trim() : '';

  if (type === LIMIT_NOTIFY_TYPE.OTHER) {
    if (!bodyRaw) {
      return { error: 'body is required when type is OTHER.' };
    }
  }

  if (bodyRaw.length > LIMIT_NOTIFY_BODY_MAX_LENGTH) {
    return {
      error: `body must be at most ${LIMIT_NOTIFY_BODY_MAX_LENGTH} characters.`,
    };
  }

  return {
    type,
    body: bodyRaw || null,
  };
}

import { parseLimitNotify } from './parse-limit-notify.js';
import { LIMIT_NOTIFY_TYPE } from './support.constants.js';

describe('parseLimitNotify', () => {
  it('accepts SEAT without body', () => {
    expect(parseLimitNotify({ type: LIMIT_NOTIFY_TYPE.SEAT })).toEqual({
      type: LIMIT_NOTIFY_TYPE.SEAT,
      body: null,
    });
  });

  it('requires body for OTHER', () => {
    expect(parseLimitNotify({ type: LIMIT_NOTIFY_TYPE.OTHER, body: '  ' })).toEqual(
      { error: 'body is required when type is OTHER.' },
    );
  });

  it('accepts OTHER with body', () => {
    expect(
      parseLimitNotify({
        type: LIMIT_NOTIFY_TYPE.OTHER,
        body: 'Need custom help',
      }),
    ).toEqual({
      type: LIMIT_NOTIFY_TYPE.OTHER,
      body: 'Need custom help',
    });
  });
});

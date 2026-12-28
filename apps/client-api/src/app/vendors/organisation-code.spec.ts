import { ApiError } from '../user-management/common/api-error.js';
import { parseOrganisationCode } from './organisation-code.js';

describe('parseOrganisationCode', () => {
  it('uppercases and accepts A–Z up to 10', () => {
    expect(parseOrganisationCode('acme')).toBe('ACME');
    expect(parseOrganisationCode('ABCDEFGHIJ')).toBe('ABCDEFGHIJ');
  });

  it('rejects empty, digits, and over-length', () => {
    for (const bad of ['', '  ', 'A1', 'map_co', 'ABCDEFGHIJK']) {
      expect(() => parseOrganisationCode(bad)).toThrow(ApiError);
    }
  });
});

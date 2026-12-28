import { buildVendorSearchWhere, tokenizeVendorSearch } from './vendor-search.js';

describe('vendor-search', () => {
  it('tokenizeVendorSearch drops generic browse words', () => {
    expect(tokenizeVendorSearch('vendor')).toEqual([]);
    expect(tokenizeVendorSearch('vendor acme')).toEqual(['acme']);
    expect(tokenizeVendorSearch('acme vendor')).toEqual(['acme']);
  });

  it('buildVendorSearchWhere returns undefined for browse-only query', () => {
    expect(buildVendorSearchWhere('vendors', false)).toBeUndefined();
  });

  it('buildVendorSearchWhere ANDs multiple tokens', () => {
    const where = buildVendorSearchWhere('acme vend', false);
    expect(where).toEqual({
      AND: [
        expect.objectContaining({ OR: expect.any(Array) }),
        expect.objectContaining({ OR: expect.any(Array) }),
      ],
    });
  });

  it('AI search does not match industry (avoids Log matching Technology)', () => {
    const where = buildVendorSearchWhere('Log', true);
    expect(where).toEqual({
      OR: expect.arrayContaining([
        expect.objectContaining({
          organisationName: { contains: 'Log', mode: 'insensitive' },
        }),
      ]),
    });
    expect(where).not.toEqual(
      expect.objectContaining({
        OR: expect.arrayContaining([
          expect.objectContaining({
            industry: expect.anything(),
          }),
        ]),
      }),
    );
  });

  it('browse search matches linked category names', () => {
    const where = buildVendorSearchWhere('Software', false);
    expect(where).toEqual({
      OR: expect.arrayContaining([
        expect.objectContaining({
          organisationCategory: {
            some: {
              isActive: true,
              rfpCategory: {
                name: { contains: 'Software', mode: 'insensitive' },
              },
            },
          },
        }),
      ]),
    });
  });
});

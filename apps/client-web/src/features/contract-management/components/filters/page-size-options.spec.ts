import {
  clampPageSize,
  pageSizeOptionsForTotal,
} from './page-size-options.js';

describe('pageSizeOptionsForTotal', () => {
  it('includes next step above total', () => {
    expect(pageSizeOptionsForTotal(17)).toEqual([5, 10, 20]);
  });

  it('caps at 50', () => {
    expect(pageSizeOptionsForTotal(80)).toEqual([5, 10, 20, 50]);
  });

  it('clamps page size when total shrinks', () => {
    expect(clampPageSize(50, 7)).toBe(10);
  });

  it('keeps page size when total is unknown', () => {
    expect(clampPageSize(10, 0)).toBe(10);
    expect(clampPageSize(20, -1)).toBe(20);
  });
});

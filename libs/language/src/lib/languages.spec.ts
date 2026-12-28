import { getLayoutDirection } from './languages.js';

describe('getLayoutDirection', () => {
  it('returns ltr for English', () => {
    expect(getLayoutDirection('en')).toBe('ltr');
    expect(getLayoutDirection('en-US')).toBe('ltr');
  });

  it('returns rtl for Arabic and other RTL languages', () => {
    expect(getLayoutDirection('ar')).toBe('rtl');
    expect(getLayoutDirection('ar-SA')).toBe('rtl');
    expect(getLayoutDirection('he')).toBe('rtl');
    expect(getLayoutDirection('fa')).toBe('rtl');
    expect(getLayoutDirection('ur')).toBe('rtl');
  });
});

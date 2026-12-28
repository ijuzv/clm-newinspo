import { isStrongPassword } from './password-policy.js';

describe('isStrongPassword', () => {
  it('accepts 8+ chars with upper, number, and symbol', () => {
    expect(isStrongPassword('Vendor1!')).toBe(true);
  });

  it('rejects missing uppercase, number, symbol, or length', () => {
    expect(isStrongPassword('vendor1!')).toBe(false);
    expect(isStrongPassword('Vendor!!')).toBe(false);
    expect(isStrongPassword('Vendor12')).toBe(false);
    expect(isStrongPassword('Vd1!')).toBe(false);
  });
});

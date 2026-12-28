/** Minimum length aligned with Better Auth’s default. */
export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_COMPLEXITY_MESSAGE =
  'Use at least 8 characters with an uppercase letter, a number, and a symbol.';

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= MIN_PASSWORD_LENGTH &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

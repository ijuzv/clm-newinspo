/** Keep in sync with `apps/client-api/src/app/profile/password-policy.ts`. */
export const MIN_PASSWORD_LENGTH = 8;

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= MIN_PASSWORD_LENGTH &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

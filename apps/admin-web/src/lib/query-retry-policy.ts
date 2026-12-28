/** No retry on auth/forbidden; at most one retry for transient failures. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (/401|403|Unauthorized|Forbidden|Authentication required/i.test(msg)) {
    return false;
  }
  return failureCount < 1;
}

/** Gated request-actor / permission resolve tracing. Set AUTH_ACTOR_DEBUG=1. */
export function actorDebug(
  step: string,
  event: string,
  detail: Record<string, string | number | boolean | undefined> = {},
): void {
  if (process.env.AUTH_ACTOR_DEBUG !== '1') return;
  const bits = Object.entries(detail)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${typeof v === 'string' && v.length > 12 ? `${v.slice(0, 8)}…` : v}`)
    .join(' ');
  // eslint-disable-next-line no-console -- intentional gated authz trace
  console.log(`[auth-actor] ${step} ${event}${bits ? ` ${bits}` : ''}`);
}

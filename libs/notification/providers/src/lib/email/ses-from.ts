/** SES Source / Reply-To. Friendly From is required for inbox placement. */

export function formatSesSource(
  from: string | undefined,
  env: NodeJS.Dict<string> = process.env,
): { source: string; replyTo: string } {
  const stage = env.ENV;
  const domain =
    stage && stage !== 'prod' ? `${stage}.sstcloud.app` : 'sstcloud.app';
  const raw = (
    from ??
    env.NOTIFICATION_FROM_EMAIL ??
    `no-reply@${domain}`
  ).trim();
  const name = env.NOTIFICATION_FROM_NAME?.trim() || 'CLM';
  const replyToOverride = env.NOTIFICATION_REPLY_TO?.trim();

  const angled = raw.match(/^(.*)<([^>]+)>\s*$/);
  if (angled) {
    const email = angled[2]!.trim();
    return { source: raw, replyTo: replyToOverride || email };
  }

  return {
    source: `${name} <${raw}>`,
    replyTo: replyToOverride || raw,
  };
}

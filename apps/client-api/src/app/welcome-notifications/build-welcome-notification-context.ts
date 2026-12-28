/** Placeholders for DB template code `welcome` — keys must match data-team notificationParams. */
export function buildWelcomeNotificationContext(input: {
  firstName: string;
  lastName: string;
  email: string;
}): Record<string, unknown> {
  const userName = `${input.firstName} ${input.lastName}`.trim();
  const loginLink = buildLoginLink();
  return {
    user_name: userName,
    email: input.email.trim(),
    login_link: loginLink,
    action_link: loginLink,
  };
}

function buildLoginLink(): string {
  const base =
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200';
  return `${base}/login`;
}

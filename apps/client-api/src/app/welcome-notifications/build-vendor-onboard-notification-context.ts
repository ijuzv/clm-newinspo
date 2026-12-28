/** Placeholders for DB template code `vendor_onboard`. */
export function buildVendorOnboardNotificationContext(input: {
  contactPersonName: string;
  email: string;
  organisationName: string;
  password: string;
}): Record<string, unknown> {
  const userName = input.contactPersonName.trim();
  const loginLink = buildLoginLink();
  return {
    user_name: userName,
    email: input.email.trim(),
    password: input.password,
    login_link: loginLink,
    organisation_name: input.organisationName.trim(),
  };
}

function buildLoginLink(): string {
  const base =
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200';
  return `${base}/vendor-management`;
}

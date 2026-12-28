export interface Auth0Config {
  clientId: string;
  clientSecret: string;
  domain: string;
  disableSignUp?: boolean;
}

/** Server-side Auth0 config when AUTH0_ENABLED=true and credentials are set. */
export function getAuth0ConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Auth0Config | undefined {
  if (env.AUTH0_ENABLED !== 'true') return undefined;

  const clientId = env.AUTH0_CLIENT_ID?.trim();
  const clientSecret = env.AUTH0_CLIENT_SECRET?.trim();
  const domain = env.AUTH0_DOMAIN?.trim();

  if (!clientId || !clientSecret || !domain) return undefined;

  return {
    clientId,
    clientSecret,
    domain,
    disableSignUp: env.AUTH0_DISABLE_SIGNUP === 'true',
  };
}

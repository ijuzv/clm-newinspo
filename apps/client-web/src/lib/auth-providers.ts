/** Auth0 SSO toggle — set VITE_AUTH0_ENABLED=true in .env (no secrets in Vite). */
export const isAuth0Enabled =
  import.meta.env.VITE_AUTH0_ENABLED === 'true';

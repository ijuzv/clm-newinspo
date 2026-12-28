import { createAuthClient } from 'better-auth/react';
import { genericOAuthClient } from 'better-auth/client/plugins';
import { isAuth0Enabled } from './auth-providers.js';

const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';
const baseURL = import.meta.env.VITE_AUTH_URL ?? `${apiBase}/auth`;

export const authClient = createAuthClient({
  baseURL,
  plugins: isAuth0Enabled ? [genericOAuthClient()] : [],
});

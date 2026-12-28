import { createAuthClient } from 'better-auth/react';

const apiBase =
  import.meta.env.VITE_ADMIN_API_URL ?? 'http://localhost:3001/api';
const baseURL = import.meta.env.VITE_ADMIN_AUTH_URL ?? `${apiBase}/auth`;

export const authClient = createAuthClient({ baseURL });

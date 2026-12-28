import type { QueryClient, QueryKey } from '@tanstack/react-query';

const base = import.meta.env.VITE_ADMIN_API_URL ?? 'http://localhost:3001/api';

export class ApiHttpError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.body = body;
  }
}

export function getErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiHttpError) return error.status;
  if (
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
  ) {
    return (error as { status: number }).status;
  }
  return undefined;
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof ApiHttpError && error.message) return error.message;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

export async function adminFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const text = (await res.text()).trim();
    let body: unknown = text;
    let message = text || res.statusText || `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(text) as {
        message?: string | string[];
        code?: string;
      };
      body = parsed;
      if (Array.isArray(parsed.message)) message = parsed.message.join(', ');
      else if (typeof parsed.message === 'string' && parsed.message) {
        message = parsed.message;
      }
    } catch {
      // keep raw text
    }
    throw new ApiHttpError(res.status, message, body);
  }
  return res.json() as Promise<T>;
}

/** Invalidate then refetch active queries so lists/details update after mutations. */
export async function refreshQueries(
  queryClient: QueryClient,
  ...keys: QueryKey[]
) {
  await Promise.all(
    keys.map(async (queryKey) => {
      await queryClient.invalidateQueries({ queryKey });
      await queryClient.refetchQueries({ queryKey, type: 'active' });
    }),
  );
}

import { QueryClient } from '@tanstack/react-query';
import { shouldRetryQuery } from './query-retry-policy.js';

const base = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

function fileNameFromContentDisposition(value: string | null): string | null {
  if (!value) return null;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(value);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const quotedMatch = /filename="([^"]+)"/i.exec(value);
  if (quotedMatch?.[1]) return quotedMatch[1];
  const plainMatch = /filename=([^;]+)/i.exec(value);
  return plainMatch?.[1]?.trim() ?? null;
}

export async function clientFetch<T>(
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
    const text = await res.text();
    let message = text || `Request failed (${res.status})`;
    try {
      const json = JSON.parse(text) as { message?: string | string[] };
      if (Array.isArray(json.message)) message = json.message.join(', ');
      else if (typeof json.message === 'string') message = json.message;
    } catch {
      // keep raw text
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function clientFetchBlob(
  path: string,
  init?: RequestInit,
): Promise<{ blob: Blob; fileName: string | null }> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return {
    blob: await res.blob(),
    fileName: fileNameFromContentDisposition(
      res.headers.get('Content-Disposition'),
    ),
  };
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: shouldRetryQuery },
  },
});


export type TestClientRow = {
  id: string;
  reference: string;
  title: string;
  counterparty: string;
  value: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export function fetchTestClient() {
  return clientFetch<TestClientRow[]>('/test-client');
}

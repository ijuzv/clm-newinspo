const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

async function feedbackFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/ai/feedback${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Ask AI feedback request failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function submitAskAiFeedback(body: {
  ratings: { questionId: string; rating: number }[];
  feedbackComment?: string;
}): Promise<{ id: string }> {
  return feedbackFetch('/submit', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function remindAskAiFeedback(): Promise<{ id: string }> {
  return feedbackFetch('/remind', { method: 'POST', body: '{}' });
}

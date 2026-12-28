import { useCallback, useEffect, useState } from 'react';
import type { NotificationDto } from '@clm/notification-core';

export interface UseNotificationsOptions {
  apiBaseUrl: string;
  pollIntervalMs?: number;
  credentials?: 'omit' | 'same-origin' | 'include';
}

export function useNotifications({
  apiBaseUrl,
  pollIntervalMs = 30_000,
  credentials = 'include',
}: UseNotificationsOptions) {
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/notifications`, { credentials });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as NotificationDto[];
      setItems(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, credentials]);

  const markRead = useCallback(
    async (id: string) => {
      await fetch(`${apiBaseUrl}/api/notifications/${id}/read`, {
        method: 'PATCH',
        credentials,
      });
      setItems((prev) => prev.filter((n) => n.id !== id));
    },
    [apiBaseUrl, credentials],
  );

  useEffect(() => {
    void fetchNotifications();
    const timer = setInterval(() => void fetchNotifications(), pollIntervalMs);
    return () => clearInterval(timer);
  }, [fetchNotifications, pollIntervalMs]);

  const unreadCount = items.filter((n) => n.status !== 'delivered').length;

  return {
    items,
    unreadCount,
    loading,
    error,
    open,
    setOpen,
    markRead,
    refresh: fetchNotifications,
  };
}

import type { NotificationDto } from '@clm/notification-core';
import { useNotifications, type UseNotificationsOptions } from './use-notifications.js';

export type NotificationVariant = 'admin' | 'client';

export interface NotificationBellProps extends UseNotificationsOptions {
  variant?: NotificationVariant;
}

function NotificationList({
  items,
  onMarkRead,
}: {
  items: NotificationDto[];
  onMarkRead: (id: string) => void;
}) {
  if (items.length === 0) {
    return <p style={{ padding: 12, margin: 0, color: '#666' }}>No notifications</p>;
  }

  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 320, overflowY: 'auto', width: 280 }}>
      {items.map((item) => (
        <li
          key={item.id}
          style={{ borderBottom: '1px solid #eee', padding: '8px 12px', fontSize: 14 }}
        >
          <p style={{ margin: '0 0 4px', fontWeight: 600 }}>{item.title}</p>
          <p style={{ margin: '0 0 8px', color: '#444' }}>{item.body}</p>
          <button type="button" onClick={() => onMarkRead(item.id)}>
            Mark read
          </button>
        </li>
      ))}
    </ul>
  );
}

export function NotificationBell({
  variant = 'client',
  ...options
}: NotificationBellProps) {
  const { items, unreadCount, markRead, open, setOpen } = useNotifications(options);
  const label = variant === 'admin' ? 'Platform notifications' : 'Notifications';

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        style={{ position: 'relative', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 18 }}
      >
        🔔
        {unreadCount > 0 ? (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -6,
              background: '#e11',
              color: '#fff',
              borderRadius: 999,
              fontSize: 10,
              minWidth: 16,
              height: 16,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
            }}
          >
            {unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: '100%',
            marginTop: 4,
            background: '#fff',
            border: '1px solid #ddd',
            borderRadius: 8,
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
            zIndex: 50,
          }}
        >
          <p style={{ margin: 0, padding: '8px 12px', fontWeight: 600, fontSize: 13 }}>{label}</p>
          <NotificationList items={items} onMarkRead={markRead} />
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowRightOnRectangleIcon,
  Cog6ToothIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';

type ProfileMenuProps = {
  firstName: string;
  lastName: string;
  email: string;
  roleLabel?: string | null;
  onSignOut: () => void;
};

export function ProfileMenu({
  firstName,
  lastName,
  email,
  roleLabel,
  onSignOut,
}: ProfileMenuProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const displayName = `${firstName} ${lastName}`.trim() || email;
  const initials =
    `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() ||
    email.charAt(0).toUpperCase();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-10 bg-black/20"
          aria-hidden
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div ref={rootRef} className="relative z-20">
        <button
          type="button"
          className="admin-profile-trigger"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label={displayName}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="admin-profile-avatar">
            {initials || <UserCircleIcon className="h-5 w-5" aria-hidden />}
          </span>
        </button>

        {open ? (
          <div id={menuId} role="menu" className="admin-profile-menu">
            <div className="admin-profile-menu-header">
              <p className="admin-profile-menu-name">{displayName}</p>
              <p className="admin-profile-menu-email">{email}</p>
              {roleLabel ? (
                <span className="admin-profile-menu-role">{roleLabel}</span>
              ) : null}
            </div>
            <div className="admin-profile-menu-body">
              <button
                type="button"
                role="menuitem"
                className="admin-profile-menu-item"
                onClick={() => {
                  setOpen(false);
                  void navigate({ to: '/profile' });
                }}
              >
                <Cog6ToothIcon className="h-4 w-4 shrink-0" aria-hidden />
                {t('userManagement:profileTitle')}
              </button>
            </div>
            <div className="admin-profile-menu-footer">
              <button
                type="button"
                role="menuitem"
                className="admin-profile-menu-item is-danger"
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
              >
                <ArrowRightOnRectangleIcon
                  className="h-4 w-4 shrink-0"
                  aria-hidden
                />
                {t('auth:signOut')}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}

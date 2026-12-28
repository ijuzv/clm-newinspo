import type { ReactNode } from 'react';
import { usePermissions } from '../profile/store.js';

export function PermissionGate({
  code,
  codes,
  mode = 'any',
  children,
  fallback = null,
}: {
  code?: string;
  codes?: readonly string[];
  mode?: 'any' | 'all';
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can, canAny, isAdmin } = usePermissions();
  if (isAdmin) return <>{children}</>;
  const allowed = codes
    ? mode === 'all'
      ? codes.every((c) => can(c))
      : canAny(codes)
    : code
      ? can(code)
      : true;
  return allowed ? <>{children}</> : <>{fallback}</>;
}

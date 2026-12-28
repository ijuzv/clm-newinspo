import { adminFetch } from '../../../lib/admin-fetch.js';

export type AdminUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  avatarUrl: string | null;
  roles: Array<{
    mappingId: string;
    roleId: string;
    code: string;
    name: string;
  }>;
};

export type AdminRole = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isSystemRole: boolean;
  isActive: boolean;
  _count?: { rolePermissions: number; userMappings: number };
};

export type AdminFeature = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  order: number;
  _count?: { modules: number };
};

export type AdminModule = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  order: number;
  pageUrl: string | null;
  feature: { id: string; name: string; code: string } | null;
  _count?: { components: number };
};

export type AdminPermission = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  featureId: string | null;
  featureCode: string | null;
  featureName: string | null;
  featureDescription: string | null;
};

export function fetchUsers(search?: string) {
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  return adminFetch<AdminUser[]>(`/user-management/users${q}`);
}

export function fetchUser(id: string) {
  return adminFetch<AdminUser>(`/user-management/users/${id}`);
}

export function createUser(body: {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  roleIds: string[];
}) {
  return adminFetch<{
    success: boolean;
    message?: string;
    temporaryPassword?: string;
  }>('/user-management/users', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateUser(
  id: string,
  body: {
    firstName?: string;
    lastName?: string;
    phone?: string | null;
    status?: 'active' | 'inactive';
    roleIds?: string[];
  },
) {
  return adminFetch<{ success: boolean }>(`/user-management/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function fetchRoles() {
  return adminFetch<AdminRole[]>('/user-management/roles');
}

export function fetchFeatures() {
  return adminFetch<AdminFeature[]>('/user-management/features');
}

export function fetchModules() {
  return adminFetch<AdminModule[]>('/user-management/modules');
}

export function fetchPermissions() {
  return adminFetch<AdminPermission[]>('/user-management/permissions');
}

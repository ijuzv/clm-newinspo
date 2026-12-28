import { useQuery, useQueryClient } from '@tanstack/react-query';
import { userManagementApi } from './user-management-api.js';
import type { ListParams } from './types.js';

export const umKeys = {
  users: (p: ListParams) => ['um', 'users', p] as const,
  user: (id: string) => ['um', 'user', id] as const,
  userOptions: (p: ListParams) => ['um', 'userOptions', p] as const,
  departments: (p: ListParams) => ['um', 'departments', p] as const,
  roles: (p: ListParams) => ['um', 'roles', p] as const,
  role: (id: string) => ['um', 'role', id] as const,
  features: (p: ListParams) => ['um', 'features', p] as const,
  modules: (p: ListParams) => ['um', 'modules', p] as const,
  permissions: (p: ListParams) => ['um', 'permissions', p] as const,
};

export function useUsersList(params: ListParams) {
  return useQuery({
    queryKey: umKeys.users(params),
    queryFn: () => userManagementApi.users.list(params),
  });
}

export function useUserOptions(params: ListParams = { status: 'active' }) {
  return useQuery({
    queryKey: umKeys.userOptions(params),
    queryFn: () => userManagementApi.users.options(params),
  });
}

export function useUserDetail(id: string) {
  return useQuery({
    queryKey: umKeys.user(id),
    queryFn: () => userManagementApi.users.get(id),
    enabled: Boolean(id),
  });
}

export function useDepartmentsList(params: ListParams) {
  return useQuery({
    queryKey: umKeys.departments(params),
    queryFn: () => userManagementApi.departments.list(params),
  });
}

export function useRolesList(params: ListParams) {
  return useQuery({
    queryKey: umKeys.roles(params),
    queryFn: () => userManagementApi.roles.list(params),
  });
}

export function useRoleDetail(id: string | null) {
  return useQuery({
    queryKey: id ? umKeys.role(id) : ['um', 'role', 'none'],
    queryFn: () => userManagementApi.roles.get(id!),
    enabled: Boolean(id),
  });
}

export function useFeaturesList(params: ListParams) {
  return useQuery({
    queryKey: umKeys.features(params),
    queryFn: () => userManagementApi.features.list(params),
  });
}

export function useModulesList(params: ListParams) {
  return useQuery({
    queryKey: umKeys.modules(params),
    queryFn: () => userManagementApi.modules.list(params),
  });
}

export function usePermissionsList(params: ListParams) {
  return useQuery({
    queryKey: umKeys.permissions(params),
    queryFn: () => userManagementApi.permissions.list(params),
  });
}

export function useAllActivePermissions() {
  return useQuery({
    queryKey: [...umKeys.permissions({ status: 'active' }), 'all'] as const,
    queryFn: () => userManagementApi.permissions.listAllActive(),
  });
}

export function useInvalidateUm() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['um'] });
}

import { clientFetch } from '../../../lib/query.js';
import type {
  ApiErrorBody,
  AssignmentInput,
  CreateUserMutationResponse,
  Department,
  Feature,
  ImportDepartmentItem,
  ImportDepartmentsResult,
  ImportDepartmentsValidateResponse,
  ImportRoleItem,
  ImportRolesResult,
  ImportRolesValidateResponse,
  ImportUserSheetRow,
  ImportUsersResult,
  ImportUsersValidateResponse,
  ListParams,
  Module,
  MutationStatusResponse,
  Paginated,
  Permission,
  RoleDetail,
  RoleListItem,
  UserDetail,
  UserListItem,
  UserOption,
} from './types.js';
import { UserManagementApiError } from './types.js';

function qs(params: ListParams) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
}

async function umFetch<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await clientFetch<T>(path, init);
  } catch (e) {
    if (e instanceof UserManagementApiError) throw e;
    const msg = e instanceof Error ? e.message : 'Request failed';
    try {
      const parsed = JSON.parse(msg) as ApiErrorBody;
      if (parsed.code) {
        throw new UserManagementApiError(parsed.code, parsed.message);
      }
    } catch (inner) {
      if (inner instanceof UserManagementApiError) throw inner;
      /* not json */
    }
    throw e;
  }
}

export const userManagementApi = {
  users: {
    list: (params: ListParams) =>
      umFetch<Paginated<UserListItem>>(`/user-management/users${qs(params)}`),
    options: (params: ListParams = {}) =>
      umFetch<UserOption[]>(`/user-management/users/options${qs(params)}`),
    get: (id: string) => umFetch<UserDetail>(`/user-management/users/${id}`),
    create: (body: {
      firstName: string;
      lastName: string;
      employeeId?: string | null;
      email: string;
      phone: string;
      status?: string;
      primaryManagerId?: string | null;
      secondaryManagerId?: string | null;
      assignments?: AssignmentInput[];
    }) =>
      umFetch<CreateUserMutationResponse>('/user-management/users', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: {
        firstName?: string;
        lastName?: string;
        employeeId?: string | null;
        phone?: string;
        status?: string;
        primaryManagerId?: string | null;
        secondaryManagerId?: string | null;
        assignments?: AssignmentInput[];
      },
    ) =>
      umFetch<MutationStatusResponse>(`/user-management/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    importValidate: (body: { items: ImportUserSheetRow[] }) =>
      umFetch<ImportUsersValidateResponse>(
        '/user-management/users/import/validate',
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      ),
    import: (body: { items: ImportUserSheetRow[] }) =>
      umFetch<ImportUsersResult>('/user-management/users/import', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },
  departments: {
    list: (params: ListParams) =>
      umFetch<Paginated<Department>>(
        `/user-management/departments${qs(params)}`,
      ),
    create: (body: { name: string; description?: string; status?: string }) =>
      umFetch<MutationStatusResponse>('/user-management/departments', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: {
        name?: string;
        description?: string;
        status?: string;
      },
    ) =>
      umFetch<MutationStatusResponse>(`/user-management/departments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    importValidate: (body: { items: ImportDepartmentItem[] }) =>
      umFetch<ImportDepartmentsValidateResponse>(
        '/user-management/departments/import/validate',
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      ),
    import: (body: { items: ImportDepartmentItem[] }) =>
      umFetch<ImportDepartmentsResult>(
        '/user-management/departments/import',
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      ),
  },
  roles: {
    list: (params: ListParams) =>
      umFetch<Paginated<RoleListItem>>(`/user-management/roles${qs(params)}`),
    get: (id: string) => umFetch<RoleDetail>(`/user-management/roles/${id}`),
    create: (body: {
      name: string;
      description?: string;
      status?: string;
      permissionIds?: string[];
    }) =>
      umFetch<MutationStatusResponse>('/user-management/roles', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: {
        name?: string;
        description?: string;
        status?: string;
        permissionIds?: string[];
      },
    ) =>
      umFetch<MutationStatusResponse>(`/user-management/roles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    importValidate: (body: { items: ImportRoleItem[] }) =>
      umFetch<ImportRolesValidateResponse>(
        '/user-management/roles/import/validate',
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      ),
    import: (body: { items: ImportRoleItem[] }) =>
      umFetch<ImportRolesResult>('/user-management/roles/import', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },
  features: {
    list: (params: ListParams) =>
      umFetch<Paginated<Feature>>(`/user-management/features${qs(params)}`),
    create: (body: { name: string; description?: string; status?: string }) =>
      umFetch<MutationStatusResponse>('/user-management/features', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: {
        name?: string;
        description?: string;
        status?: string;
      },
    ) =>
      umFetch<MutationStatusResponse>(`/user-management/features/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
  },
  modules: {
    list: (params: ListParams) =>
      umFetch<Paginated<Module>>(`/user-management/modules${qs(params)}`),
    create: (body: {
      name: string;
      code: string;
      featureId?: string | null;
      description?: string;
      status?: string;
    }) =>
      umFetch<MutationStatusResponse>('/user-management/modules', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: {
        name?: string;
        code?: string;
        featureId?: string | null;
        description?: string;
        status?: string;
      },
    ) =>
      umFetch<MutationStatusResponse>(`/user-management/modules/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
  },
  permissions: {
    list: (params: ListParams) =>
      umFetch<Paginated<Permission>>(
        `/user-management/permissions${qs(params)}`,
      ),
    /** API caps pageSize at 100 — page through until all active page/tab perms are loaded. */
    listAllActive: async (): Promise<Permission[]> => {
      const pageSize = 100;
      const first = await umFetch<Paginated<Permission>>(
        `/user-management/permissions${qs({
          page: 1,
          pageSize,
          status: 'active',
          sortBy: 'order',
          sortOrder: 'asc',
        })}`,
      );
      if (first.total <= first.items.length) return first.items;
      const pages = Math.ceil(first.total / pageSize);
      const rest = await Promise.all(
        Array.from({ length: pages - 1 }, (_, i) =>
          umFetch<Paginated<Permission>>(
            `/user-management/permissions${qs({
              page: i + 2,
              pageSize,
              status: 'active',
              sortBy: 'order',
              sortOrder: 'asc',
            })}`,
          ),
        ),
      );
      return [...first.items, ...rest.flatMap((r) => r.items)];
    },
    create: (body: {
      name: string;
      moduleId: string;
      type: 'page' | 'tab';
      description?: string;
      status?: string;
    }) =>
      umFetch<MutationStatusResponse>('/user-management/permissions', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: {
        name?: string;
        moduleId?: string;
        description?: string;
        status?: string;
      },
    ) =>
      umFetch<MutationStatusResponse>(`/user-management/permissions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
  },
};

export function apiErrorMessage(
  t: (key: string) => string,
  err: unknown,
): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: string }).code)
      : null;
  const serverMessage =
    err instanceof Error
      ? err.message
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message ?? '')
        : '';
  // Prefer API copy for collisions (e.g. "Department already exists.").
  if (code === 'CODE_ALREADY_EXISTS' && serverMessage.trim()) {
    return serverMessage.trim();
  }
  if (
    code &&
    t(`userManagement:errors.${code}`) !== `userManagement:errors.${code}`
  ) {
    return t(`userManagement:errors.${code}`);
  }
  if (serverMessage.trim()) return serverMessage.trim();
  return t('userManagement:errors.saveFailed');
}

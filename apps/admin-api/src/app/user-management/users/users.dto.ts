export type CreateUserDto = {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  roleIds: string[];
};

export type UpdateUserDto = {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  status?: 'active' | 'inactive';
  roleIds?: string[];
};

export type ListUsersQuery = {
  search?: string;
  roleCode?: string;
  status?: 'active' | 'inactive' | 'all';
};

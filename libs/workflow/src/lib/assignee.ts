import type { AssigneeConfig } from './workflow-step-builder.js';

export interface ResolveContext {
  submitterId: string;
  payload: Record<string, unknown>;
}

export interface AssigneeResolver {
  resolveManager(submitterId: string, level: number): Promise<string | null>;
  resolveRole(roleCode: string): Promise<string[]>;
  resolveGroup(groupCode: string): Promise<string[]>;
  resolveDepartmentRole(
    departmentId: string,
    roleCode: string,
  ): Promise<string[]>;
  resolveUser(userId: string): Promise<string | null>;
}

export async function resolveAssignees(
  resolver: AssigneeResolver,
  assignee: AssigneeConfig,
  ctx: ResolveContext,
): Promise<string[]> {
  switch (assignee.type) {
    case 'user': {
      if (!assignee.userId) return [];
      const id = await resolver.resolveUser(assignee.userId);
      return id ? [id] : [];
    }
    case 'manager': {
      const id = await resolver.resolveManager(
        ctx.submitterId,
        assignee.hierarchyLevel ?? 1,
      );
      return id ? [id] : [];
    }
    case 'role':
      return assignee.roleCode ? resolver.resolveRole(assignee.roleCode) : [];
    case 'group':
      return assignee.groupCode
        ? resolver.resolveGroup(assignee.groupCode)
        : [];
    case 'department_role': {
      const deptId =
        assignee.departmentSource === 'submitter'
          ? String(ctx.payload.submitterDepartmentId ?? '')
          : (assignee.departmentId ?? '');
      if (!deptId || !assignee.roleCode) return [];
      return resolver.resolveDepartmentRole(deptId, assignee.roleCode);
    }
    case 'form_field': {
      const fieldId = assignee.fieldId ?? '';
      const userId = String(ctx.payload[fieldId] ?? '');
      if (!userId) return [];
      const id = await resolver.resolveUser(userId);
      return id ? [id] : [];
    }
    default:
      return [];
  }
}

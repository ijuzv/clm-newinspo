import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import {
  ROLE_CODES,
  roleDropdownExcludedCodes,
  SELECTABLE_DEPARTMENT,
} from '../common/constants.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { DropdownOptionDto } from './dto/index.js';

function fullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim();
}

/** External / vendor / admin accounts — omit from user pickers. */
function excludeVendorUsers(): Prisma.UserProfileWhereInput {
  return {
    userAccountType: { not: 'external' },
    NOT: {
      userMappings: {
        some: {
          role: { code: { in: [ROLE_CODES.VENDOR, ROLE_CODES.ADMIN] } },
        },
      },
    },
  };
}

/**
 * Lightweight dropdown lists for users, departments, vendors, form types, and templates.
 *
 * Each endpoint returns `{ id, label, value }[]` for select/combobox UIs.
 */
@Injectable()
export class DropDownService {
  constructor(private readonly db: PrismaService) {}

  /**
   * Active internal users: label = full name, value = employeeId.
   * Used for delegation and other internal-only user pickers.
   */
  async listInternalUsers(): Promise<DropdownOptionDto[]> {
    const rows = await this.db.userProfile.findMany({
      where: { isActive: true, ...excludeVendorUsers() },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeId: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = fullName(row.firstName, row.lastName);
      item.value = row.employeeId ?? '';
      return item;
    });
  }

  /**
   * Active internal users (excludes external, vendor, and admin accounts).
   * label = full name, value = employeeId.
   */
  async listUsers(): Promise<DropdownOptionDto[]> {
    const rows = await this.db.userProfile.findMany({
      where: { isActive: true, ...excludeVendorUsers() },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeId: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = fullName(row.firstName, row.lastName);
      item.value = row.employeeId ?? '';
      return item;
    });
  }

  /**
   * Active users with `view_contract_approve_list_tab` (via role → component permission).
   * Used for workflow delegation delegate picker.
   */
  async userListWithApprovedPermission(): Promise<DropdownOptionDto[]> {
    const component = await this.db.component.findFirst({
      where: {
        code: PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
        isActive: true,
      },
      select: { id: true },
    });
    if (!component) return [];

    const rolePermissions = await this.db.rolePermission.findMany({
      where: { componentId: component.id, isActive: true },
      select: { roleId: true },
      distinct: ['roleId'],
    });
    const roleIds = rolePermissions.map((row) => row.roleId);
    if (!roleIds.length) return [];

    const mappings = await this.db.userMapping.findMany({
      where: { roleId: { in: roleIds }, isActive: true },
      select: { userId: true },
      distinct: ['userId'],
    });
    const userIds = mappings.map((row) => row.userId);
    if (!userIds.length) return [];

    const rows = await this.db.userProfile.findMany({
      where: {
        id: { in: userIds },
        isActive: true,
        ...excludeVendorUsers(),
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeId: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = fullName(row.firstName, row.lastName);
      item.value = '';
      return item;
    });
  }

  /**
   * Active departments offered as options. System departments are omitted.
   */
  async listDepartments(): Promise<DropdownOptionDto[]> {
    const rows = await this.db.department.findMany({
      where: { isActive: true, ...SELECTABLE_DEPARTMENT },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.name;
      item.value = row.code;
      return item;
    });
  }

  /**
   * Active vendors (organisations): label = organisationName, value = organisationCode.
   */
  async listVendors(rfpCategoryId?: string): Promise<DropdownOptionDto[]> {
    if (
      rfpCategoryId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        rfpCategoryId,
      )
    ) {
      throw new BadRequestException('Invalid RFP category ID');
    }
    const rows = await this.db.organisations.findMany({
      where: { isActive: true },
      orderBy: { organisationName: 'asc' },
      select: {
        id: true,
        organisationName: true,
        organisationCode: true,
        verified: true,
        ...(rfpCategoryId
          ? {
              organisationCategory: {
                where: { rfpCategoryId, isActive: true },
                select: { id: true },
              },
            }
          : {}),
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.organisationName;
      item.value = row.organisationCode;
      item.verified = row.verified === 'Approved';
      if (rfpCategoryId)
        item.preferred = Boolean(row.organisationCategory?.length);
      return item;
    });
  }

  async listRfpCategories(): Promise<DropdownOptionDto[]> {
    const rows = await this.db.rfpCategoryOption.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    });
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      value: row.code,
    }));
  }

  /**
   * Active roles: label = name, value = code.
   * Hidden system roles (admin, vendor, etc.) are omitted.
   * Pass `scope=workflow` to include reporting_manager for workflow builders.
   */
  async listRoles(scope?: string): Promise<DropdownOptionDto[]> {
    const rows = await this.db.role.findMany({
      where: {
        isActive: true,
        code: { notIn: [...roleDropdownExcludedCodes(scope)] },
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.name;
      item.value = row.code;
      return item;
    });
  }

  /**
   * Active form types: label = name, value = code.
   */
  async listFormTypes(): Promise<DropdownOptionDto[]> {
    const rows = await this.db.formType.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.name;
      item.value = row.code;
      return item;
    });
  }

  /**
   * Active form templates (questionnaire, contract) for a form type code.
   *
   * Looks up `formTypes` by `form_type` code, then lists active
   * `formTemplates` for that type. label = title, value = formCode.
   */
  async listTemplates(
    formType: string,
    status?: string,
  ): Promise<DropdownOptionDto[]> {
    const code = formType?.trim();
    if (!code) {
      return [];
    }

    const dbStatus = status === 'submitted' ? 'submitted' : 'published';

    const formTypeRow = await this.db.formType.findFirst({
      where: { code, isActive: true },
      select: { id: true },
    });

    if (!formTypeRow) {
      return [];
    }

    const rows = await this.db.formTemplate.findMany({
      where: {
        formTypeId: formTypeRow.id,
        isActive: true,
        status: dbStatus,
      },
      orderBy: { title: 'asc' },
      select: {
        id: true,
        title: true,
        formCode: true,
      },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.title;
      item.value = row.formCode;
      return item;
    });
  }

  /**
   * Active countries: label = name, value = id (org FKs use UUIDs).
   */
  async listCountries(): Promise<DropdownOptionDto[]> {
    const rows = await this.db.countries.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.name;
      item.value = row.id;
      return item;
    });
  }

  /**
   * Active states for a country: label = name, value = id.
   */
  async listStates(countryId: string): Promise<DropdownOptionDto[]> {
    const id = countryId?.trim();
    if (!id) return [];

    const rows = await this.db.states.findMany({
      where: { countryId: id, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.name;
      item.value = row.id;
      return item;
    });
  }

  /**
   * Active cities for a state: label = name, value = id.
   * Optional country_id further scopes when provided.
   */
  async listCities(
    stateId: string,
    countryId?: string,
  ): Promise<DropdownOptionDto[]> {
    const sid = stateId?.trim();
    if (!sid) return [];

    const rows = await this.db.cities.findMany({
      where: {
        stateId: sid,
        isActive: true,
        ...(countryId?.trim() ? { countryId: countryId.trim() } : {}),
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });

    return rows.map((row) => {
      const item = new DropdownOptionDto();
      item.id = row.id;
      item.label = row.name;
      item.value = row.id;
      return item;
    });
  }
}

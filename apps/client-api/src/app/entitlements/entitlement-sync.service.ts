import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';

/** Addon codes live in userAccess.components — not modules. Ask AI is module ask_ai. */
const ADDON_COMPONENT_CODES = new Set(['add_on_ai_summary']);
const ALWAYS_OFF_MODULES = new Set(['ai_dashboard']);

export type CodeToggle = { code: string; enabled: boolean };

export type EntitlementSyncPayload = {
  mode: 'full' | 'delta' | 'tenant';
  tenant: {
    displayId: string;
    name: string;
    email: string;
    slug: string;
    domain?: string | null;
    logoId?: string | null;
    regionCode?: string | null;
    userSeats: number;
    blobStorageGb: number;
    status: string;
    isActive?: boolean;
    description?: string | null;
    businessUseCase?: string | null;
    expectedUserCount?: number | null;
    termsAcceptedAt?: string | null;
    rejectionReason?: string | null;
  };
  features?: CodeToggle[];
  modules?: CodeToggle[];
  /** Toggle userAccess.components + rolePermissions for these codes. */
  addons?: CodeToggle[];
};

function isAddonComponentCode(code: string) {
  return ADDON_COMPONENT_CODES.has(code) || code.startsWith('add_on_');
}

@Injectable()
export class EntitlementSyncService {
  constructor(private readonly db: PrismaService) {}

  async apply(payload: EntitlementSyncPayload) {
    const mode = payload.mode ?? 'full';
    await this.upsertTenant(payload.tenant);

    if (mode === 'tenant') {
      return { ok: true as const, mode, tenantSlug: payload.tenant.slug };
    }

    const adminRole = await this.findAdminRole();

    if (mode === 'delta') {
      await this.applyFeatureToggles(payload.features ?? []);
      await this.applyModuleToggles(payload.modules ?? [], adminRole?.id);
      await this.applyAddonToggles(payload.addons ?? [], adminRole?.id);
      return {
        ok: true as const,
        mode,
        tenantSlug: payload.tenant.slug,
        features: payload.features ?? [],
        modules: payload.modules ?? [],
        addons: payload.addons ?? [],
      };
    }

    // full — desired enabled sets; everything else off
    const featureOn = new Set(
      (payload.features ?? []).filter((f) => f.enabled).map((f) => f.code),
    );
    const moduleOn = new Set(
      (payload.modules ?? []).filter((m) => m.enabled).map((m) => m.code),
    );
    const addonOn = new Set(
      (payload.addons ?? []).filter((a) => a.enabled).map((a) => a.code),
    );

    const allModules = await this.db.module.findMany({
      select: { id: true, code: true, isActive: true },
    });
    for (const m of allModules) {
      if (ALWAYS_OFF_MODULES.has(m.code)) {
        await this.setModuleActive(m.id, m.isActive, false);
        if (adminRole) {
          await this.setModuleMappedActive(adminRole.id, m.id, false);
        }
        continue;
      }
      const should = moduleOn.has(m.code);
      await this.setModuleActive(m.id, m.isActive, should);
      if (adminRole) {
        await this.setModuleMappedActive(adminRole.id, m.id, should);
      }
    }

    const features = await this.db.feature.findMany({
      select: { id: true, code: true, isActive: true },
    });
    for (const f of features) {
      const should = featureOn.has(f.code);
      if (f.isActive !== should) {
        await this.db.feature.update({
          where: { id: f.id },
          data: { isActive: should },
        });
      }
    }

    // Addons: component + rolePermission only (never module rows)
    const addonComponents = await this.db.component.findMany({
      where: { code: { in: [...ADDON_COMPONENT_CODES] } },
    });
    for (const c of addonComponents) {
      await this.setAddonActive(adminRole?.id, c, addonOn.has(c.code));
    }

    return {
      ok: true as const,
      mode,
      tenantSlug: payload.tenant.slug,
      features: [...featureOn],
      modules: [...moduleOn],
      addons: [...addonOn],
    };
  }

  private async upsertTenant(t: EntitlementSyncPayload['tenant']) {
    const termsAcceptedAt = t.termsAcceptedAt
      ? new Date(t.termsAcceptedAt)
      : null;
    const tenantData = {
      displayId: t.displayId,
      name: t.name,
      email: t.email,
      domain: t.domain ?? null,
      logoId: t.logoId ?? null,
      regionCode: t.regionCode ?? null,
      userSeats: t.userSeats,
      blobStorageGb: t.blobStorageGb,
      status: t.status,
      isActive: t.isActive ?? true,
      description: t.description ?? null,
      businessUseCase: t.businessUseCase ?? null,
      expectedUserCount: t.expectedUserCount ?? null,
      termsAcceptedAt,
      rejectionReason: t.rejectionReason ?? null,
    };
    await this.db.tenant.upsert({
      where: { slug: t.slug },
      create: { slug: t.slug, ...tenantData },
      update: tenantData,
    });
  }

  private async findAdminRole() {
    return this.db.role.findFirst({
      where: {
        code: { in: ['admin', 'tenant_admin', 'super_admin'] },
        isActive: true,
      },
    });
  }

  private async applyFeatureToggles(toggles: CodeToggle[]) {
    if (!toggles.length) return;
    const features = await this.db.feature.findMany({
      where: { code: { in: toggles.map((t) => t.code) } },
      select: { id: true, code: true, isActive: true },
    });
    const byCode = new Map(features.map((f) => [f.code, f]));
    for (const t of toggles) {
      const f = byCode.get(t.code);
      if (!f || f.isActive === t.enabled) continue;
      await this.db.feature.update({
        where: { id: f.id },
        data: { isActive: t.enabled },
      });
    }
  }

  private async applyModuleToggles(
    toggles: CodeToggle[],
    adminRoleId: string | undefined,
  ) {
    if (!toggles.length) return;
    const modules = await this.db.module.findMany({
      where: { code: { in: toggles.map((t) => t.code) } },
      select: { id: true, code: true, isActive: true },
    });
    const byCode = new Map(modules.map((m) => [m.code, m]));
    for (const t of toggles) {
      if (ALWAYS_OFF_MODULES.has(t.code)) continue;
      const m = byCode.get(t.code);
      if (!m) continue;
      await this.setModuleActive(m.id, m.isActive, t.enabled);
      if (adminRoleId) {
        await this.setModuleMappedActive(adminRoleId, m.id, t.enabled);
      }
    }
  }

  private async applyAddonToggles(
    toggles: CodeToggle[],
    adminRoleId: string | undefined,
  ) {
    if (!toggles.length) return;
    const components = await this.db.component.findMany({
      where: { code: { in: toggles.map((t) => t.code) } },
    });
    const byCode = new Map(components.map((c) => [c.code, c]));
    for (const t of toggles) {
      const c = byCode.get(t.code);
      if (!c) continue;
      await this.setAddonActive(adminRoleId, c, t.enabled);
    }
  }

  private async setModuleActive(
    id: string,
    current: boolean,
    should: boolean,
  ) {
    if (current === should) return;
    await this.db.module.update({
      where: { id },
      data: { isActive: should },
    });
  }

  /**
   * Module on → activate mapped components + rolePermissions (skip add_on_*).
   * Module off → deactivate those same rows.
   */
  private async setModuleMappedActive(
    roleId: string,
    moduleId: string,
    enabled: boolean,
  ) {
    const components = await this.db.component.findMany({
      where: { moduleId },
      select: { id: true, code: true, isActive: true },
    });
    for (const c of components) {
      if (isAddonComponentCode(c.code)) continue;

      if (c.isActive !== enabled) {
        await this.db.component.update({
          where: { id: c.id },
          data: { isActive: enabled },
        });
      }

      const existing = await this.db.rolePermission.findFirst({
        where: { roleId, moduleId, componentId: c.id },
      });
      if (!existing) {
        if (!enabled) continue;
        await this.db.rolePermission.create({
          data: {
            roleId,
            moduleId,
            componentId: c.id,
            isActive: true,
          },
        });
        continue;
      }
      if (existing.isActive !== enabled) {
        await this.db.rolePermission.update({
          where: { id: existing.id },
          data: { isActive: enabled },
        });
      }
    }
  }

  /**
   * Addon: flip userAccess.components.isActive + admin rolePermission only.
   * Does not touch module rows.
   */
  private async setAddonActive(
    roleId: string | undefined,
    component: { id: string; moduleId: string; code: string; isActive?: boolean },
    enabled: boolean,
  ) {
    const current = await this.db.component.findUnique({
      where: { id: component.id },
      select: { isActive: true },
    });
    if (current && current.isActive !== enabled) {
      await this.db.component.update({
        where: { id: component.id },
        data: { isActive: enabled },
      });
    }

    if (!roleId) return;

    const existing = await this.db.rolePermission.findFirst({
      where: {
        roleId,
        moduleId: component.moduleId,
        componentId: component.id,
      },
    });
    if (!existing) {
      if (!enabled) return;
      await this.db.rolePermission.create({
        data: {
          roleId,
          moduleId: component.moduleId,
          componentId: component.id,
          isActive: true,
        },
      });
      return;
    }
    if (existing.isActive !== enabled) {
      await this.db.rolePermission.update({
        where: { id: existing.id },
        data: { isActive: enabled },
      });
    }
  }
}

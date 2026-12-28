/**
 * Smoke checklist for entitlements redesign (manual / CI later).
 *
 * 1. Flyway admin V16 + client V147 applied; prisma generate both DBs.
 * 2. Create tenant (no plan/slug) → draft with auto slug.
 * 3. Invite → guest opens /workspace/onboarding → form when invited.
 * 4. Submit → pending_review → Super Admin selects features/modules/addons → approve
 *    (saves entitlements + entitlementsPendingSync=true; no client sync).
 * 5. PUT /tenants/:id → tenant-only sync to master.tenants.
 * 6. PUT /tenants/:id/entitlements → admin DB only; sets entitlementsPendingSync=true.
 * 7. POST /tenants/:id/sync-features → client DB (full when provisioned, entitlements+rolePermissions when active);
 *    clears entitlementsPendingSync on success.
 * 8. Activate (provisioned + pending false) → sync + status active; blocked when pending true.
 * 9. Client user create blocks when active internal count >= master.tenants.userSeats.
 */
export const ENTITLEMENTS_SMOKE = true;

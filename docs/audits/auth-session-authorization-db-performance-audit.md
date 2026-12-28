# Authentication, Session Handling, Authorization & Database Query Performance Audit

**Scope:** CLM monorepo (`apps/client-api`, `apps/admin-api`, `apps/client-web`, `apps/admin-web`, `libs/auth`, Prisma/Flyway schemas)  
**Mode:** Read-only (no application, config, or infrastructure changes)  
**Date:** 2026-10-12  
**Stack evidence:** Better Auth `^1.6.20`, `@thallesp/nestjs-better-auth` `^2.6.1`, NestJS, Prisma + `pg` pools, TanStack Router / React Query, Zustand (client-web)

---

## 1. Executive Summary

### Main sources of repeated work

1. **Within a single authenticated API request:** Better Auth validates the session (DB), then `PermissionsGuard` resolves profile + permissions, then many controllers/services call `resolveActorProfileId` and/or `ActorPermissionsService.resolveForProfile` again. There is **no request-scoped memoization**.
2. **Across frontend navigations:** Every protected route transition calls `authClient.getSession()` with **no shared in-flight promise or React Query cache**. Client-web also **always refetches** `GET /profile` on AppShell mount even when Zustand already has `status: 'ready'`.
3. **Permission graph cost for admins:** `resolveForProfile` loads **all active components** when the actor has an admin/super-admin role — repeated whenever the guard and handler both resolve permissions.

### Most important findings

| ID | Priority | One-line |
|----|----------|----------|
| AUTH-001 | P0 | Guard + handler both resolve profile and permissions on the same request |
| AUTH-002 | P0 | No request-scoped actor/permission cache (CLS / AsyncLocalStorage absent) |
| AUTH-005 | P1 | Client `resolveActorProfileId` **auto-creates** profiles on miss (read/audit paths) |
| AUTH-003 / AUTH-016 | P1 | Frontend `getSession()` per navigation; `useSession` unused; no dedupe |
| AUTH-004 | P1 | Client-web `load()` always hits `GET /profile` when not already `loading` |
| AUTH-010 | P1 | Permission route guards no-op while profile `idle`/`loading` (correctness risk) |
| AUTH-007 | P1 | Admin path in `resolveForProfile` fetches entire component catalog |
| AUTH-006 | P1 | Admin `listTenants` does mapping + permissions up to three times |
| AUTH-009 | P2 | Separate `pg` pools (Better Auth, Prisma, `ensureUserProfile`) with `max: 10` each |

### Expected performance benefits (estimates — not measured)

- **Request-scoped memoization** of profile ID + permissions: typically **halves** authz-related DB round-trips on `@RequirePermission` routes that re-resolve in the handler (*estimate: 2–6 fewer queries per such request*).
- **Frontend session dedupe / longer client cache of get-session:** reduces API Gateway → Lambda → `auth.session` traffic on every SPA navigation (*estimate: one fewer auth round-trip per in-app route change*).
- **Skip redundant `GET /profile` when already ready:** reduces shell load cost on client-web remounts and `/` redirect chains.
- **Do not expect** large gains from Redis until Phase 1–2 remove duplicate work; Redis is **not** justified by current evidence alone.

### Security risks to avoid

- Do **not** skip Better Auth server-side session validation to save DB reads.
- Do **not** trust frontend Zustand/persisted permissions as authorization.
- Do **not** cache permissions across users/tenants without key isolation and invalidation.
- Stop treating **profile auto-create on every miss** as a normal read-path side effect (AUTH-005).
- Keep fail-**closed** for API `@RequirePermission`; fix frontend guards so they do not fail-open while loading.

---

## 2. Architecture and Request Flow

### 2.1 Identity model (actual)

| Layer | Client (tenant) | Admin (global) |
|-------|-----------------|----------------|
| Auth DB | PostgreSQL schema `auth` (`user`, `session`, `account`, …) via Better Auth `pg` Pool | Same shape on admin DB |
| App profile | `userAccess.userProfiles` keyed by **email** (`@unique`) | `adminAccess.userProfiles` keyed by **email** (`@unique`) |
| Mapping | `userMappings` (user + department + role) | `userMappings` (user + role; no department) |
| Permissions | `rolePermissions` → `components.code` | Same pattern; admin role = `SUPER_ADMIN` |
| Session ↔ profile | **Email join only** — `auth.user.id` is not the profile UUID | Same |

Better Auth versions and wiring:

- `libs/auth/package.json` — `better-auth` `^1.6.20`
- `libs/auth/src/lib/create-auth.ts` — Pool `max: 10`, `search_path=auth`, optional `beforeCreateAuthUser`, optional `blockInactiveProfiles`
- Client: `apps/client-api/src/auth.ts` — Auth0 + `ensureUserProfile` before auth user create
- Admin: `apps/admin-api/src/auth.ts` — `blockInactiveProfiles: true` (extra SQL on **session create**, not every request)
- Nest: `AuthModule.forRoot({ auth })` in both `app.module.ts` files; global Better Auth guard attaches `request.session`
- Client-only middleware: `bearerToSessionCookie` (`apps/client-api/src/app/app.module.ts` L85–87)

Auth tables (Flyway): `libs/client-database/flyway/sql/V4__auth_tables.sql` — `auth.session.token` UNIQUE, `session_userId_idx`.

### 2.2 Client authenticated read (representative)

**Example:** `GET /api/contract-management/repository`  
Files: `repository.controller.ts`, `permissions.guard.ts`, `actor.ts`, `actor-permissions.service.ts`

```mermaid
sequenceDiagram
  participant SPA as client-web
  participant GW as API Gateway / Lambda
  participant BA as Better Auth guard
  participant AuthDB as auth.session / auth.user
  participant Guard as PermissionsGuard
  participant Ctrl as RepositoryController
  participant AppDB as userAccess / Prisma

  SPA->>GW: GET /api/... + session cookie
  Note over SPA: Also: beforeLoad getSession → GET /api/auth/get-session
  GW->>BA: Validate session
  BA->>AuthDB: Lookup session by token
  BA->>Guard: request.session attached
  Guard->>AppDB: userProfile.findUnique(email)
  Guard->>AppDB: userMapping + rolePermission (or all components if admin)
  Guard->>Ctrl: canActivate true
  Ctrl->>AppDB: resolveActorProfileId again
  Ctrl->>AppDB: resolveForProfile again
  Ctrl->>AppDB: repository.findAll(...)
```

### 2.3 Admin authenticated read (representative)

**Example:** `GET /api/clients/tenants`  
Files: `clients.controller.ts` L42–78, `permissions.guard.ts`, `clients.service.ts` `actorRoleFlags` / `getActorPermissionCodes`

```mermaid
sequenceDiagram
  participant SPA as admin-web
  participant BA as Better Auth guard
  participant Guard as PermissionsGuard
  participant Ctrl as ClientsController
  participant Svc as ClientsService

  SPA->>BA: Cookie session (get-session on navigation + API)
  BA->>Guard: session.user.email
  Guard->>Guard: resolveActorProfileId + resolveForProfile
  Ctrl->>Ctrl: resolveActorProfileId again
  Ctrl->>Svc: actorRoleFlags (userMapping again)
  alt not admin
    Ctrl->>Svc: getActorPermissionCodes → resolveForProfile again
  end
```

### 2.4 Frontend session + permission load

```mermaid
sequenceDiagram
  participant R as TanStack Router
  participant Auth as authClient.getSession
  participant Shell as AppShell / beforeLoad
  participant API as GET /profile
  participant Z as Zustand / module store

  R->>Auth: protected beforeLoad (every navigation)
  Auth-->>R: session context
  alt client-web
    Shell->>Z: load() on mount
    Z->>API: always fetch when not loading
  else admin-web
    R->>Z: await loadProfile() in protected beforeLoad
    Note over Z: skips if status already ready
  end
  R->>Z: createPermissionBeforeLoad (sync)
  Note over R,Z: client: idle/loading → allow through
```

---

## 3. Findings and Evidence

### AUTH-001 — Guard and handler both resolve profile + permissions

| Field | Detail |
|-------|--------|
| **Priority** | P0 |
| **Category** | Authorization / profile resolution |
| **File and location** | `apps/client-api/src/app/common/permissions.guard.ts` L37–39; `apps/client-api/src/app/contract-management/repository/repository.controller.ts` L34–41, L104–113; `apps/client-api/src/app/dashboard/dashboard.controller.ts` L40–43 + `dashboard.service.ts` L220–222; `apps/admin-api/src/app/common/permissions.guard.ts` L34–36 |
| **Current behavior** | When `@RequirePermission` is present, the guard loads profile ID and full permission set. Controllers/services that need `actorId` or finer permission checks call the same functions again. |
| **Repeated work** | Per request: 2× `userProfile` lookup + 2× `userMapping` + 2× `rolePermission` (or 2× full `component.findMany` for admins). |
| **Root cause** | Guard result is discarded; no shared request context. Handlers need `actorId`/`permissions` and re-query. |
| **Evidence** | Repository `findAll`: class `@UseGuards(PermissionsGuard)` L25, `@RequirePermission` L34, then L39–41 re-resolve. Dashboard summary: guard on controller + service L220–222. |
| **Recommended fix** | Attach `{ profileId, permissions, isAdmin }` to `request` in the guard (or request-scoped provider / CLS). Handlers read from context; remove duplicate calls. Optionally inject a thin `ActorContext` helper. |
| **Security impact** | Low if context is server-derived only from `request.session`. Never accept client-supplied profile IDs. |
| **Expected benefit** | *Estimate:* ~50% reduction in authz DB round-trips on duplicated routes. |
| **Effort** | Medium (many call sites, but shared helper is small) |
| **Validation** | Prisma query logging / `$extends` counter on one repository request before/after; assert single profile + single permission graph query. |

### AUTH-002 — No request-scoped memoization for actor or permissions

| Field | Detail |
|-------|--------|
| **Priority** | P0 |
| **Category** | Authorization / profile resolution |
| **File and location** | Workspace search: no `nestjs-cls` / actor CLS; only `apps/client-api/src/app/ai/ask-ai-trace.ts` uses `AsyncLocalStorage` for AI traces |
| **Current behavior** | Every `resolveActorProfileId` / `resolveForProfile` hits Postgres independently. |
| **Repeated work** | Nested service calls multiply cost (notification templates, RFP cancel, AI, form-submissions). |
| **Root cause** | Functions are pure DB helpers with no cache layer. |
| **Evidence** | ~74 `await resolveActorProfileId` sites in client-api; ~29 `resolveForProfile` awaits; guard always adds one more pair on decorated routes. |
| **Recommended fix** | Request-scoped memoization keyed by `session.user.id` or email (Map on request, or Nest `REQUEST` scope service). Prefer this over Redis. |
| **Security impact** | Safe within one request; must not leak across requests. |
| **Expected benefit** | Collapses N resolutions in deep call chains to 1. |
| **Effort** | Low–medium |
| **Validation** | Unit test: two calls in one request → one Prisma spy invocation. |

### AUTH-003 — Frontend `getSession()` on every protected navigation

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Session / frontend / gateway |
| **File and location** | `apps/client-web/src/lib/auth-session.ts` L9–16; `apps/client-web/src/router.tsx` L313–314; `apps/admin-web/src/lib/auth-session.ts` L8–15; `apps/admin-web/src/router.tsx` L149 |
| **Current behavior** | `getSession()` always calls `authClient.getSession()` (network to `/api/auth/get-session`). Protected parent `beforeLoad` runs on each matched navigation. |
| **Repeated work** | 1 get-session per SPA navigation; 2+ when `/` redirects to first nav item or auth→app chains. |
| **Root cause** | No shared promise, no `authClient.useSession()`, no React Query session key. `requireSession`/`ensureSession` exist but are unused. |
| **Evidence** | Grep: `useSession` unused in both webs; only `getSession` imported in routers. |
| **Recommended fix** | Deduplicate in-flight get-session; optionally use Better Auth `useSession` or a React Query `['session']` with modest `staleTime` (e.g. 30–60s) **for UX only**; still send cookies on API calls so Nest validates authoritatively. |
| **Security impact** | Client cache must not replace API auth. On logout/signOut, clear cache and force network check. |
| **Expected benefit** | Fewer Lambda + `auth.session` reads under heavy SPA usage (*estimate*). |
| **Effort** | Low |
| **Validation** | Network panel: navigate between two protected routes → one or zero extra get-session depending on staleTime. |

### AUTH-004 — Client-web profile `load()` always refetches when not `loading`

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Frontend |
| **File and location** | `apps/client-web/src/lib/profile/store.ts` L82–89; `apps/client-web/src/components/app-shell.tsx` L222–224 |
| **Current behavior** | If status is `ready` (including rehydrated persist), `load()` still calls `fetchProfile()`. Only skips when `loading`. Admin store skips when already `ready`. |
| **Repeated work** | Extra `GET /profile` on every AppShell mount; `/` landing redirect can cause another shell cycle; StrictMode may double-fetch in dev. |
| **Root cause** | Asymmetric skip logic vs admin-web. |
| **Evidence** | Contrast admin `store.ts` (skips if ready) — confirmed by frontend exploration. |
| **Recommended fix** | Match admin: skip network if `ready` unless `force: true`; use force after role/permission mutations. |
| **Security impact** | Stale ACL until force-refresh — mitigate with short max-age or invalidate on UM mutations (already partially done via `load()` call sites). |
| **Expected benefit** | One fewer heavy profile rebuild per navigation remount. |
| **Effort** | Low |
| **Validation** | Persist ready state, remount shell → no profile request until force. |

### AUTH-005 — Client `resolveActorProfileId` auto-creates profile on miss

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Profile resolution / security |
| **File and location** | `apps/client-api/src/app/user-management/common/actor.ts` L13–56 |
| **Current behavior** | `findUnique({ email })`; if missing, **creates** stub profile + update for `createdBy`/`updatedBy`. |
| **Repeated work** | Write path on accidental miss; also duplicates `ensureUserProfile` intent (`apps/client-api/src/lib/ensure-user-profile.ts`, signup-only). |
| **Root cause** | Resolution helper doubles as provisioning. |
| **Evidence** | Admin resolver (`admin-api/.../actor.ts` L14–24) correctly **throws** if missing. Client creates. |
| **Recommended fix** | Split `ensureUserProfile` (explicit provision) from `resolveActorProfileId` (read-only). On miss for normal API: 403/404. Keep create only in signup/OAuth hooks. |
| **Security impact** | High if unauthenticated-ish sessions or unexpected emails could create profiles; medium for accidental stubs and audit noise. |
| **Expected benefit** | Removes surprise writes from hot read paths. |
| **Effort** | Medium (call-site audit for intentional create) |
| **Validation** | Integration test: unknown email on guarded route → no INSERT into `userProfiles`. |

### AUTH-006 — Admin `listTenants` triple mapping / permission work

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Authorization |
| **File and location** | `apps/admin-api/src/app/clients/clients.controller.ts` L42–78; `clients.service.ts` L1195–1213 |
| **Current behavior** | Guard: profile + `resolveForProfile`. Handler: `resolveActorProfileId` + `actorRoleFlags` (another `userMapping.findMany`) + optionally `getActorPermissionCodes` → `resolveForProfile` again. |
| **Repeated work** | Up to 3 mapping/permission passes per list. |
| **Root cause** | Tab-level checks reimplemented in controller after guard already enforced any-of permissions. |
| **Recommended fix** | Use guard result for coarse gate; for tab split, either require specific permission in decorator per route, or reuse memoized permissions (no third query). |
| **Security impact** | None if logic preserved; ensure registration-review still requires `VIEW_REGISTRATIONS`. |
| **Expected benefit** | *Estimate:* 2–4 fewer queries per tenants list. |
| **Effort** | Low–medium |
| **Validation** | Query count on `GET /clients/tenants`. |

### AUTH-007 — Admin actors load entire component catalog

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Authorization / database |
| **File and location** | `apps/client-api/src/app/common/actor-permissions.service.ts` L24–33; `apps/admin-api/src/app/common/actor-permissions.service.ts` L23–31 |
| **Current behavior** | If admin/super-admin role present, `component.findMany({ where: { isActive: true } })` returns all codes. |
| **Repeated work** | Full table scan-ish read every resolve; doubled under AUTH-001. |
| **Root cause** | Convenience for “admin has everything” implemented as materializing all codes. |
| **Recommended fix** | For guards: short-circuit with `isAdmin: true` without loading all codes when only boolean allow is needed. Materialize full list only for `GET /profile` / UI. Or return sentinel `['*']` with careful `includes` helpers. |
| **Security impact** | Must update all `permissions.includes(code)` call sites if sentinel used; safer: keep codes for profile API only. |
| **Expected benefit** | Large for admin-heavy tenants (*estimate*). |
| **Effort** | Medium |
| **Validation** | Admin session guarded request → no `component.findMany` in guard path. |

### AUTH-008 — `GET /profile` rebuilds permissions independently of `ActorPermissionsService`

| Field | Detail |
|-------|--------|
| **Priority** | P2 |
| **Category** | Database / frontend |
| **File and location** | `apps/client-api/src/app/profile/profile.service.ts` L191–280; admin `profile.service.ts` L102+ |
| **Current behavior** | Heavy `findFirst` with nested includes, then rolePermission graph with modules/features for navigation; avatar + platform settings. Parallel implementation to `ActorPermissionsService`. |
| **Repeated work** | On app load: get-session + profile (similar joins to what each API will redo). Not double within one request unless profile endpoint also uses PermissionsGuard (typically session-only). |
| **Root cause** | Profile DTO needs navigation metadata; guard needs codes only — two shapes, two query trees. |
| **Recommended fix** | Acceptable duplication for shell bootstrap. Optionally share a core “roleIds + permission codes” query used by both. Do not Redis-cache profile without invalidation. |
| **Security impact** | Low |
| **Expected benefit** | Modest if shared core query; larger if AUTH-004 reduces call frequency. |
| **Effort** | Medium |
| **Validation** | Compare SQL for profile vs `resolveForProfile` after consolidation. |

### AUTH-009 — Multiple `pg` connection pools per process

| Field | Detail |
|-------|--------|
| **Priority** | P2 |
| **Category** | Database / gateway |
| **File and location** | `libs/auth/src/lib/create-auth.ts` L81–87 (`max: 10`); `libs/client-database/src/lib/prisma.service.ts` L15–20 (`max: 10`); `apps/client-api/src/lib/ensure-user-profile.ts` L4–12 (`max: 5`); admin Prisma similar |
| **Current behavior** | Lambda/process can open Auth + Prisma (+ ensure) pools independently. |
| **Repeated work** | Connection pressure under concurrency, not duplicate queries per se. |
| **Root cause** | Separate adapters (Better Auth wants `pg`; Prisma uses adapter-pg). |
| **Recommended fix** | Monitor Aurora `max_connections` and Lambda concurrency. Consider sharing one pool where possible; tune `max` downward per Lambda. **Requires production metrics** before changing. |
| **Security impact** | None |
| **Expected benefit** | Fewer connection errors / pool waits under load. |
| **Effort** | Medium–high (infra + careful sharing) |
| **Validation** | CloudWatch: DB connections, Lambda concurrency, Prisma/pg wait timeouts. |

### AUTH-010 — Client-web permission guards allow through while profile loading

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Frontend / authorization |
| **File and location** | `apps/client-web/src/lib/permissions/route-guard.ts` L19–20; admin equivalent also bypasses on idle/loading |
| **Current behavior** | If `status === 'loading' \|\| 'idle'`, guard returns without checking permissions. |
| **Repeated work** | Not DB duplication — **fail-open UX**. Combined with persisted Zustand ACL, may show wrong route until profile returns. |
| **Root cause** | Profile loaded after route match on client-web (AppShell effect), unlike admin (await in beforeLoad). |
| **Recommended fix** | Await profile in protected `beforeLoad` (admin pattern), or block/suspend navigation until `ready`, then evaluate permissions. |
| **Security impact** | UI-only (API still enforces). Still a product/security UX issue. |
| **Expected benefit** | Correct redirects; may add one await on first load (acceptable). |
| **Effort** | Low–medium |
| **Validation** | Deep-link denied permission with cold store → redirect, never flash forbidden page. |

### AUTH-011 — Notification templates: guard + module resolve + actor id

| Field | Detail |
|-------|--------|
| **Priority** | P1 |
| **Category** | Profile resolution / authorization |
| **File and location** | `apps/client-api/src/app/notification-templates/notification-templates.service.ts` L630–664 |
| **Current behavior** | `resolveAllowedModuleIds` → `resolveActorProfileId` + `resolveForProfile` + `module.findMany`. `resolveActorId` → **another** `userProfile.findFirst`. Controllers also use PermissionsGuard. |
| **Repeated work** | Up to 3 profile touches + 2 permission graphs per mutation. |
| **Root cause** | Separate helpers for “allowed modules” vs “audit actor id”. |
| **Recommended fix** | One resolve returning `{ profileId, permissions }`; derive module set from permissions; reuse profileId for audit. |
| **Security impact** | Low |
| **Expected benefit** | *Estimate:* 2–4 fewer queries per template write. |
| **Effort** | Low |
| **Validation** | Query log on create/update template. |

### AUTH-012 — Form-submissions parallel profile lookups

| Field | Detail |
|-------|--------|
| **Priority** | P2 |
| **Category** | Database |
| **File and location** | `apps/client-api/src/app/form-submissions/form-submissions.service.ts` L1263–1321 |
| **Current behavior** | `resolveActorId` and `assertTabPermission` each `userProfile.findFirst` by email; tab check also `resolveForProfile`. |
| **Repeated work** | Duplicate email→profile within one request when both run. |
| **Root cause** | Local helpers instead of shared actor context. |
| **Recommended fix** | Pass profileId from controller/context; single resolve. |
| **Security impact** | Low |
| **Expected benefit** | 1–2 fewer lookups on list/tab flows. |
| **Effort** | Low |
| **Validation** | Spy on `userProfile.findFirst` count. |

### AUTH-013 — Case-insensitive profile lookups vs unique email index

| Field | Detail |
|-------|--------|
| **Priority** | P2 |
| **Category** | Database |
| **File and location** | Admin `actor.ts` L14–16 `findFirst` + `mode: 'insensitive'`; client profile L197–198 same; client `resolveActorProfileId` uses `findUnique({ email })` without normalize |
| **Current behavior** | Mixed exact vs insensitive; Auth0 mapping lowercases email (`create-auth.ts` L9–10); `ensureUserProfile` lowercases; client actor may not. |
| **Repeated work** | Potential index inefficiency for `lower(email)` / insensitive mode; correctness risk if casing drifts. |
| **Root cause** | Inconsistent normalization. |
| **Recommended fix** | Always normalize email to lower case at session boundary; use `findUnique` on stored lowercased emails. Confirm DB emails are lowercased. |
| **Security impact** | Avoid duplicate profiles differing only by case. |
| **Expected benefit** | Stable index use; fewer edge-case creates. |
| **Effort** | Low–medium |
| **Validation** | `EXPLAIN` on profile lookup; casing integration tests. |

### AUTH-014 — Redis / shared permission cache not present (and not yet justified)

| Field | Detail |
|-------|--------|
| **Priority** | P3 (strategy) |
| **Category** | Authorization |
| **File and location** | No Redis client usage for auth/permissions in apps/libs (exploration). |
| **Current behavior** | Permissions always loaded from Postgres. |
| **Repeated work** | Across requests for same user — yes; address with Phase 1–2 first. |
| **Root cause** | N/A |
| **Recommended fix** | Only after measuring guard+handler still dominate under load: short-TTL cache keyed by `tenantId:profileId:permVersion` with invalidation on role/mapping/permission writes. |
| **Security impact** | High if mis-keyed (cross-tenant leak) or fail-open on cache errors. |
| **Expected benefit** | Cross-request only; **do not add Redis merely because caching is possible**. |
| **Effort** | High |
| **Validation** | Hit/miss metrics + invalidation tests. |

### AUTH-015 — Per-request Better Auth session validation (necessary cost)

| Field | Detail |
|-------|--------|
| **Priority** | P3 (not a defect) |
| **Category** | Session |
| **File and location** | Better Auth + `AuthModule.forRoot`; session table `auth.session` with unique `token` |
| **Current behavior** | Each API request validates session server-side (library-internal DB read). Frontend get-session is a separate HTTP call. |
| **Repeated work** | Expected for security. Frontend amplifies via AUTH-003. |
| **Root cause** | Correct design. |
| **Recommended fix** | Do **not** cache “session valid” across API requests in a way that bypasses expiry/revocation. Optional: reduce frontend get-session frequency only. |
| **Security impact** | Skipping validation is unacceptable. |
| **Expected benefit** | N/A |
| **Effort** | N/A |
| **Validation** | Revoke session / expire token → next API call fails. |

### AUTH-016 — No shared frontend session store; logout does not clear React Query explicitly

| Field | Detail |
|-------|--------|
| **Priority** | P2 |
| **Category** | Frontend / session |
| **File and location** | Logout: client `app-shell.tsx` (clear + `signOut` + `location.href`); query clients never `clear()` on logout |
| **Current behavior** | Full page reload recreates in-memory QueryClient. Zustand persist cleared via `clear()`. |
| **Repeated work** | Low if full reload always used; risk if SPA soft-logout introduced later. |
| **Recommended fix** | On logout: `queryClient.clear()`, clear profile store, then signOut. Keep hard navigation or ensure soft nav clears all. |
| **Security impact** | Stale cached business data after account switch if soft nav. |
| **Expected benefit** | Correctness more than speed. |
| **Effort** | Low |
| **Validation** | Login A → logout → login B without seeing A’s cached queries. |

### AUTH-017 — Indexes: confirmed present vs gaps

| Field | Detail |
|-------|--------|
| **Priority** | P2–P3 |
| **Category** | Database |
| **File and location** | Client: `schema.prisma` UserProfile email `@unique` L237; UserMapping indexes L519–523; RolePermission L544–548; Flyway `V7__user_access_tables.sql`. Admin: RolePermission has role + composite active indexes; **no** standalone `moduleId`/`componentId` indexes (Flyway `V10__admin_access_schema.sql`). Auth: `session.token` unique; **no** `expiresAt` index (cleanup only). |
| **Current behavior** | Hot paths (`userId` + `isActive` mappings, `roleId` permissions, email unique) are indexed on client. |
| **Repeated work** | Not primarily missing indexes — primarily **duplicate queries**. |
| **Root cause** | N/A for main bottleneck. |
| **Recommended fix** | Do not add indexes without `EXPLAIN` under load. Optional admin `role_permissions(moduleId|componentId)` only if admin admin-UI queries filter that way. Optional `expiresAt` for session purge jobs. |
| **Security impact** | None |
| **Expected benefit** | Marginal vs AUTH-001/002. |
| **Effort** | Low (if justified by EXPLAIN) |
| **Validation** | `EXPLAIN (ANALYZE)` on live-like data. |

### AUTH-018 — API Gateway / observability evidence limited in-repo

| Field | Detail |
|-------|--------|
| **Priority** | P2 (ops) |
| **Category** | Gateway |
| **File and location** | `docs/aws-architecture.md` — API Gateway HTTP API v2 → Lambda → Aurora; provisioning stores `apiGatewayId` / stage. **No** checked-in throttle limits, dashboards, or auth-specific metrics. |
| **Current behavior** | Architecture supports high request volume from SPA (get-session + profile + page APIs). |
| **Repeated work** | AUTH-003/004 increase Gateway→Lambda invocations; cannot claim Gateway is root cause without metrics. |
| **Recommended fix** | Instrument and distinguish: 429 (throttle), 504 (integration timeout), 502/503 (upstream), DB pool wait, slow SQL. See §9. |
| **Security impact** | None |
| **Expected benefit** | Correct diagnosis before infra changes. |
| **Effort** | Medium (ops) |
| **Validation** | Correlate CloudWatch API Gateway + Lambda + RDS metrics with frontend HAR. |

---

## 4. Duplicate Work and Query Map

### 4.1 Within one API request (guarded route that needs actor + permissions)

| Stage | Function | DB operations | Repeated? |
|-------|----------|---------------|-----------|
| Session validate | Better Auth global guard | `auth.session` (+ user) | Once (necessary) |
| Permission gate | `PermissionsGuard.canActivate` | `userProfile` + `userMapping` + `rolePermission` or `component` | Once here |
| Handler / service | `resolveActorProfileId` | `userProfile` again (+ possible create) | **Yes — within request** |
| Handler / service | `resolveForProfile` | mappings + permissions again | **Yes — within request** |
| Domain | repository/dashboard/RFP/… | business queries | Necessary |

### 4.2 Across requests (same user)

| Stage | Repeated? | Notes |
|-------|-----------|-------|
| get-session (SPA) | Every navigation | AUTH-003 |
| API session validate | Every API call | Necessary |
| Profile GET | Client remount / force loads | AUTH-004 |
| Permission graph | Every guarded API | No cross-request cache (AUTH-014) |

### 4.3 Across frontend components

| Data | Mechanism | Duplication |
|------|-----------|-------------|
| Session | Router context only after beforeLoad | Not React Query; re-fetched by parent beforeLoad |
| Permissions | Zustand / module store | Shared in-app; not duplicated via React Query |
| UM permission **catalog** | React Query `staleTime: 30_000` | Separate from actor ACL |

### 4.4 Client vs admin APIs

| Concern | Client | Admin |
|---------|--------|-------|
| Profile on miss | Auto-create | Throw not found |
| Inactive block | Not on session create | `blockInactiveProfiles` on session create |
| Bearer→cookie | Yes | No |
| Frontend profile await | AppShell effect | Protected beforeLoad |
| Double resolve pattern | Widespread | Present (clients, support, etc.) |

---

## 5. Optimization Strategy

| Approach | When appropriate | Complexity | Correctness risks | Expected benefit |
|----------|------------------|------------|-------------------|------------------|
| **Shared frontend session query** | AUTH-003/016 | Low | Stale session UI if TTL too long; always clear on logout | Fewer get-session calls |
| **React Query dedupe / staleTime** | Page data + optional session | Low | Over-aggressive invalidation causes refetch storms | Dedupes parallel mounts |
| **Request-scoped actor/permission memoization** | AUTH-001/002/011/012 | Low–medium | Must bind to request lifecycle only | Highest ROI for API DB load |
| **Consolidated Prisma queries** | Guard needs codes; profile needs nav | Medium | Over-fetch vs under-fetch | Moderate |
| **Database indexes** | Only after EXPLAIN | Low | Unused indexes write cost | Low vs duplication |
| **Redis effective-permission cache** | Only if Phase 1–2 insufficient under measured load | High | Tenant leak, stale ACL, invalidation bugs | Cross-request only |
| **Cache invalidation on role/mapping changes** | Required if Redis or long client ACL cache | Medium–high | Fail-open if invalidation missed | Correctness |
| **Connection-pool / concurrency tuning** | AUTH-009 + metrics | Medium | Undersized pool → latency | Stability under Lambda scale |
| **API Gateway tuning** | Only with 429 evidence | Medium | Masking backend slowness | Throughput |

**Preference order:** remove duplicates → request memoization → query shape → indexes → pools → Redis → Gateway.

---

## 6. Prioritized Remediation Plan

### Phase 1 — Low-risk fixes

1. Request-scoped memoization for `resolveActorProfileId` + `resolveForProfile` (AUTH-002).
2. Have `PermissionsGuard` populate request actor context; strip duplicate resolves from hot controllers (repository, dashboard, clients, AI entrypoints) (AUTH-001, AUTH-006).
3. Frontend: in-flight dedupe for `getSession`; align client profile `load()` skip-if-ready with admin (AUTH-003, AUTH-004).
4. Await profile in client-web protected `beforeLoad` (or block guards until ready) (AUTH-010).
5. Notification-templates / form-submissions single resolve helpers (AUTH-011, AUTH-012).

### Phase 2 — Query and architecture

1. Split client profile **resolve** vs **provision** (AUTH-005).
2. Admin short-circuit without loading all components in guard path (AUTH-007).
3. Normalize emails; prefer `findUnique` (AUTH-013).
4. Optional shared core permission query for profile + guard (AUTH-008).
5. Add indexes only where `EXPLAIN` shows sequential scans (AUTH-017).

### Phase 3 — Shared caching and infrastructure

1. Redis permission cache **only if** metrics show remaining DB CPU from permission joins after Phase 1–2 (AUTH-014).
2. Define invalidation on rolePermission / userMapping / role changes; key by tenant + profileId + version.
3. Pool sizing and API Gateway limits only with CloudWatch evidence (AUTH-009, AUTH-018).

---

## 7. Before-and-After Examples

### 7.1 Request-scoped actor context (illustrative — adapt to Nest patterns)

**Current (repository list):**

```typescript
// permissions.guard.ts — resolves profile + permissions
// repository.controller.ts — resolves again
const actorId = await resolveActorProfileId(this.db, session);
const { permissions, isAdmin } =
  await this.actorPermissions.resolveForProfile(actorId);
```

**Recommended pattern (illustrative):**

```typescript
// Guard sets request.actor = { profileId, permissions, isAdmin }
// Controller:
const actor = getRequestActor(request); // no DB
return this.repository.findAll(query, actor.profileId, {
  isAdmin: actor.isAdmin,
});
```

### 7.2 Admin permission short-circuit (illustrative)

**Current:**

```typescript
if (isAdmin) {
  const all = await this.db.component.findMany({
    where: { isActive: true },
    select: { code: true },
  });
  return { permissions: all.map((c) => c.code).sort(), isAdmin: true };
}
```

**Recommended for guards:**

```typescript
if (isAdmin) return { permissions: [], isAdmin: true }; // canActivate uses isAdmin
// Profile/UI endpoint still materializes full code list when needed
```

### 7.3 Frontend session dedupe (illustrative)

**Current:**

```typescript
export async function getSession() {
  const { data } = await authClient.getSession();
  return data;
}
```

**Recommended:**

```typescript
let inflight: Promise<SessionData | null> | null = null;
export async function getSession() {
  if (!inflight) {
    inflight = authClient
      .getSession()
      .then(({ data }) => data)
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
```

Or React Query `queryKey: ['auth','session']` with `staleTime: 30_000` — **UX cache only**.

### 7.4 Stop auto-create on resolve (client)

**Current:** `resolveActorProfileId` creates stub on miss.  
**Recommended:** throw `ENTITY_NOT_FOUND` / `FORBIDDEN`; create only in `beforeCreateAuthUser` / admin provisioning.

---

## 8. Security and Correctness Guardrails

| Topic | Guidance |
|-------|----------|
| **Server-side session validation** | Keep Better Auth guard on all non-`@AllowAnonymous` routes. Never treat SPA get-session success as API auth. |
| **Session expiry / revocation** | Rely on `auth.session.expiresAt` and token uniqueness; do not long-cache “valid” across API requests. |
| **Tenant / resource authz** | Permission codes are necessary but not sufficient for resource ownership; keep domain checks (RFP/form engines). |
| **Trusted actor mapping** | Derive profile only from server session email (normalized). Never accept `profileId` from client body/query for authz. |
| **Cache key isolation** | If Redis added: include tenant/DB identity + profileId; never global permission blobs. |
| **Permission changes** | Invalidate request memo automatically (new request). Invalidate Redis/client ACL on role/mapping/permission writes. |
| **Login / logout / account switch** | Clear profile store + query cache; hard navigation currently helps. |
| **Admin privileges** | Prefer `isAdmin` flag short-circuit; avoid shipping full component list on every API guard. |
| **Fail-open vs fail-closed** | API: fail-closed (current guards). Frontend route guards: currently fail-open while loading — fix (AUTH-010). |
| **Shared-cache leakage** | Do not use process-global Maps for permissions without request scoping (Lambda reuse hazard). |

---

## 9. Observability and Verification

### 9.1 Metrics to add (practical)

| Metric | How |
|--------|-----|
| Session lookups / request | Count Better Auth session reads or wrap get-session |
| Actor resolution calls / request | Counter in `resolveActorProfileId` |
| Permission resolution calls / request | Counter in `resolveForProfile` |
| Prisma query count / duration | Prisma middleware/`$extends` or RDS Performance Insights |
| Pool wait / connections | `pg` pool events + Aurora `DatabaseConnections` |
| API Gateway | Count, 4XX/5XX, latency p50/p95; **429 vs 504 vs 502** |
| Frontend | HAR or RUM: get-session and `/profile` per navigation |

### 9.2 Distinguishing failure modes

| Symptom | Likely cause |
|---------|----------------|
| **429** | API Gateway / WAF throttle or upstream quota |
| **504** | Lambda/integration timeout (slow DB or cold start) |
| **502/503** | Lambda crash, dependency failure |
| Pool timeouts | AUTH-009 / Aurora connection limits |
| High DB CPU | Duplicate authz queries + heavy domain SQL |
| Duplicate client requests | AUTH-003/004, redirect chains, StrictMode |

**Limitation:** This audit found **no** in-repo throttle configuration or live metrics dumps. Treat Gateway as a hypothesis until CloudWatch confirms.

### 9.3 Repeatable before/after test plan

1. Pick fixed user (non-admin and admin).
2. Cold load: sign-in → land on dashboard; capture Network + enable Prisma query log.
3. Navigate 5 protected routes; count get-session + `/profile` + sample API.
4. Replay one API (`GET repository`, `GET dashboard/summary`, admin `GET clients/tenants`) with query logging; count `userProfiles` / `userMappings` / `rolePermissions` / `components` statements.
5. Apply Phase 1; repeat steps 2–4 under same data.
6. Do **not** claim % latency gains without this baseline.

---

## 10. Final Recommendations

### Top five fixes to implement first

1. **Request-scoped memoization** of profile ID + permissions (AUTH-002).  
2. **Populate actor context in `PermissionsGuard`** and remove duplicate resolves on hottest routes (AUTH-001, AUTH-006, repository/dashboard/clients).  
3. **Frontend get-session dedupe** + client profile skip-if-ready (AUTH-003, AUTH-004).  
4. **Await profile before permission route guards** on client-web (AUTH-010).  
5. **Stop auto-creating profiles inside `resolveActorProfileId`** (AUTH-005).

### Do not change without profiling

- Redis permission caching (AUTH-014).  
- API Gateway throttle / burst settings (AUTH-018).  
- Aggressive lowering of `pg` pool `max` without connection metrics (AUTH-009).  
- New indexes without `EXPLAIN ANALYZE` (AUTH-017).

### Needs infrastructure / production metrics

- Aurora connection usage vs Lambda concurrency.  
- API Gateway 429 rate correlated with get-session volume.  
- RDS CPU attributable to `userMappings` / `rolePermissions` vs domain queries.

### Security-sensitive changes requiring regression tests

- AUTH-005 (no silent profile create).  
- AUTH-007 (admin short-circuit must not deny legitimate admins or grant non-admins).  
- AUTH-010 (route guard fail-closed).  
- Any Redis/cache introduction (tenant isolation + invalidation).  
- Session caching on the client (logout/expiry/revocation).

---

## Appendix A — Key file index

| Area | Path |
|------|------|
| createAuth | `libs/auth/src/lib/create-auth.ts` |
| Client auth config | `apps/client-api/src/auth.ts` |
| Admin auth config | `apps/admin-api/src/auth.ts` |
| ensureUserProfile | `apps/client-api/src/lib/ensure-user-profile.ts` |
| Client actor resolve | `apps/client-api/src/app/user-management/common/actor.ts` |
| Admin actor resolve | `apps/admin-api/src/app/user-management/common/actor.ts` |
| Client PermissionsGuard | `apps/client-api/src/app/common/permissions.guard.ts` |
| Client ActorPermissionsService | `apps/client-api/src/app/common/actor-permissions.service.ts` |
| Admin equivalents | `apps/admin-api/src/app/common/permissions.guard.ts`, `actor-permissions.service.ts` |
| Profile API | `apps/client-api/src/app/profile/profile.service.ts` |
| Frontend session | `apps/*/src/lib/auth-session.ts` |
| Client profile store | `apps/client-web/src/lib/profile/store.ts` |
| Auth tables | `libs/client-database/flyway/sql/V4__auth_tables.sql` |
| Access indexes | `libs/client-database/flyway/sql/V7__user_access_tables.sql` |
| AWS map | `docs/aws-architecture.md` |

## Appendix B — Audit limitations

- Better Auth’s internal session SQL was not reimplemented here; behavior inferred from Flyway schema + `better-auth@1.6.20` configuration in-repo. Installed package sources under `node_modules` were not fully traced in every environment.  
- No production CloudWatch / RDS Performance Insights data was available.  
- Query counts in findings are **structural** (call-site based), not runtime-measured.  
- Workers (notification / scheduled jobs) were not primary hot paths for interactive session chatter; they were out of deep scope unless they call the same resolvers.

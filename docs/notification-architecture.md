# Enterprise Notification Architecture (Standalone & Multi-Tenant 7-Layer Subsystem)

Layered, domain-agnostic notification subsystem. APIs **emit** events into a **transactional outbox**; an out-of-band **worker** resolves recipients via **pluggable strategies**, evaluates channel policies, renders templates via a **3-tier fallback engine**, and dispatches payloads via **channels → provider adapters**.

The subsystem is built as a **standalone engine** capable of serving any enterprise application or microservice ecosystem (CLM, HR, CRM, Billing, Auth, E-Commerce).

---

## Table of Contents

1. [7-Layer Pipeline Architecture](#7-layer-pipeline-architecture)
2. [Database Schema & V73 Migration](#database-schema--v73-migration)
3. [Database Table Connectivity (Legacy vs. V2 Schema Mapping)](#database-table-connectivity-legacy-vs-v2-schema-mapping)
4. [3-Tier Template Fallback Hierarchy](#3-tier-template-fallback-hierarchy)
5. [Pluggable Recipient Resolver Strategy (`IRecipientStrategy`)](#pluggable-recipient-resolver-strategy-irecipientstrategy)
6. [Slack Channel Integration & Connector Handling](#slack-channel-integration--connector-handling)
7. [Standalone & Pluggable Template Provider (`ITemplateProvider`)](#standalone--pluggable-template-provider-itemplateprovider)
8. [Dual-Engine Prisma Adapter (`PrismaTemplateProviderAdapter`)](#dual-engine-prisma-adapter-prismatemplateprovideradapter)
9. [SuperAdmin Multi-Tenant DB Sync (`SuperAdminTemplateSyncService`)](#superadmin-multi-tenant-db-sync-superadmintemplatesyncservice)
10. [Code Examples & Integration Use Cases](#code-examples--integration-use-cases)
   - [Use Case 1: Emitting Tenant Notifications (client-api)](#use-case-1-emitting-tenant-notifications-client-api)
   - [Use Case 2: Emitting Admin System Notifications (admin-api)](#use-case-2-emitting-admin-system-notifications-admin-api)
   - [Use Case 3: SuperAdmin Pushing Default Templates to Tenant DBs](#use-case-3-superadmin-pushing-default-templates-to-tenant-dbs)
   - [Use Case 4: Dynamic Role & Group Expansion Strategy (`IRecipientStrategy`)](#use-case-4-dynamic-role--group-expansion-strategy-irecipientstrategy)
   - [Use Case 5: Standalone Microservice Integration (Custom ITemplateProvider)](#use-case-5-standalone-microservice-integration-custom-itemplateprovider)
11. [Backward Compatibility & Safety Guarantees](#backward-compatibility--safety-guarantees)

---

## 7-Layer Pipeline Architecture

```mermaid
flowchart TD
    subgraph Layer 1 & 2: Action & Event
        A[Business Action] -->|emit| B[Layer 1 & 2: Notification Event]
    end

    subgraph Layer 3 & 4: Resolution
        B --> C[Layer 3: Template Resolver]
        B --> D[Layer 4: Recipient Resolver]
    end

    subgraph Layer 5 & 6: Policy & Rendering
        C --> E[Layer 5: Channel Resolver]
        D --> E
        E --> F[Layer 6: Channel Renderers]
    end

    subgraph Layer 7: Provider Transport
        F -->|HTML Email| G1[SES Adapter / Console]
        F -->|Slack Markdown| G2[Slack Adapter]
        F -->|Push Text| G3[Push Adapter]
        F -->|In-App JSON| G4[In-App DB Table]
    end
```

| Layer | Component | Responsibility | Example Output |
| :--- | :--- | :--- | :--- |
| **1. Business Action** | Domain Controllers / Services | Emits domain events without knowing about email, push, or Slack. | `TenantNotificationType.CONTRACT_SUBMITTED` |
| **2. Notification Event** | Domain Vocabulary Catalog | Stable event vocabulary registered in `"notifications"."notificationEvents"`. | `contract.submitted`, `workflow.assigned` |
| **3. Template Resolver** | `TemplateResolverService` | Evaluates 3-Tier fallback to load core template DTO (`subject`, `title`, `body`, `actionLabel`). | `{ subject: "Contract {{name}} Submitted", body: "..." }` |
| **4. Recipient Resolver** | `RecipientResolverService` | Expands target specs (`OWNER`, `APPROVER`, `ROLE:LEGAL`) via `IRecipientStrategy`. | `[user_101, user_102]` |
| **5. Channel Resolver** | `DeliveryProcessorService` | Intersects `Tenant Policy Matrix` with `User Preferences` & Active Connectors. | `Email: Enabled`, `Slack: Enabled`, `Push: Disabled` |
| **6. Channel Renderer** | Renderers & `wrapEmailHtml` | Formats logical template DTO + `tenantBranding` into channel payloads. | **Email**: HTML<br>**Slack**: Block Kit<br>**Push**: Plain text |
| **7. Provider Adapter** | `@clm/notification-providers` | Transports rendered payloads to external delivery APIs. | AWS SES, Slack Webhooks, FCM |

---

## Database Schema & V73 Migration

Migrations live under `libs/client-database/flyway/sql/V73__notification_architecture_v2.sql` (client DB) and `libs/admin-database/flyway/sql/V8__notification_architecture_v2.sql` (admin DB).

### Tables Overview

```
                      ┌─────────────────────────────────┐
                      │ notifications.notificationEvents│
                      └────────────────┬────────────────┘
                                       │ 1:N
                   ┌───────────────────┴───────────────────┐
                   ▼                                       ▼
    ┌──────────────────────────────────────┐   ┌─────────────────────────────────────┐
    │notifications.notificationChannelPolicies│ │notifications.notificationTemplates│
    └──────────────────────────────────────┘   └─────────────────────────────────────┘

                      ┌─────────────────────────────────┐
                      │ notifications.tenantBranding    │
                      └─────────────────────────────────┘
```

#### 1. `"notifications"."notificationEvents"` (Events Catalog)
Stores system domain events, categories, default channels, and supported recipient dimensions:
```sql
CREATE TABLE IF NOT EXISTS "notifications"."notificationEvents" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(100) UNIQUE NOT NULL,            -- e.g. 'contract.submitted'
    name VARCHAR(255) NOT NULL,
    category VARCHAR(50) NOT NULL,                -- 'workflow', 'contract', 'esign', 'system'
    description TEXT,
    "defaultChannels" VARCHAR(50)[] NOT NULL DEFAULT '{"email","in_app"}',
    "supportedRecipients" VARCHAR(50)[] NOT NULL DEFAULT '{"owner","approver"}',
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 2. `"notifications"."notificationChannelPolicies"` (Tenant Policy Matrix)
Controls which channels are enabled per event type for a tenant:
```sql
CREATE TABLE IF NOT EXISTS "notifications"."notificationChannelPolicies" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "eventCode" VARCHAR(100) NOT NULL,
    channel VARCHAR(50) NOT NULL,                 -- 'email', 'slack', 'push', 'in_app', 'sms'
    "isEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    priority VARCHAR(20) NOT NULL DEFAULT 'normal',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_notification_channel_policy UNIQUE ("eventCode", channel)
);
```

#### 3. `"notifications"."tenantBranding"` (Independent Email Branding)
Decouples email styling (logo, primary colors, header/footer) from template text:
```sql
CREATE TABLE IF NOT EXISTS "notifications"."tenantBranding" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "logoUrl" TEXT,
    "primaryColor" VARCHAR(20) DEFAULT '#1E40AF',
    "companyName" VARCHAR(255) NOT NULL DEFAULT 'CLM System',
    "headerHtml" TEXT,
    "footerHtml" TEXT,
    "replyToEmail" VARCHAR(255),
    "senderName" VARCHAR(255) DEFAULT 'CLM System Notifications',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Database Table Connectivity (Legacy vs. V2 Schema Mapping)

### Why Keep Legacy Tables?

1. **Transactional Infrastructure Reused 100%**: The core outbox and execution log tables (`public.Notification`, `public.NotificationOutbox`, `public.NotificationRecipient`, `public.NotificationDelivery`, `public.DeliveryAttempt`, `public.NotificationPreference`) were **not replaced**. The new V2 pipeline actively writes to and reads from these tables.
2. **Template Table Evolution**: Instead of creating a duplicate template table, Flyway migration `V73` extended `notifications.notificationTemplates` by adding `actionLabel`, `actionUrlPattern`, and `eventCode`.

### Dual-Engine DB Connectivity Diagram

```
                   [API Emit / Business Event]
                               │
                               ▼
                [TemplateResolverService]
                               │
                               ▼
              [PrismaTemplateProviderAdapter]
                               │
       ┌───────────────────────┴───────────────────────┐
       ▼                                               ▼
[NEW V2 TABLES]                                [EXISTING TABLES]
• notificationEvents                           • notificationTemplates
  (Catalog code: 'contract.submitted')           (Queries isDefault & Custom Overrides)
• tenantBranding                               • notificationTemplateTypes
  (Injects Logo, Primary Color, HTML Header)     (Legacy code fallback lookup)
                               │
                               ▼
               [WRITTEN TO TRANSACTIONAL OUTBOX]
               • public.Notification
               • public.NotificationOutbox
               • public.NotificationRecipient
               • public.NotificationDelivery
```

| Table Name | Schema | Role in System | V2 System Status |
| :--- | :--- | :--- | :---: |
| `public.Notification` | `public` | Stores notification instance record & metadata | 🔄 **Reused 100%** |
| `public.NotificationOutbox` | `public` | Asynchronous queue with `idempotencyKey` | 🔄 **Reused 100%** |
| `public.NotificationRecipient` | `public` | Recipient target refs (`user`, `group`, `role`, `email`) | 🔄 **Reused 100%** |
| `public.NotificationDelivery` | `public` | Delivery status for `EMAIL`, `SLACK`, `PUSH`, `IN_APP` | 🔄 **Reused 100%** |
| `public.DeliveryAttempt` | `public` | Audit retry log per channel dispatch attempt | 🔄 **Reused 100%** |
| `public.NotificationPreference` | `public` | Per-user opt-in/opt-out preferences | 🔄 **Reused 100%** |
| `notifications.notificationTemplates` | `notifications` | Template table (System Defaults & Custom Overrides) | ⚡ **Extended in V73** |
| `notifications.notificationTemplateTypes` | `notifications` | Template code dictionary | 🔄 **Reused for legacy fallbacks** |
| `notifications.notificationEvents` | `notifications` | Catalog of domain events and supported recipients | ✨ **New in V73** |
| `notifications.notificationChannelPolicies` | `notifications` | Tenant policy matrix (channel toggles per event) | ✨ **New in V73** |
| `notifications.tenantBranding` | `notifications` | Independent logo, primary colors, header/footer HTML | ✨ **New in V73** |

---

## 3-Tier Template Fallback Hierarchy

When `TemplateResolverService.resolveTemplate(eventCode, channel, context, provider)` is called, content is resolved using a strict 3-tier fallback chain:

```
[1. Tenant Custom Override]      (Managed by Client Admin: isDefault = false, isActive = true)
           │ (fallback if missing or inactive)
           ▼
[2. Tenant DB System Default]    (Pushed by SuperAdmin: isDefault = true, isActive = true)
           │ (fallback if DB row missing)
           ▼
[3. Codebase Catalog Fallback]    (In-code preset catalog in @clm/notification-templates)
```

---

## Pluggable Recipient Resolver Strategy (`IRecipientStrategy`)

To ensure the notification engine remains **100% standalone and decoupled** from any application or database schema, recipient expansion uses the pluggable `IRecipientStrategy` interface:

```typescript
export interface IRecipientStrategy {
  /** The target type code this strategy handles (e.g. 'role', 'group', 'department', 'team') */
  readonly type: string;

  /** Expands a reference string into concrete channel targets (userId, email, phone, pushToken) */
  expand(ref: string, metadata?: Record<string, unknown>): Promise<ResolvedRecipient[]>;
}
```

```
[1. API Input (RecipientInput[])]
 • { type: 'user', ref: 'usr_101' }
 • { type: 'role', ref: 'LEGAL_APPROVER' }
 • { type: 'email', ref: 'vendor@acme.com' }
       │
       ▼
[2. RecipientResolverService]
       │
       ├─► Check Registered IRecipientStrategy (e.g., RoleStrategy.expand('LEGAL_APPROVER'))
       ├─► Check Default Fallbacks (email: 'vendor@acme.com', userId: 'usr_101')
       │
       ▼
[3. Deduplication Engine]
       │
       └─► Filters duplicate target keys (Set<userId | email | pushToken>)
       │
       ▼
[4. Output (ResolvedRecipient[])]
 [ { userId: 'usr_101' }, { email: 'legal1@acme.com' }, { email: 'vendor@acme.com' } ]
```

---

## Slack Channel Integration & Connector Handling

The **Slack Channel** subsystem operates seamlessly alongside Email, Push, and In-App delivery with **zero conflicts**.

```
[1. Business Action / API Emit]
       │
       ├─► Checks active Slack Connector in DB (connectors.findDefaultActiveByType('slack'))
       ├─► Evaluates Tenant Policy Matrix (notifications.notification_channel_policies)
       │
[2. Database Outbox Transaction]
       │
       ├─► Saves Notification Record
       ├─► Saves NotificationRecipient
       └─► Saves NotificationOutbox with metadata: { slack: { connectorId, webhookUrl } }
       │
[3. Notification Worker Execution]
       │
       ├─► Step A: TemplateResolverService resolves template DTO ({ title, body, actionLabel, actionUrl })
       ├─► Step B: SlackChannel receives ChannelDeliveryJob
       │           └─► Formats title & body as Slack Markdown: "*Title*\nBody\n<actionUrl|actionLabel>"
       └─► Step C: SlackWebhookProvider (or ConsoleSlackProvider) POSTs payload to webhookUrl
```

### Key Integration Principles for Slack:
1. **Dynamic Connector Attachment**: When a tenant installs an active Slack connector, `TenantNotificationService` automatically appends `NotificationChannelType.SLACK` to the delivery channels list and attaches `metadata.slack: { connectorId, webhookUrl }`.
2. **Safe Webhook Resolution**: `SlackChannel.deliver(job)` resolves `webhookUrl` from `job.metadata.slack.webhookUrl` or falls back to `job.resolvedAddress`.
3. **Clean Markdown Presentation**: Email HTML layout (`wrapEmailHtml`) is strictly isolated to the `EMAIL` channel. Slack receives pure plain text/markdown without HTML tag leakage.

---

## Standalone & Pluggable Template Provider (`ITemplateProvider`)

The template resolver is completely domain-agnostic and pluggable. Any application or microservice can implement `ITemplateProvider` to supply custom templates and branding:

```typescript
export interface GenericTemplateRecord {
  eventCode: string;
  subject: string;
  body: string;
  actionLabel?: string | null;
  actionUrlPattern?: string | null;
  metadata?: Record<string, unknown> | null;
  isDefault?: boolean;
}

export interface GenericBrandingConfig {
  logoUrl?: string | null;
  primaryColor?: string | null;
  companyName?: string | null;
  headerHtml?: string | null;
  footerHtml?: string | null;
}

export interface ITemplateProvider {
  getTemplate(eventCode: string, context?: Record<string, unknown>): Promise<GenericTemplateRecord | null>;
  getBranding?(): Promise<GenericBrandingConfig | null>;
}
```

---

## Dual-Engine Prisma Adapter (`PrismaTemplateProviderAdapter`)

The `PrismaTemplateProviderAdapter` bridges legacy database tables (`notificationTemplates` + `notificationTemplateTypes`) with V2 tables (`notification_events` + `tenant_branding`) seamlessly:

```typescript
import { PrismaTemplateProviderAdapter } from '@clm/notification-templates';

// Instantiation passing active Prisma client
const provider = new PrismaTemplateProviderAdapter(prismaClient);

const content = await templateResolver.resolveTemplate(
  'contract.submitted',
  NotificationChannelType.EMAIL,
  { contractName: 'NDA.pdf', submitterName: 'Alice' },
  provider
);
```

---

## SuperAdmin Multi-Tenant DB Sync (`SuperAdminTemplateSyncService`)

SuperAdmin can broadcast or push system default templates across tenant databases using `pushDefaultTemplateToTenant()`:

```typescript
import { SuperAdminTemplateSyncService } from '@clm/notification-admin';

// Method Signature:
pushDefaultTemplateToTenant(
  prismaClient: any,
  options: {
    dbName: string;                     // Target tenant database (e.g. "tenant_acme_db")
    dbHost?: string;                    // Optional host override
    eventCode: string;                  // Target event code
    template: {
      name: string;
      subject: string;
      body: string;
      actionLabel?: string;
      actionUrlPattern?: string;
    };
    forceOverwriteDefaults?: boolean;   // Default: true (Updates isDefault = true rows only)
  }
): Promise<{ success: boolean; tenantDb: string; eventCode: string; templateId: string; actionTaken: 'created' | 'updated' | 'skipped' }>
```

> **Safety Rule**: Only modifies system default records (`isDefault = true`). Client custom overrides (`isDefault = false`) are **never lost or overwritten**.

---

## Code Examples & Integration Use Cases

### Use Case 1: Emitting Tenant Notifications (`client-api`)

```typescript
import { Injectable } from '@nestjs/common';
import { TenantNotificationService, TenantNotificationType } from '@clm/notification-tenant';
import { RecipientType, NotificationChannelType } from '@clm/notification-core';

@Injectable()
export class ContractService {
  constructor(private readonly notifications: TenantNotificationService) {}

  async submitContract(contract: Contract, submitter: UserProfile) {
    const result = await this.notifications.emit({
      type: TenantNotificationType.CONTRACT_SUBMITTED,
      recipients: [
        { type: RecipientType.USER, ref: contract.ownerId },
        { type: RecipientType.ROLE, ref: 'LEGAL_APPROVER' },
      ],
      context: {
        contractName: contract.title,
        submitterName: submitter.fullName,
        action_link: `https://app.clm.com/contracts/${contract.id}`,
      },
      channels: {
        [NotificationChannelType.EMAIL]: {
          cc: ['legal-audit@clm.com'],
          from: 'contracts@acme.com',
        },
      },
      idempotencyKey: `contract.submit:${contract.id}`,
    });

    // Output: { id: "notif_12345", outboxId: "outbox_67890" }
  }
}
```

---

### Use Case 2: Emitting Admin System Notifications (`admin-api`)

```typescript
import { Injectable } from '@nestjs/common';
import { AdminNotificationService, AdminNotificationType } from '@clm/notification-admin';
import { RecipientType } from '@clm/notification-core';

@Injectable()
export class TenantOnboardingService {
  constructor(private readonly adminNotifications: AdminNotificationService) {}

  async onboardTenantClient(tenantClient: TenantClient) {
    await this.adminNotifications.emit({
      type: AdminNotificationType.CLIENT_ONBOARDED,
      recipients: [{ type: RecipientType.ROLE, ref: 'SUPER_ADMIN' }],
      context: {
        clientName: tenantClient.name,
        tenantSlug: tenantClient.slug,
      },
      idempotencyKey: `client.onboard:${tenantClient.id}`,
    });
  }
}
```

---

### Use Case 3: SuperAdmin Pushing Default Templates to Tenant DBs

```typescript
import { Injectable } from '@nestjs/common';
import { SuperAdminTemplateSyncService } from '@clm/notification-admin';

@Injectable()
export class SuperAdminTemplateController {
  constructor(private readonly templateSync: SuperAdminTemplateSyncService) {}

  async pushSystemDefaultTemplate(tenantPrismaClient: any, targetDbName: string) {
    const result = await this.templateSync.pushDefaultTemplateToTenant(tenantPrismaClient, {
      dbName: targetDbName,
      eventCode: 'workflow.assigned',
      template: {
        name: 'Workflow Approval Required',
        subject: 'Action Required: {{workflowName}}',
        body: 'You have a pending workflow approval task for {{contractName}} submitted by {{submitterName}}.',
        actionLabel: 'Review Task',
        actionUrlPattern: '/workflows/tasks/{{taskId}}',
      },
      forceOverwriteDefaults: true,
    });

    console.log(`Pushed template [workflow.assigned] to ${targetDbName}: ${result.actionTaken}`);
  }
}
```

---

### Use Case 4: Dynamic Role & Group Expansion Strategy (`IRecipientStrategy`)

```typescript
import { Injectable } from '@nestjs/common';
import { IRecipientStrategy, ResolvedRecipient } from '@clm/notification-core';
import { ClientPrismaService } from '@clm/client-database';

@Injectable()
export class PrismaRoleRecipientStrategy implements IRecipientStrategy {
  readonly type = 'role';

  constructor(private readonly prisma: ClientPrismaService) {}

  async expand(roleCode: string): Promise<ResolvedRecipient[]> {
    const profiles = await this.prisma.userProfile.findMany({
      where: { role: roleCode, isActive: true },
      select: { id: true, email: true },
    });

    return profiles.map((p) => ({ userId: p.id, email: p.email }));
  }
}
```

---

### Use Case 5: Standalone Microservice Integration (Custom `ITemplateProvider`)

```typescript
import { TemplateResolverService, ITemplateProvider, NotificationChannelType } from '@clm/notification-templates';

// 1. Define custom microservice template provider
const customHRProvider: ITemplateProvider = {
  async getTemplate(eventCode, context) {
    if (eventCode === 'employee.onboarded') {
      return {
        eventCode: 'employee.onboarded',
        subject: 'Welcome to {{companyName}}, {{employeeName}}!',
        body: 'Your orientation starts on {{startDate}}. Your manager is {{managerName}}.',
        actionLabel: 'Complete HR Portal Setup',
        actionUrlPattern: 'https://hr.company.com/onboarding/{{employeeId}}',
      };
    }
    return null;
  },
  async getBranding() {
    return { companyName: 'Global HR Systems', primaryColor: '#4F46E5' };
  },
};

// 2. Resolve content dynamically
const resolver = new TemplateResolverService();
const rendered = await resolver.resolveTemplate(
  'employee.onboarded',
  NotificationChannelType.EMAIL,
  { employeeName: 'Sarah Jenkins', companyName: 'Acme Corp', startDate: 'Sept 1', managerName: 'Bob Vance', employeeId: 'EMP-990' },
  customHRProvider
);

// Returns:
// rendered.subject -> "Welcome to Acme Corp, Sarah Jenkins!"
// rendered.html    -> Wrapped responsive HTML email with "Global HR Systems" header & button
```

---

## Backward Compatibility & Safety Guarantees

1. **Schema Preservation**: All existing tables (`Notification`, `NotificationOutbox`, `NotificationRecipient`, `NotificationDelivery`, `NotificationPreference`, `notificationTemplates`, `notificationTemplateTypes`) remain unchanged.
2. **Custom Overrides Protection**: SuperAdmin template updates target `isDefault = true` rows only, ensuring tenant client custom overrides (`isDefault = false`) are **never lost or overwritten**.
3. **Slack Channel Compatibility**: Existing Slack webhook connectors (`SlackChannel`, `SlackWebhookProvider`) operate seamlessly without breaking metadata resolution.
4. **Fallback Safety**: If database records are missing, the system falls back to preset in-code catalogs in `@clm/notification-templates`.

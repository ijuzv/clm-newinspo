# CLM Enterprise Client Onboarding Architecture

**Version:** 1.0  
**Status:** Draft

---

# Table of Contents

```text
1. Overall Workflow
2. Complete State Machine
3. Segregation by Responsibility
4. Super Admin Flow
5. Client Flow
6. DevOps Flow
7. Feature Configuration
8. Tenant Activation
9. Notification Flow
10. Failure Flow
11. Overall Swimlane Diagram
12. UI Flow
```

---

# 1. Overall Workflow

```mermaid
flowchart TD
    A[Super Admin Creates Organization] --> B[Draft]
    B --> C[Invitation Sent]
    C --> D[Client Registration]
    D --> E[Registration Complete]
    E --> F[Super Admin Verification]
    F --> G[Ready For Provisioning]
    G --> H[DevOps Provisioning]
    H --> I[Provision Completed]
    I --> J[Feature Configuration]
    J --> K[Ready For Activation]
    K --> L[Active Tenant]
```

---

# 2. Complete State Machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> InvitationSent
    InvitationSent --> RegistrationInProgress
    RegistrationInProgress --> RegistrationCompleted
    RegistrationCompleted --> VerificationPending
    VerificationPending --> ReadyForProvisioning
    ReadyForProvisioning --> Provisioning
    Provisioning --> ProvisionCompleted
    ProvisionCompleted --> ConfigurationPending
    ConfigurationPending --> ReadyForActivation
    ReadyForActivation --> Active
    Provisioning --> ProvisionFailed
    ProvisionFailed --> Provisioning
    Active --> Suspended
    Suspended --> Active
    Active --> Archived
```

---

# 3. Segregation by Responsibility

Instead of one huge workflow, split it into independent sections.

```mermaid
flowchart TD
    SA[Super Admin] --> CL[Client]
    CL --> DEV[DevOps]
    DEV --> SYS[System Engine]
    SYS --> NS[Notification Service]
    NS --> INF[Infrastructure]
```

Each one gets its own chapter.

---

# 4. Super Admin Flow

```mermaid
flowchart TD
    A[Login] --> B[Create Organization]
    B --> C[Save Draft]
    C --> D[Generate Invite]
    D --> E[Review Registration]
    E --> F[Approve]
    F --> G[Assign DevOps]
    G --> H[Configure Features]
    H --> I[Activate Tenant]
```

---

## Every State

---

### Draft

Allowed Actions

```text
Edit Organization
Delete Draft
Save
Cancel
Assign Plan
Assign Region
```

System

```text
Create Organization
No Infrastructure
No Database
No Email
```

---

### Invitation Sent

System

```text
Generate Secure Token
Generate URL
Store Expiry
Send Email
```

---

### Verification

Super Admin

```text
Verify Company
Verify Email
Review Details
Approve
Reject
Request Changes
```

---

# 5. Client Flow

```mermaid
flowchart TD
    A[Receive Email] --> B[Open Registration]
    B --> C[Check Domain Availability]
    C --> D[Complete Organization]
    D --> E[Accept Terms]
    E --> F[Submit]
    F --> G[Completed]
```

---

For each state define:

- Inputs
- Outputs
- Validation
- Notifications
- Database updates

---

# 6. DevOps Flow

```mermaid
flowchart TD
    A[Pending Queue] --> B[Accept Provision]
    B --> C[Provision Infrastructure]
    C --> D[Deploy Backend]
    D --> E[Deploy Frontend]
    E --> F[Configure Secrets]
    F --> G[Run Migration]
    G --> H[Seed Data]
    H --> I[Smoke Test - Optional]
    I --> J[Mark Completed]
```

---

Each state contains:

---

## Infrastructure Creation

Responsible

```text
DevOps
```

Tasks

```text
Deploy CDK Stack
Provision AWS Resources
Configure IAM
Validate
```

Updates

```text
Provision Log
Timeline
Status
```

---

## Backend Deployment

Tasks

```text
Lambda
API Gateway
CloudFront
Route53
Environment Variables
```

---

## Secrets

Tasks

```text
Secrets Manager
JWT Secret
SMTP
Database Password
API Keys
OAuth
```

---

## Database

Tasks

```text
Aurora
Migration
Seed Data
Default Roles
Default Permissions
Admin User
```

---

# 7. Feature Configuration

```mermaid
flowchart TD
    A[Configure Modules] --> B[Configure AI]
    B --> C[Configure Signature]
    C --> D[Configure Branding]
    D --> E[Configure Notifications]
    E --> F[Save]
```

Each module becomes:

```text
Contracts
Workflow
AI
Reports
Storage
Notifications
Approval
eSignature
Custom Branding
```

---

# 8. Tenant Activation

```mermaid
flowchart TD
    A[Ready] --> B[Activate]
    B --> C[Sync Configuration from Admin DB to Tenant DB]
    C --> D[Generate Welcome Email]
    D --> E[Tenant Active]
```

---

# 9. Notification Flow

```mermaid
flowchart TD
    A[State Change] --> B[Event Fired]
    B --> C[Notification Service]
    C --> D[Email Notification]
    C --> E[SMS Alert]
    C --> F[MS Teams Webhook]
    C --> G[Slack Webhook]
    C --> H[Custom Webhook]
```

Every state triggers an event.

Example:

```text
organization.created
organization.invited
registration.completed
verification.approved
provision.started
provision.completed
tenant.activated
```

---

# 10. Failure Flow

```mermaid
flowchart TD
    A[Provision Failed] --> B[DevOps Investigation]
    B --> C{Resolution Path}
    C -->|Retry Fix| D[Retry Provisioning]
    D --> E[Provision Completed]
    C -->|Fix Infra| F[Fix/Support]
```

---

# 11. Overall Swimlane Diagram

This is probably the most important diagram in the document.

```mermaid
sequenceDiagram
    participant SA as Super Admin
    participant CL as Client
    participant SYS as CLM System
    participant DEV as DevOps
    participant AWS as AWS Infrastructure

    SA->>SYS: Create Organization
    SYS-->>SA: Draft Created

    SA->>SYS: Send Invitation

    SYS->>CL: Registration Email

    CL->>SYS: Complete Registration

    SYS->>SA: Ready For Verification

    SA->>SYS: Approve Organization

    SYS->>DEV: Provision Request

    DEV->>AWS: Deploy Infrastructure

    AWS-->>DEV: Infrastructure Ready

    DEV->>SYS: Mark Provision Completed

    SYS->>SA: Configure Features

    SA->>SYS: Activate Tenant

    SYS->>CL: Welcome Email
```

---

# 12. UI Flow

Define every screen separately, including:

- **Super Admin Portal:** Organization List, Create Organization, Registration Review, Provisioning Dashboard, Feature Configuration, Activation.
- **Client Portal:** Domain Availability Check, Registration Form, Company Profile, Terms & Conditions, Completion.
- **DevOps Portal:** Provisioning Queue, Tenant Provisioning Detail, Deployment Checklist, Deployment Logs, Status Updates.

For each screen, document:

- Purpose
- User role
- Inputs
- Validation rules
- Buttons/actions
- API endpoints
- Allowed state transitions

---

## Final Recommendation

This should not remain as a simple onboarding note. It should become a formal **Architecture Design Document (ADD)** that includes:

- Business workflow
- Detailed state machine
- Role-based responsibilities
- Backend APIs
- Database schema impacts
- Notification events
- UI specifications
- Mermaid diagrams
- Future automation roadmap

This document will serve as the single source of truth for Product, Backend, Frontend, DevOps, QA, and Solution Architecture teams as the onboarding capability evolves from manual provisioning today to fully automated tenant provisioning in future releases.

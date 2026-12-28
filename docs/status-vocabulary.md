# Status vocabulary

Canonical reference for status strings across PostgreSQL enums, Flyway CHECK constraints, TypeScript constants, API JSON, and UI labels.

**Rule:** Do not rename DB values without a coordinated Flyway migration and FE tone map update. Several spellings are intentional per domain.

---

## Storage patterns

| Pattern | Where | When to use |
|---------|-------|-------------|
| **PostgreSQL `enum`** | `forms.rfp_status`, `proposal_status`, `contracts.contract_status`, … | Fixed product taxonomy |
| **`varchar` + CHECK** | `formSubmissions.status`, `submissionApprovals.approvalStatus`, `workflowSetups.status` | Evolving workflow states (see Flyway V17, V33, V41, V47) |
| **Lookup table** | `FormType`, `notificationTemplateTypes` | Admin-configurable catalog |

TypeScript source of truth for workflow/approval strings: `libs/workflow/src/lib/constants/status.ts` (`@clm/workflow`).

---

## Form submission & approval workflow

Used by contracts (form submissions), and shared approval tables for RFP/proposal evaluation levels.

| Meaning | `@clm/workflow` constant | DB value (`formSubmissions` / `submissionApprovals`) | Notes |
|---------|---------------------------|------------------------------------------------------|-------|
| Draft | `FORM_SUBMISSION_STATUS.DRAFT` | `draft` | |
| Submitted | `FORM_SUBMISSION_STATUS.SUBMITTED` | `submitted` | Transient before pending |
| In approval | `FORM_SUBMISSION_STATUS.PENDING` | `pending` | |
| Under review | `FORM_SUBMISSION_STATUS.REVIEW` | `review` | |
| Approved | `FORM_SUBMISSION_STATUS.APPROVED` / `SUBMISSION_APPROVAL_STATUS.APPROVED` | `approved` | |
| Rejected | `FORM_SUBMISSION_STATUS.REJECTED` / `SUBMISSION_APPROVAL_STATUS.REJECT` | `rejected` | Was `reject` before V47 |
| Refer back | `FORM_SUBMISSION_STATUS.REFERBACK` / `SUBMISSION_APPROVAL_STATUS.REFER_BACK` | `referback` | **Not** `refer_back` |
| E-sign in progress | `FORM_SUBMISSION_STATUS.ESIGN_INITIATED` | `esign-initiated` | |
| Completed | `FORM_SUBMISSION_STATUS.COMPLETED` | `completed` | |
| Executed (signed offline) | `FORM_SUBMISSION_STATUS.EXECUTED` | `executed` | V49 |
| Upcoming level | `SUBMISSION_APPROVAL_STATUS.UPCOMING` | `upcoming` | Approval rows only |

**Refer-back reinitiate flow** (`referbackReinitiateFlow` on approval row): `resume` | `restart` — see `REFERBACK_REINITIATE_FLOW` in `@clm/workflow`.

**UI tones:** `apps/client-web/src/contract/contract-status.ts` accepts `referback`, `refer_back`, and spaced variants for display only.

---

## RFP lifecycle

PostgreSQL enum `forms.rfp_status`. Constants: `@clm/workflow` → `RFP_STATUS`
(`libs/workflow/src/lib/constants/rfp-status.ts`; client-api re-exports from `rfp/rfp-status.ts`).

| Constant | DB / API value | Display (enum `@map`) |
|----------|----------------|------------------------|
| `RFP_STATUS.DRAFT` | `draft` | draft |
| `RFP_STATUS.SUBMITTED` | `submitted` | submitted |
| `RFP_STATUS.PENDING_APPROVAL` | `pending_approval` | pending approval |
| `RFP_STATUS.PUBLISHED` | `published` | published |
| `RFP_STATUS.OPEN` | `open` | open |
| `RFP_STATUS.REFER_BACK` | `refer_back` | refer back |
| `RFP_STATUS.CLOSED` | `closed` | closed |
| `RFP_STATUS.UNDER_EVALUATION` | `under_evaluation` | under evaluation |
| `RFP_STATUS.AWARDED` | `awarded` | awarded |
| `RFP_STATUS.REJECTED` | `rejected` | rejected |
| `RFP_STATUS.CANCELLED` | `cancelled` | cancelled |
| `RFP_STATUS.PREAWARDAPPROVAL` | `preaward_approval` | preaward approval |

**Important:** RFP parent status uses `refer_back` (underscore). Workflow approval rows on the same RFP still use `referback` on `submissionApprovals.approvalStatus`.

---

## Proposal lifecycle

PostgreSQL enum `forms.proposal_status`. Constants: `@clm/workflow` → `PROPOSAL_STATUS`
(`libs/workflow/src/lib/constants/proposal-status.ts`; client-api re-exports via `proposal-evaluation.constants.ts`).

| Constant | DB value |
|----------|----------|
| `DRAFT` | `draft` |
| `SUBMITTED` | `submitted` |
| `OPEN` | `open` |
| `PENDING_APPROVAL` | `pending_approval` |
| `UNDER_REVIEW` | `under_review` |
| `SHORTLISTED` | `shortlisted` |
| `REJECTED` | `rejected` |
| `SELECTED` | `selected` |
| `WITHDRAWN` | `withdrawn` |
| `DECLINED` | `declined` |
| `NEED_CLARIFICATION` | `need_clarification` |
| `CANCELLED` | `cancelled` |

---

## Proposal evaluation

Enum `forms.evaluation_submission_status` on `proposalEvaluationApproval.status`. Constants: `EVALUATION_APPROVAL_STATUS`.

Terminal at a level (level can advance): `completed`, `skipped`, `withdrawn`, `selected`, `rejected` — see `EVALUATION_LEVEL_TERMINAL_STATUSES`.

---

## Contract repository

PostgreSQL enum `contracts.contract_status`. Constants: `contract-management/common/contract-status.ts` → `CONTRACT_REPOSITORY_STATUS`.

Values: `active`, `expired`, `suspended`, `cancelled`, `closed`, `renewal`, `amended`, `upcoming`.

---

## Workflow setup

CHECK on `workflow.workflowSetups.status`. Constants: `WORKFLOW_SETUP_STATUS` → `draft`, `published`.

---

## Vendor invitation (RFP)

Enum `forms.vendor_invitation_status`. Constants: `RFP_VENDOR_INVITATION_STATUS` in `rfp-status.ts`.

Values: `open`, `invited`, `viewed`, `responded`, `declined`, `expired`.

---

## Cross-domain pitfalls

| Pitfall | Detail |
|---------|--------|
| `referback` vs `refer_back` | Approval CHECK uses `referback`; RFP enum uses `refer_back` |
| `reject` vs `rejected` | Migrated V47; history rows may still have old values |
| `pending approval` vs `pending_approval` | Prisma enum maps spaced labels to underscored DB values |
| Magic strings in services | Prefer `@clm/workflow` or domain constant files above |

---

## Related code

| Area | Path |
|------|------|
| Shared workflow constants | `libs/workflow/src/lib/constants/status.ts` |
| RFP statuses | `apps/client-api/src/app/rfp/rfp-status.ts` |
| Proposal / evaluation | `apps/client-api/src/app/proposal-evaluation/proposal-evaluation.constants.ts` |
| Repository lifecycle | `apps/client-api/src/app/contract-management/common/contract-status.ts` |
| Refer-back resubmit (unified) | `apps/client-api/src/app/common/refer-back-resubmit/apply-referback-resubmit.ts` |
| UI status tones | `apps/client-web/src/contract/contract-status.ts` |

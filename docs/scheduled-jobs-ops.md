# Scheduled jobs operations

Per-record SLA, contract, delegate, and RFP open/close jobs use **EventBridge Scheduler → SQS → scheduled-jobs-worker**. HTTP cron remains a batch fallback. The worker Lambda must have the same scheduler env (`SCHEDULER_ENABLED`, queue ARN, role ARN, group name) and IAM as client-api so auto-approve can create the next level's schedule. When SLA auto-approve completes the last level (form → `completed`), the worker invokes the client-api Lambda (`CLIENT_API_FUNCTION_ARN`, event `initiate-online-final`) to start Online final countersignature — the worker itself has no app secrets or documents S3.

RFP:

- `rfp-open` fires at UTC midnight of `submissionStartDate`
- `rfp-close` fires at UTC midnight of the day after `submissionDeadline` (deadline date stays open)
- Created on publish (final approve or workflow bypass) and on extend-deadline; cancelled on reject

## Manual cron fallback

When `SCHEDULER_ENABLED=false` (local) or schedules are missing / failed to create:

```http
POST /api/cron/sla-auto-approve
POST /api/cron/sla-escalate
POST /api/cron/delegate-mappings/expire
POST /api/cron/contract-repository/expire
POST /api/cron/contract-repository/activate-upcoming
POST /api/cron/rfp/open-invitations
POST /api/cron/rfp/close-submissions
```

Header: `x-cron-secret: <CRON_SECRET>` (see client-api env).

These run the same `run()` batch scans as before; safe to run repeatedly (idempotent row checks). RFP open/close jobs are also created as EventBridge one-shots (`rfp-open`, `rfp-close`) on publish and extend.

## One-time backfill

After enabling scheduler in a deployed environment:

```bash
SCHEDULER_ENABLED=true \
SCHEDULED_JOBS_QUEUE_ARN=... \
SCHEDULER_TO_SQS_ROLE_ARN=... \
SCHEDULER_GROUP_NAME=... \
CLIENT_SLUG=acme \
DATABASE_URL=... \
npx tsx apps/client-api/src/scripts/backfill-scheduled-jobs.ts
```

Future-due rows only; overdue rows are picked up via manual cron.

## DLQ replay

1. Inspect DLQ: `{client}-scheduled-jobs-dlq` (see CloudFormation outputs).
2. Fix root cause (worker error, DB connectivity, bad message).
3. Redrive messages to the primary queue from the AWS console, or re-run manual cron for affected records.
4. Worker uses `reportBatchItemFailures`; transient errors retry up to `maxReceiveCount` (5) before DLQ.

## Monitoring

- **Scheduler:** CloudWatch metrics for `AWS/Scheduler` (invocations, failures).
- **SQS:** `ApproximateNumberOfMessagesVisible` on primary queue and DLQ.
- **Lambda:** `scheduled-jobs-worker` errors and duration.

## Local development

Set `SCHEDULER_ENABLED=false` in `.env`. Use HTTP cron endpoints after actions that would create schedules in prod.

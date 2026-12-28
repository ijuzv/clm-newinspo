import { Injectable, Logger } from '@nestjs/common';
import {
  AdminNotificationService,
  AdminNotificationType,
} from '@clm/notification-admin';
import { RecipientType } from '@clm/notification-core';
import { AdminPrismaService } from '@clm/admin-database';
import { ApiError } from '../common/api-error.js';
import { adminWebUrl } from '../common/admin-web-url.js';
import { ROLE_CODES } from '../common/constants.js';
import { emailsForRole } from '../common/emails-for-role.js';

function ok(message: string) {
  return { success: true as const, message };
}

function displayName(
  profile: { firstName: string; lastName: string } | null,
) {
  const name = [profile?.firstName, profile?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  return name || 'Unknown user';
}

const INFRA_REQUIRED: Array<[string, string]> = [
  ['awsRegion', 'AWS region'],
  ['stackName', 'CloudFormation stack name'],
  ['apiGatewayId', 'API Gateway ID'],
  ['apiFunctionName', 'API Lambda function name'],
  ['apiUrl', 'API base URL'],
  ['webUrl', 'Web app URL'],
  ['dbClusterIdentifier', 'Aurora DB cluster identifier'],
  ['databaseSecretArn', 'Database secret ARN'],
  ['applicationSecretArn', 'Application secret ARN'],
  ['s3BucketName', 'S3 bucket name'],
  ['sqsQueueName', 'SQS queue name'],
  ['sqsDlqName', 'SQS DLQ name'],
  ['cloudfrontDistributionId', 'CloudFront distribution ID'],
];

function infraText(infra: Record<string, unknown>, key: string) {
  const value = infra[key];
  return typeof value === 'string' ? value.trim() : '';
}

function assertHttps(value: string, label: string) {
  try {
    if (new URL(value).protocol !== 'https:') throw new Error('bad');
  } catch {
    throw new ApiError('VALIDATION_ERROR', `${label} must start with https://.`);
  }
}

function assertInfra(stage: string, infra: unknown) {
  if (stage !== 'dev' && stage !== 'prod') {
    throw new ApiError('VALIDATION_ERROR', 'Stage must be dev or prod.');
  }
  if (!infra || typeof infra !== 'object') {
    throw new ApiError('VALIDATION_ERROR', 'Infrastructure details are required.');
  }
  const row = infra as Record<string, unknown>;
  for (const [key, label] of INFRA_REQUIRED) {
    if (!infraText(row, key)) {
      throw new ApiError('VALIDATION_ERROR', `${label} is required.`);
    }
  }
  if (!/^[a-z]{2}-[a-z]+-\d+$/.test(infraText(row, 'awsRegion'))) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'AWS region must look like ap-southeast-2.',
    );
  }
  assertHttps(infraText(row, 'apiUrl'), 'API base URL');
  assertHttps(infraText(row, 'webUrl'), 'Web app URL');
  const secret = /^arn:aws:secretsmanager:[a-z0-9-]+:\d{12}:secret:.+/i;
  if (!secret.test(infraText(row, 'databaseSecretArn'))) {
    throw new ApiError('VALIDATION_ERROR', 'Database secret ARN is invalid.');
  }
  if (!secret.test(infraText(row, 'applicationSecretArn'))) {
    throw new ApiError('VALIDATION_ERROR', 'Application secret ARN is invalid.');
  }
  const bedrock = infraText(row, 'bedrockInferenceProfileArn');
  if (bedrock && !/^arn:aws:bedrock:/i.test(bedrock)) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Bedrock inference profile ARN is invalid.',
    );
  }
}

export type ProvisioningTab = 'queue' | 'mine' | 'all' | 'completed';

export type ProvisioningActionType =
  | 'claim'
  | 'reassign'
  | 'update_step'
  | 'complete';

const TENANT_PROVISIONINGS_STATUS = {
  PENDING: 'pending',
  INPROGRESS: 'inprogress',
  CLARIFICATION: 'clarification',
  COMPLETED: 'completed',
} as const;

const STEP_STATUSES = new Set([
  'pending',
  'in_progress',
  'blocked',
  'completed',
]);

@Injectable()
export class ProvisioningService {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(
    private readonly db: AdminPrismaService,
    private readonly notifications: AdminNotificationService,
  ) {}

  async list(
    tab: ProvisioningTab,
    actorId: string,
    opts: { search?: string; isAdmin: boolean },
  ) {
    const where: Record<string, unknown> = {};
    if (tab === 'all') {
      if (!opts.isAdmin) {
        throw new ApiError('FORBIDDEN', 'All tab is admin-only.');
      }
    } else if (tab === 'queue') {
      where.status = TENANT_PROVISIONINGS_STATUS.PENDING;
      where.claimedBy = null;
    } else if (tab === 'mine') {
      where.claimedBy = actorId;
    } else if (tab === 'completed') {
      where.status = TENANT_PROVISIONINGS_STATUS.COMPLETED;
    }

    const search = opts.search?.trim();
    const rows = await this.db.tenantProvisioning.findMany({
      where: {
        ...where,
        ...(search
          ? {
              tenant: {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { slug: { contains: search, mode: 'insensitive' } },
                  { displayId: { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      },
      include: {
        tenant: {
          include: {
            region: { select: { code: true, name: true } },
          },
        },
        steps: { select: { id: true, status: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.map((row) => {
      const total = row.steps.length;
      const done = row.steps.filter((s) => s.status === 'completed').length;
      return {
        id: row.id,
        status: row.status,
        claimedBy: row.claimedBy,
        claimedAt: row.claimedAt,
        canComplete: row.canComplete,
        completedAt: row.completedAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        stepProgress: { done, total },
        tenant: {
          id: row.tenant.id,
          displayId: row.tenant.displayId,
          name: row.tenant.name,
          email: row.tenant.email,
          slug: row.tenant.slug,
          status: row.tenant.status,
          region: row.tenant.region,
        },
      };
    });
  }

  async getById(id: string, actorId?: string) {
    const row = await this.db.tenantProvisioning.findUnique({
      where: { id },
      include: {
        tenant: {
          include: {
            region: true,
          },
        },
        steps: {
          include: {
            stepDef: true,
            logs: { orderBy: { createdAt: 'desc' }, take: 50 },
          },
          orderBy: { stepDef: { sortOrder: 'asc' } },
        },
        stepLogs: { orderBy: { createdAt: 'desc' }, take: 100 },
      },
    });
    if (!row) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Provisioning job not found.');
    }
    const isMine = Boolean(actorId && row.claimedBy === actorId);
    const hasClaimLog = row.stepLogs.some((log) => log.toStatus === 'claimed');
    const hasReassignLog = row.stepLogs.some(
      (log) =>
        log.toStatus === 'reassigned' ||
        (log.reason?.startsWith('Reassigned to ') ?? false),
    );
    const actorIds = [
      ...new Set(
        [...row.stepLogs.map((log) => log.actedBy), row.claimedBy].filter(
          (id): id is string => Boolean(id),
        ),
      ),
    ];
    const actors = actorIds.length
      ? await this.db.userProfile.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const actorNames = new Map(
      actors.map((actor) => [actor.id, displayName(actor)]),
    );
    const stepLogs = row.stepLogs.map((log) => ({
      ...log,
      actorName: log.actedBy
        ? (actorNames.get(log.actedBy) ?? 'Unknown user')
        : 'Unknown user',
    }));
    if (!hasClaimLog && !hasReassignLog && row.claimedBy && row.claimedAt) {
      stepLogs.push({
        id: `claimed:${row.id}`,
        stepId: row.steps[0]?.id ?? row.id,
        provisioningId: row.id,
        fromStatus: 'pending',
        toStatus: 'claimed',
        actedBy: row.claimedBy,
        reason: null,
        createdAt: row.claimedAt,
        actorName: actorNames.get(row.claimedBy) ?? 'Unknown user',
      });
      stepLogs.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      );
    }
    return {
      ...row,
      stepLogs,
      isMine,
      canUpdateSteps: isMine && row.status !== 'completed',
    };
  }

  async runAction(
    id: string,
    type: ProvisioningActionType,
    actorId: string,
    opts: {
      isAdmin: boolean;
      userId?: string;
      stepId?: string;
      status?: string;
      reason?: string;
      message?: string;
      stage?: string;
      infra?: any;
    },
  ) {
    if (type === 'claim') return this.claim(id, actorId);
    if (type === 'reassign') {
      if (!opts.isAdmin) {
        throw new ApiError('FORBIDDEN', 'Only super admin can reassign.');
      }
      const userId = opts.userId?.trim();
      if (!userId) {
        throw new ApiError('VALIDATION_ERROR', 'userId is required.');
      }
      return this.reassign(id, userId, actorId);
    }
    if (type === 'update_step') {
      const stepId = opts.stepId?.trim();
      const status = opts.status?.trim();
      if (!stepId || !status) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'stepId and status are required.',
        );
      }
      return this.updateStep(id, stepId, status, actorId, opts.reason);
    }
    if (type === 'complete') {
      return this.complete(id, actorId, opts);
    }
    throw new ApiError('VALIDATION_ERROR', `Unknown action type: ${type}`);
  }

  /** Called from approve — create job + pending steps from catalog. */
  async createForTenant(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx: any,
    tenantId: string,
    actorId: string,
  ) {
    const defs = await tx.provisioningStepDef.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    if (defs.length === 0) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'No provisioning step definitions configured.',
      );
    }
    const existing = await tx.tenantProvisioning.findUnique({
      where: { tenantId },
    });
    if (existing) return existing;

    return tx.tenantProvisioning.create({
      data: {
        tenantId,
        status: 'pending',
        createdBy: actorId,
        updatedBy: actorId,
        steps: {
          create: defs.map((d: { id: string }) => ({
            stepDefId: d.id,
            status: 'pending',
            createdBy: actorId,
            updatedBy: actorId,
          })),
        },
      },
    });
  }

  private async claim(id: string, actorId: string) {
    const job = await this.requireJob(id);
    if (job.claimedBy) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Provisioning job is already claimed.',
      );
    }
    if (job.status !== 'pending') {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Cannot claim job in status ${job.status}.`,
      );
    }
    const firstStep = await this.db.tenantProvisioningStep.findFirst({
      where: { provisioningId: id },
    });
    await this.db.$transaction(async (tx) => {
      await tx.tenantProvisioning.update({
        where: { id },
        data: {
          claimedBy: actorId,
          claimedAt: new Date(),
          status: 'inprogress',
          updatedBy: actorId,
        },
      });
      if (firstStep) {
        await tx.tenantProvisioningStepLog.create({
          data: {
            provisioningId: id,
            stepId: firstStep.id,
            fromStatus: job.status,
            toStatus: 'claimed',
            actedBy: actorId,
          },
        });
      }
    });
    return ok('Provisioning job claimed.');
  }

  private async reassign(id: string, userId: string, actorId: string) {
    const job = await this.requireJob(id);
    if (job.status === 'completed') {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Cannot reassign a completed job.',
      );
    }
    const profile = await this.db.userProfile.findUnique({
      where: { id: userId },
    });
    if (!profile) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Assignee user not found.');
    }
    await this.db.tenantProvisioning.update({
      where: { id },
      data: {
        claimedBy: userId,
        claimedAt: new Date(),
        status: job.status === 'pending' ? 'inprogress' : job.status,
        updatedBy: actorId,
      },
    });
    const firstStep = await this.db.tenantProvisioningStep.findFirst({
      where: { provisioningId: id },
      orderBy: { stepDef: { sortOrder: 'asc' } },
    });
    if (firstStep) {
      await this.db.tenantProvisioningStepLog.create({
        data: {
          provisioningId: id,
          stepId: firstStep.id,
          fromStatus: job.status,
          toStatus: 'reassigned',
          actedBy: actorId,
          reason: displayName(profile),
        },
      });
    }
    return ok('Provisioning job reassigned.');
  }

  private async updateStep(
    provisioningId: string,
    stepId: string,
    toStatus: string,
    actorId: string,
    reason?: string,
  ) {
    if (!STEP_STATUSES.has(toStatus)) {
      throw new ApiError('VALIDATION_ERROR', `Invalid step status: ${toStatus}`);
    }
    const job = await this.requireJob(provisioningId);
    if (job.status === 'completed') {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Cannot update steps on a completed job.',
      );
    }
    if (job.claimedBy !== actorId) {
      throw new ApiError(
        'FORBIDDEN',
        'Only the assignee can update steps on this job.',
      );
    }
    const step = await this.db.tenantProvisioningStep.findFirst({
      where: { id: stepId, provisioningId },
    });
    if (!step) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Provisioning step not found.');
    }

    const leavingCompleted = step.status === 'completed' && toStatus !== 'completed';
    const reportingIssue = toStatus === 'blocked';
    if ((leavingCompleted || reportingIssue) && !reason?.trim()) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'reason is required when leaving completed or reporting an issue.',
      );
    }

    await this.db.$transaction(async (tx) => {
      await tx.tenantProvisioningStep.update({
        where: { id: stepId },
        data: {
          status: toStatus,
          issueNote: reportingIssue ? reason!.trim() : step.issueNote,
          completedAt: toStatus === 'completed' ? new Date() : null,
          completedBy: toStatus === 'completed' ? actorId : null,
          updatedBy: actorId,
        },
      });
      await tx.tenantProvisioningStepLog.create({
        data: {
          stepId,
          provisioningId,
          fromStatus: step.status,
          toStatus,
          actedBy: actorId,
          reason: reason?.trim() || null,
        },
      });

      const steps = await tx.tenantProvisioningStep.findMany({
        where: { provisioningId },
        select: { status: true },
      });
      const allDone = steps.every((s) => s.status === 'completed');
      const reopen = leavingCompleted;

      await tx.tenantProvisioning.update({
        where: { id: provisioningId },
        data: {
          canComplete: allDone,
          status: reopen
            ? 'inprogress'
            : job.status === 'pending'
              ? 'inprogress'
              : job.status,
          updatedBy: actorId,
        },
      });
    });

    return ok('Provisioning step updated.');
  }

  private async complete(
    id: string,
    actorId: string,
    opts?: { message?: string; stage?: string; infra?: any },
  ) {
    const job = await this.getById(id, actorId);
    if (!job.canComplete) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'All steps must be completed before finishing provisioning.',
      );
    }
    if (job.status === 'completed') {
      throw new ApiError('VALIDATION_ERROR', 'Job already completed.');
    }
    if (job.claimedBy !== actorId) {
      throw new ApiError(
        'FORBIDDEN',
        'Only the assignee can complete this job.',
      );
    }

    const stage = opts?.stage?.trim() || 'dev';
    const infra = opts?.infra;
    assertInfra(stage, infra);

    await this.db.$transaction(async (tx) => {
      await tx.tenantProvisioning.update({
        where: { id },
        data: {
          status: 'completed',
          completedAt: new Date(),
          updatedBy: actorId,
        },
      });
      await tx.tenant.update({
        where: { id: job.tenantId },
        data: {
          status: 'provisioned',
          actionBy: actorId,
          actionAt: new Date(),
          updatedBy: actorId,
        },
      });
      await tx.tenantStatusHistory.create({
        data: {
          tenantId: job.tenantId,
          fromStatus: job.tenant.status,
          toStatus: 'provisioned',
          actedBy: actorId,
          reason:
            opts?.message?.trim() ||
            'Infrastructure provisioning completed with CloudFormation outputs.',
        },
      });

      // Upsert Client in public.Client
      const client = await tx.client.upsert({
        where: { slug: job.tenant.slug },
        create: {
          slug: job.tenant.slug,
          name: job.tenant.name,
          region: job.tenant.region?.code ?? 'ap-southeast-2',
          status: 'provisioned',
        },
        update: {
          name: job.tenant.name,
          region: job.tenant.region?.code ?? 'ap-southeast-2',
        },
      });

      // Upsert TenantInfrastructure if infra provided
      if (infra) {
        await tx.tenantInfrastructure.upsert({
          where: {
            clientId_stage: {
              clientId: client.id,
              stage,
            },
          },
          create: {
            clientId: client.id,
            stage,
            awsRegion:
              infra.awsRegion?.trim() ||
              job.tenant.region?.code ||
              'ap-southeast-2',
            ecsClusterName: infra.ecsClusterName?.trim() || null,
            ecsServiceName: infra.ecsServiceName?.trim() || null,
            apiGatewayId: infra.apiGatewayId?.trim() || null,
            apiGatewayStage: infra.apiGatewayStage?.trim() || '$default',
            apiFunctionName: infra.apiFunctionName?.trim() || null,
            dbClusterIdentifier: infra.dbClusterIdentifier?.trim() || null,
            s3BucketName: infra.s3BucketName?.trim() || null,
            sqsQueueName: infra.sqsQueueName?.trim() || null,
            sqsDlqName: infra.sqsDlqName?.trim() || null,
            cloudfrontDistributionId:
              infra.cloudfrontDistributionId?.trim() || null,
            bedrockInferenceProfileArn:
              infra.bedrockInferenceProfileArn?.trim() || null,
            databaseSecretArn: infra.databaseSecretArn?.trim() || null,
            applicationSecretArn: infra.applicationSecretArn?.trim() || null,
          },
          update: {
            awsRegion:
              infra.awsRegion?.trim() ||
              job.tenant.region?.code ||
              'ap-southeast-2',
            ecsClusterName: infra.ecsClusterName?.trim() || null,
            ecsServiceName: infra.ecsServiceName?.trim() || null,
            apiGatewayId: infra.apiGatewayId?.trim() || null,
            apiGatewayStage: infra.apiGatewayStage?.trim() || '$default',
            apiFunctionName: infra.apiFunctionName?.trim() || null,
            dbClusterIdentifier: infra.dbClusterIdentifier?.trim() || null,
            s3BucketName: infra.s3BucketName?.trim() || null,
            sqsQueueName: infra.sqsQueueName?.trim() || null,
            sqsDlqName: infra.sqsDlqName?.trim() || null,
            cloudfrontDistributionId:
              infra.cloudfrontDistributionId?.trim() || null,
            bedrockInferenceProfileArn:
              infra.bedrockInferenceProfileArn?.trim() || null,
            databaseSecretArn: infra.databaseSecretArn?.trim() || null,
            applicationSecretArn: infra.applicationSecretArn?.trim() || null,
          },
        });

        const app = await tx.application.findFirst({ select: { id: true } });
        if (app) {
          const region =
            infra.awsRegion?.trim() ||
            job.tenant.region?.code ||
            'ap-southeast-2';
          const stackName =
            infra.stackName?.trim() ||
            `${stage}-${region.replace(/-/g, '')}-${job.tenant.slug}-clm`;
          const apiUrl =
            infra.apiUrl?.trim() ||
            (infra.apiGatewayId
              ? `https://${infra.apiGatewayId}.execute-api.${region}.amazonaws.com`
              : null);
          const webUrl =
            infra.webUrl?.trim() ||
            (job.tenant.domain ? `https://${job.tenant.domain}` : null);

          await tx.clientStack.upsert({
            where: {
              clientId_applicationId_stage: {
                clientId: client.id,
                applicationId: app.id,
                stage,
              },
            },
            create: {
              clientId: client.id,
              applicationId: app.id,
              stage,
              stackName,
              apiUrl,
              webUrl,
              region,
              status: 'active',
            },
            update: {
              stackName,
              apiUrl,
              webUrl,
              region,
              status: 'active',
            },
          });

          await tx.metadata.upsert({
            where: {
              clientId_applicationId_key: {
                clientId: client.id,
                applicationId: app.id,
                key: `cdk_outputs_${stage}`,
              },
            },
            create: {
              clientId: client.id,
              applicationId: app.id,
              key: `cdk_outputs_${stage}`,
              value: infra as any,
            },
            update: {
              value: infra as any,
            },
          });
        }
      }
    });

    const superAdmins = await emailsForRole(this.db, ROLE_CODES.SUPER_ADMIN);
    const recipients = superAdmins.map((email) => ({
      type: RecipientType.EMAIL,
      ref: email,
    }));
    if (recipients.length === 0) {
      this.logger.error(
        `No active ${ROLE_CODES.SUPER_ADMIN} users for ${AdminNotificationType.TENANT_PROVISIONED}; mail not queued`,
      );
    } else {
      await this.notifications.emit({
        type: AdminNotificationType.TENANT_PROVISIONED,
        recipients,
        context: {
          name: job.tenant.name,
          displayId: job.tenant.displayId,
          slug: job.tenant.slug,
          email: job.tenant.email,
          region: job.tenant.region?.name,
          actionUrl: adminWebUrl('/organizations/activation'),
          actionLabel: 'Activate Tenant',
        },
        idempotencyKey: `tenant.provisioned:${job.tenantId}`,
      });
    }

    return ok('Provisioning completed. Tenant is ready to activate.');
  }

  private async requireJob(id: string) {
    const job = await this.db.tenantProvisioning.findUnique({ where: { id } });
    if (!job) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Provisioning job not found.');
    }
    return job;
  }
}

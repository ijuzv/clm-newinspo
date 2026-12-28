import { z } from 'zod';

export const automationPartySchema = z.enum([
  'doer',
  'submitter',
  'doer_and_submitter',
  'role',
  'specific_user',
]);

export const notifyTargetSchema = z.enum(['requestor', 'next_level_approvers']);

export const stepAutomationSchema = z.object({
  mailNotification: z.boolean().optional(),
  notifyTargets: z.array(notifyTargetSchema).optional(),
  notifyTo: automationPartySchema.optional(),
  notifyRoleCode: z.string().optional(),
  notifyUserId: z.string().optional(),
  digitalSign: z.boolean().optional(),
  witness: z.boolean().optional(),
  signers: automationPartySchema.optional(),
  signerRoleCode: z.string().optional(),
  signerUserId: z.string().optional(),
});

export const groupApproverModeSchema = z.enum([
  'anyone',
  'everyone',
  'majority',
]);
export const slaMissActionSchema = z.enum([
  'auto_approve',
  'escalate_reporting_manager',
]);
export const referbackResumeSchema = z.enum(['resume', 'restart']);
export const slaDurationUnitSchema = z.enum(['minutes', 'hours', 'days']);

export const stepActionConfigSchema = z.object({
  delegation: z
    .object({
      enabled: z.boolean(),
    })
    .optional(),
  approve: z
    .object({
      slaEnabled: z.boolean().optional(),
      slaDuration: z.number().optional(),
      slaUnit: slaDurationUnitSchema.optional(),
      slaHours: z.number().optional(),
      onSlaMiss: slaMissActionSchema.optional(),
      groupApprover: groupApproverModeSchema.optional(),
      commentsRequired: z.boolean().optional(),
      questionnaireRequired: z.boolean().optional(),
      questionnaireFormId: z.string().optional(),
    })
    .optional(),
  reject: z
    .object({
      endEntireFlow: z.boolean().optional(),
      commentsRequired: z.boolean().optional(),
      questionnaireRequired: z.boolean().optional(),
      questionnaireFormId: z.string().optional(),
    })
    .optional(),
  referback: z
    .object({
      enabled: z.boolean().optional(),
      resumeMode: referbackResumeSchema.optional(),
      commentsRequired: z.boolean().optional(),
    })
    .optional(),
});

export const workflowMetaFormSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  formId: z.string().nullable().optional(),
  status: z.enum(['draft', 'published']).optional(),
});

export type WorkflowMetaFormValues = z.infer<typeof workflowMetaFormSchema>;

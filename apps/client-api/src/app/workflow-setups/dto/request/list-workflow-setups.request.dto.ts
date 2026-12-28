import { WORKFLOW_SETUP_STATUS, type WorkflowSetupStatus } from '@clm/workflow';

export type WorkflowSetupListStatus = WorkflowSetupStatus | 'inactive';

export const WORKFLOW_SETUP_LIST_STATUS = {
  ...WORKFLOW_SETUP_STATUS,
  INACTIVE: 'inactive',
} as const;

export class ListWorkflowSetupsRequestDto {
  status?: WorkflowSetupListStatus;
  /** 1-based page; defaults to 1. */
  page?: number | string;
  /** Page size; defaults to 9, max 100. */
  limit?: number | string;
}

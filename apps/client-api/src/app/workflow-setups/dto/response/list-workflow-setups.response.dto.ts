import type { WorkflowSetupStatus } from '../request/save-workflow-setup.request.dto.js';

export class ListWorkflowSetupItemResponseDto {
  id!: string;
  name!: string;
  description!: string | null;
  status!: WorkflowSetupStatus | string;
  versionNumber!: number;
  formTemplateId!: string;
  formTemplate!: { id: string; title: string } | null;
  /** Form type code (e.g. contract, rfp) for Active-list badges. */
  formTypeCode!: string | null;
  /** Form type display name from formTypes. */
  formTypeName!: string | null;
  /**
   * True when the linked form template is currently Active
   * (published + isActive). Used for the Live/Active badge.
   */
  formIsActive!: boolean;
  /** Linked form last updated (proxy for mapped date). */
  formMappedAt!: string | null;
  levelCount!: number;
  createdAt!: string;
  updatedAt!: string;
  createdBy!: string | null;
  /** Display name from userProfiles (first + last). */
  createdByName!: string | null;
}

export class ListWorkflowSetupsResponseDto {
  data!: ListWorkflowSetupItemResponseDto[];
  total!: number;
  page!: number;
  limit!: number;
}

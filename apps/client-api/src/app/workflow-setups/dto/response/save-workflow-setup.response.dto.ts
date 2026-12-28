import type { WorkflowSetupStatus } from '../request/save-workflow-setup.request.dto.js';

export class SaveWorkflowSetupResponseDto {
  id!: string;
  name!: string;
  status!: WorkflowSetupStatus;
  versionNumber!: number;
  formTemplateId!: string;
  message!: string;
}

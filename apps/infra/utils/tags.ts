import { Tags, type Stack } from 'aws-cdk-lib';

export interface StandardTagProps {
  stageName: string;
  tenantId?: string;
  application?: string;
}

/**
 * Applies standard FinOps / Cost Allocation tags to a CDK Stack and its child resources.
 * Uses consistent lowercase keys for 'application' and 'environment' to prevent
 * AWS IAM case-insensitivity duplicate tag errors.
 */
export function applyStandardTags(stack: Stack, props: StandardTagProps) {
  const application = props.application ?? 'CLM';
  const stage = props.stageName;

  Tags.of(stack).add('application', application);
  Tags.of(stack).add('environment', stage);
  Tags.of(stack).add('ManagedBy', 'CDK');
  if (props.tenantId) {
    Tags.of(stack).add('TenantId', props.tenantId);
  }
}

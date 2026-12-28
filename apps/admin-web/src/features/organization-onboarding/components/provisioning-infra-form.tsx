import { useState } from 'react';
import {
  Button,
  Input,
  Select,
  TextArea,
} from '../../../components/ui/index.js';

export interface ProvisioningInfraValues {
  stage: string;
  awsRegion: string;
  stackName: string;
  apiGatewayId: string;
  apiFunctionName: string;
  apiUrl: string;
  webUrl: string;
  dbClusterIdentifier: string;
  databaseSecretArn: string;
  applicationSecretArn: string;
  s3BucketName: string;
  sqsQueueName: string;
  sqsDlqName: string;
  cloudfrontDistributionId: string;
  bedrockInferenceProfileArn: string;
  message: string;
}

const REGION = /^[a-z]{2}-[a-z]+-\d+$/;
const SECRET_ARN = /^arn:aws:secretsmanager:[a-z0-9-]+:\d{12}:secret:.+/i;
const BEDROCK_ARN = /^arn:aws:bedrock:/i;

function isHttps(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function validateInfra(values: Record<string, string>) {
  const errors: Record<string, string> = {};
  const need = (key: string, label: string) => {
    if (!values[key]?.trim()) errors[key] = `${label} is required.`;
  };
  need('awsRegion', 'AWS region');
  need('stackName', 'CloudFormation stack name');
  need('apiGatewayId', 'API Gateway ID');
  need('apiFunctionName', 'API Lambda function name');
  need('apiUrl', 'API base URL');
  need('webUrl', 'Web app URL');
  need('dbClusterIdentifier', 'Aurora DB cluster identifier');
  need('databaseSecretArn', 'Database secret ARN');
  need('applicationSecretArn', 'Application secret ARN');
  need('s3BucketName', 'S3 bucket name');
  need('sqsQueueName', 'SQS queue name');
  need('sqsDlqName', 'SQS DLQ name');
  need('cloudfrontDistributionId', 'CloudFront distribution ID');
  if (values.awsRegion?.trim() && !REGION.test(values.awsRegion.trim())) {
    errors.awsRegion = 'Use a region like ap-southeast-2.';
  }
  if (values.apiUrl?.trim() && !isHttps(values.apiUrl.trim())) {
    errors.apiUrl = 'API base URL must start with https://.';
  }
  if (values.webUrl?.trim() && !isHttps(values.webUrl.trim())) {
    errors.webUrl = 'Web app URL must start with https://.';
  }
  if (
    values.databaseSecretArn?.trim() &&
    !SECRET_ARN.test(values.databaseSecretArn.trim())
  ) {
    errors.databaseSecretArn = 'Enter a Secrets Manager ARN.';
  }
  if (
    values.applicationSecretArn?.trim() &&
    !SECRET_ARN.test(values.applicationSecretArn.trim())
  ) {
    errors.applicationSecretArn = 'Enter a Secrets Manager ARN.';
  }
  if (
    values.bedrockInferenceProfileArn?.trim() &&
    !BEDROCK_ARN.test(values.bedrockInferenceProfileArn.trim())
  ) {
    errors.bedrockInferenceProfileArn = 'Enter a Bedrock ARN, or leave this blank.';
  }
  return errors;
}

type Props = {
  tenantSlug: string;
  tenantName: string;
  regionCode?: string;
  submitting?: boolean;
  onSubmit: (data: { stage: string; infra: any; message?: string }) => void;
  onCancel: () => void;
};

export function ProvisioningInfraForm({
  tenantSlug,
  tenantName,
  regionCode = 'ap-southeast-2',
  submitting = false,
  onSubmit,
  onCancel,
}: Props) {
  const [stage, setStage] = useState('dev');
  const [awsRegion, setAwsRegion] = useState(regionCode);
  const [stackName, setStackName] = useState(
    `${stage}-${awsRegion.replace(/-/g, '')}-${tenantSlug}-clm`,
  );
  const [apiGatewayId, setApiGatewayId] = useState('');
  const [apiFunctionName, setApiFunctionName] = useState('');
  const [apiUrl, setApiUrl] = useState('');
  const [webUrl, setWebUrl] = useState('');
  const [dbClusterIdentifier, setDbClusterIdentifier] = useState('');
  const [databaseSecretArn, setDatabaseSecretArn] = useState('');
  const [applicationSecretArn, setApplicationSecretArn] = useState('');
  const [s3BucketName, setS3BucketName] = useState('');
  const [sqsQueueName, setSqsQueueName] = useState('');
  const [sqsDlqName, setSqsDlqName] = useState('');
  const [cloudfrontDistributionId, setCloudfrontDistributionId] = useState('');
  const [bedrockInferenceProfileArn, setBedrockInferenceProfileArn] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleStageChange = (newStage: string) => {
    setStage(newStage);
    if (!stackName || stackName.includes('-clm')) {
      setStackName(`${newStage}-${awsRegion.replace(/-/g, '')}-${tenantSlug}-clm`);
    }
  };

  const handleRegionChange = (newRegion: string) => {
    setAwsRegion(newRegion);
    if (!stackName || stackName.includes('-clm')) {
      setStackName(`${stage}-${newRegion.replace(/-/g, '')}-${tenantSlug}-clm`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validateInfra({
      awsRegion,
      stackName,
      apiGatewayId,
      apiFunctionName,
      apiUrl,
      webUrl,
      dbClusterIdentifier,
      databaseSecretArn,
      applicationSecretArn,
      s3BucketName,
      sqsQueueName,
      sqsDlqName,
      cloudfrontDistributionId,
      bedrockInferenceProfileArn,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    onSubmit({
      stage,
      message: message.trim() || undefined,
      infra: {
        stage,
        awsRegion: awsRegion.trim() || 'ap-southeast-2',
        stackName: stackName.trim() || undefined,
        apiGatewayId: apiGatewayId.trim() || undefined,
        apiFunctionName: apiFunctionName.trim() || undefined,
        apiUrl: apiUrl.trim() || undefined,
        webUrl: webUrl.trim() || undefined,
        dbClusterIdentifier: dbClusterIdentifier.trim() || undefined,
        databaseSecretArn: databaseSecretArn.trim() || undefined,
        applicationSecretArn: applicationSecretArn.trim() || undefined,
        s3BucketName: s3BucketName.trim() || undefined,
        sqsQueueName: sqsQueueName.trim() || undefined,
        sqsDlqName: sqsDlqName.trim() || undefined,
        cloudfrontDistributionId: cloudfrontDistributionId.trim() || undefined,
        bedrockInferenceProfileArn: bedrockInferenceProfileArn.trim() || undefined,
      },
    });
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        <p className="font-semibold">
          AWS CloudFormation Infrastructure Outputs for {tenantName} ({tenantSlug})
        </p>
        <p className="mt-0.5 text-blue-700 dark:text-blue-300">
          Paste the resource names, IDs, and secret ARNs generated by the CloudFormation / CDK deployment. These will be stored in the database and linked to this tenant stack.
        </p>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 max-h-[60vh] overflow-y-auto px-1 py-1">
        {/* Environment & Stack */}
        <div className="sm:col-span-2 font-semibold text-xs text-neutral-500 uppercase tracking-wider border-b border-[var(--admin-border)] pb-1">
          1. Environment & Stack Identification
        </div>

        <Select
          label="Target Stage"
          popoverLayer="modal"
          value={stage}
          onChange={handleStageChange}
          options={[
            { id: 'dev', label: 'Development (dev)' },
            { id: 'prod', label: 'Production (prod)' },
          ]}
        />

        <Input
          id="awsRegion"
          label="AWS Region"
          placeholder="ap-southeast-2"
          required
          error={errors.awsRegion}
          value={awsRegion}
          onChange={handleRegionChange}
        />

        <Input
          id="stackName"
          label="CloudFormation Stack Name"
          placeholder="e.g. dev-apsoutheast2-acme-clm"
          required
          error={errors.stackName}
          value={stackName}
          onChange={setStackName}
          className="sm:col-span-2"
        />

        {/* API & Compute */}
        <div className="sm:col-span-2 font-semibold text-xs text-neutral-500 uppercase tracking-wider border-b border-[var(--admin-border)] pb-1 mt-2">
          2. API & Compute
        </div>

        <Input
          id="apiGatewayId"
          label="HTTP API / API Gateway ID"
          placeholder="e.g. vwuz395jdf (ApiHttpApiId)"
          required
          error={errors.apiGatewayId}
          value={apiGatewayId}
          onChange={setApiGatewayId}
        />

        <Input
          id="apiFunctionName"
          label="API Lambda Function Name"
          placeholder="e.g. dev-apsoutheast2-acme-clm-ApiApiFunction..."
          required
          error={errors.apiFunctionName}
          value={apiFunctionName}
          onChange={setApiFunctionName}
        />

        <Input
          id="apiUrl"
          label="API Base URL"
          placeholder="e.g. https://acme-clm.dev-api.sstcloud.app/api"
          required
          error={errors.apiUrl}
          value={apiUrl}
          onChange={setApiUrl}
        />

        <Input
          id="webUrl"
          label="Web App URL"
          placeholder="e.g. https://acme-clm.dev.sstcloud.app"
          required
          error={errors.webUrl}
          value={webUrl}
          onChange={setWebUrl}
        />

        {/* Database & Secrets */}
        <div className="sm:col-span-2 font-semibold text-xs text-neutral-500 uppercase tracking-wider border-b border-[var(--admin-border)] pb-1 mt-2">
          3. Database & Secrets Manager
        </div>

        <Input
          id="dbClusterIdentifier"
          label="Aurora DB Cluster Identifier"
          placeholder="e.g. dev-apsoutheast2-acme-clm-databasepublicauroraclus..."
          required
          error={errors.dbClusterIdentifier}
          value={dbClusterIdentifier}
          onChange={setDbClusterIdentifier}
          className="sm:col-span-2"
        />

        <Input
          id="databaseSecretArn"
          label="Database Secret ARN"
          placeholder="arn:aws:secretsmanager:ap-southeast-2:324711057136:secret:dev-database-..."
          required
          error={errors.databaseSecretArn}
          value={databaseSecretArn}
          onChange={setDatabaseSecretArn}
          className="sm:col-span-2"
        />

        <Input
          id="applicationSecretArn"
          label="Application Secret ARN"
          placeholder="arn:aws:secretsmanager:ap-southeast-2:324711057136:secret:dev-app-..."
          required
          error={errors.applicationSecretArn}
          value={applicationSecretArn}
          onChange={setApplicationSecretArn}
          className="sm:col-span-2"
        />

        {/* Storage, Queues & CDN */}
        <div className="sm:col-span-2 font-semibold text-xs text-neutral-500 uppercase tracking-wider border-b border-[var(--admin-border)] pb-1 mt-2">
          4. Storage, Async Queues & CDN
        </div>

        <Input
          id="s3BucketName"
          label="S3 Documents Bucket Name"
          placeholder="e.g. dev-apsoutheast2-acme-clm-storagedocumentsbucket..."
          required
          error={errors.s3BucketName}
          value={s3BucketName}
          onChange={setS3BucketName}
          className="sm:col-span-2"
        />

        <Input
          id="sqsQueueName"
          label="SQS Document Queue Name / URL"
          placeholder="e.g. dev-apsoutheast2-acme-clm-AiWorkerDocumentQueue..."
          required
          error={errors.sqsQueueName}
          value={sqsQueueName}
          onChange={setSqsQueueName}
        />

        <Input
          id="sqsDlqName"
          label="SQS Document DLQ Name / ARN"
          placeholder="e.g. dev-apsoutheast2-acme-clm-AiWorkerDocDlq..."
          required
          error={errors.sqsDlqName}
          value={sqsDlqName}
          onChange={setSqsDlqName}
        />

        <Input
          id="cloudfrontDistributionId"
          label="CloudFront Distribution ID"
          placeholder="e.g. E2VGVR376SLQ7"
          required
          error={errors.cloudfrontDistributionId}
          value={cloudfrontDistributionId}
          onChange={setCloudfrontDistributionId}
        />

        <Input
          id="bedrockInferenceProfileArn"
          label="Bedrock Inference Profile ARN (Optional)"
          placeholder="arn:aws:bedrock:ap-southeast-2:..."
          error={errors.bedrockInferenceProfileArn}
          value={bedrockInferenceProfileArn}
          onChange={setBedrockInferenceProfileArn}
        />

        {/* Completion Note */}
        <div className="sm:col-span-2 font-semibold text-xs text-neutral-500 uppercase tracking-wider border-b border-[var(--admin-border)] pb-1 mt-2">
          5. DevOps Notes
        </div>

        <TextArea
          id="message"
          label="Completion Notes (Optional)"
          placeholder="Add any deployment observations or notes for the super admin..."
          rows={2}
          value={message}
          onChange={setMessage}
          className="sm:col-span-2"
        />
      </div>

      <div className="admin-cta-row justify-end pt-2 border-t border-[var(--admin-border)]">
        <Button
          type="button"
          variant="secondary"
          onPress={onCancel}
          isDisabled={submitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          isDisabled={submitting}
          isPending={submitting}
        >
          Save Infrastructure & Complete Provisioning
        </Button>
      </div>
    </form>
  );
}

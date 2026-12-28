import { NotificationChannelType } from '@clm/notification-core';
import { registerTemplates } from '../template-registry.js';
import { ADMIN_TEMPLATES } from './admin-templates.js';

export { ADMIN_TEMPLATES } from './admin-templates.js';

export const TENANT_TEMPLATES = [
  {
    key: 'tenant.contract.submitted',
    subject: 'Contract submitted: {{title}}',
    title: 'Contract submitted',
    body: 'Contract "{{title}}" has been submitted for review.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL, NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.contract.approved',
    subject: 'Contract approved: {{title}}',
    title: 'Contract approved',
    body: 'Good news — contract "{{title}}" was approved by {{approvedBy}}.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL, NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.contract.completed',
    subject: 'Contract completed: {{contract_id}} – {{vendor_name}}',
    title: 'Contract completed',
    body: 'Your contract ({{contract_id}}) with {{vendor_name}} has been fully approved.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL, NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.contract.executed',
    subject: 'Contract executed: {{contract_id}} – {{vendor_name}}',
    title: 'Contract executed',
    body: 'Your contract ({{contract_id}}) with {{vendor_name}} has been executed.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL, NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.contract.rejected',
    subject: 'Your Contract {{contract_id}} Has Been Rejected',
    title: 'Contract rejected',
    body: '<div><span style="font-size: 14px;">Dear Requester,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">We regret to inform you that your contract ({{contract_id}}) with {{vendor_name}}, submitted on {{submitted_date}}, has been rejected.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please find the reason for rejection below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You may review the comments and take any necessary action as applicable.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">Contract Approval System</span></div>',
    channels: [NotificationChannelType.EMAIL],
  },
  {
    key: 'tenant.contract.referred_back',
    subject:
      'Contract Referred Back for Revision – {{vendor_name}} ({{contract_id}})',
    title: 'Contract referred back',
    body: '<div><span style="font-size: 14px;">Dear Requester,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your contract ({{contract_id}}) with {{vendor_name}} has been referred back for revision.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason: {{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the comments provided, make the necessary updates, and resubmit the contract for approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">Contract Approval System</span></div>',
    channels: [NotificationChannelType.EMAIL],
  },
  {
    key: 'tenant.workflow.assigned',
    subject: 'Action required: {{workflowName}}',
    title: 'Approval needed',
    body: 'You have a new approval request for "{{workflowName}}".\n\nPlease review and take action when ready.\n\n{{action_link}}',
    channels: [
      NotificationChannelType.EMAIL,
      NotificationChannelType.IN_APP,
      NotificationChannelType.PUSH,
    ],
  },
  {
    key: 'tenant.signature.completed',
    subject: 'Signature completed',
    title: 'Signature completed',
    body: 'Signature for "{{title}}" has been completed.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL, NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.user.invited',
    subject: 'You are invited to CLM',
    title: 'Invitation',
    body: 'You have been invited to join CLM.\n\nFollow the link below to accept your invitation.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL],
  },
  {
    key: 'tenant.esign.invite',
    subject: 'Please sign: {{levelStepName}}',
    title: 'E-sign invitation',
    body: 'Hello {{name}},\n\nPlease sign as {{role}} ({{block}}).\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL],
  },
  {
    key: 'tenant.esign.declined',
    subject: 'Signature declined',
    title: 'E-sign declined',
    body: 'A signature was declined for this contract run.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL],
  },
  {
    key: 'tenant.esign.expired',
    subject: 'Signature expired',
    title: 'E-sign expired',
    body: 'A signature link expired for this contract run.\n\n{{action_link}}',
    channels: [NotificationChannelType.EMAIL],
  },
  {
    key: 'tenant.esign.level_completed',
    title: 'Approval level completed',
    body: 'An e-sign approval level has completed.',
    channels: [NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.esign.run_completed',
    title: 'E-sign run completed',
    body: 'All required signatures for this run are complete.',
    channels: [NotificationChannelType.IN_APP],
  },
  {
    key: 'tenant.email.test',
    subject: '{{subject}}',
    title: '{{subject}}',
    body: '{{body}}',
    channels: [NotificationChannelType.EMAIL],
  },
];

export function registerAdminTemplates(): void {
  registerTemplates(ADMIN_TEMPLATES);
}

export function registerTenantTemplates(): void {
  registerTemplates(TENANT_TEMPLATES);
}

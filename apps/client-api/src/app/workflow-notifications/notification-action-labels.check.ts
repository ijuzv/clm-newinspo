import { applyNotificationActionLabel } from './notification-action-labels.js';

const pending: Record<string, unknown> = {};
applyNotificationActionLabel(pending, 'pending');
if (pending.actionLabel !== 'Review Request') {
  throw new Error(`pending label, got ${String(pending.actionLabel)}`);
}

const closed: Record<string, unknown> = { actionLabel: 'Review contract' };
applyNotificationActionLabel(closed, 'vendor_submission_closed');
if (closed.actionLabel !== 'View RFP' || closed.hideActionButton === true) {
  throw new Error('submission closed should use a View RFP button');
}

const rejected: Record<string, unknown> = {};
applyNotificationActionLabel(rejected, 'rejected');
if (rejected.ctaBeforeSignoff !== true || rejected.actionLabel !== 'View Request') {
  throw new Error('rejected button should sit above Regards');
}

const onboard: Record<string, unknown> = {};
applyNotificationActionLabel(onboard, 'vendor_onboard');
if (onboard.skipShellCta !== true || onboard.actionLabel !== 'Sign In') {
  throw new Error('vendor onboard should keep the in-body Sign In only');
}

const completed: Record<string, unknown> = {};
applyNotificationActionLabel(completed, 'completed');
if (completed.actionLabel !== 'View Details') {
  throw new Error(`completed label, got ${String(completed.actionLabel)}`);
}

console.log('notification-action-labels.check: ok');

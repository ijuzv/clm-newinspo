import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';
import { money } from '../lib/format.js';
import type { Reimbursement } from '../lib/types.js';

type ActionKind = 'approve' | 'reject' | 'refer_back';

export function ReimbursementActionDialog({
  open,
  kind,
  row,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  kind: ActionKind | null;
  row: Reimbursement;
  onOpenChange: (open: boolean) => void;
  onConfirm: (comment: string) => void;
}) {
  const { t } = useTranslation();
  const [comment, setComment] = useState('');
  const [touched, setTouched] = useState(false);
  const trimmed = comment.trim();
  const requiresReason = kind === 'reject' || kind === 'refer_back';
  const showError = touched && requiresReason && !trimmed;

  if (!kind) return null;

  const titles: Record<ActionKind, string> = {
    approve: t('reimbursement:confirm.approveTitle'),
    reject: t('reimbursement:confirm.rejectTitle'),
    refer_back: t('reimbursement:confirm.referBackTitle'),
  };
  const confirms: Record<ActionKind, string> = {
    approve: t('reimbursement:actions.confirmApproval'),
    reject: t('reimbursement:actions.rejectRequest'),
    refer_back: t('reimbursement:actions.referBack'),
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setComment('');
          setTouched(false);
        }
        onOpenChange(next);
      }}
      title={titles[kind]}
      description={
        <div className="space-y-1 text-sm">
          <p className="font-mono text-brand">{row.requestNumber}</p>
          <p>
            {t(`reimbursement:types.${row.type}`)}
            <span className="text-brand-ink/35"> · </span>
            {money(row.amount, row.currency)}
          </p>
          {kind === 'approve' ? (
            <p className="text-brand-ink/55">
              {t('reimbursement:confirm.approveHint')}
            </p>
          ) : null}
        </div>
      }
      confirmLabel={confirms[kind]}
      cancelLabel={t('common:cancel')}
      variant={kind === 'approve' ? 'success' : 'destructive'}
      onConfirm={() => {
        setTouched(true);
        if (requiresReason && !trimmed) return false;
        onConfirm(trimmed);
        setComment('');
        setTouched(false);
        return true;
      }}
    >
      <div className="space-y-1">
        <label className="text-sm font-medium text-brand-ink">
          {requiresReason
            ? t('reimbursement:confirm.reasonRequired')
            : t('reimbursement:confirm.commentOptional')}
          {requiresReason ? (
            <span className="ms-0.5 text-danger" aria-hidden>
              *
            </span>
          ) : null}
        </label>
        <textarea
          className={`${umTextareaClass} ${
            showError ? 'border-danger' : ''
          }`}
          rows={3}
          value={comment}
          onBlur={() => setTouched(true)}
          onChange={(e) => setComment(e.target.value)}
          aria-required={requiresReason}
          aria-invalid={showError}
        />
        {showError ? (
          <p className="text-xs text-danger">
            {t('reimbursement:validation.reasonRequired')}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

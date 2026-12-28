import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Input } from '../../form-builder/ui/input.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { formatDate, formatDateTime } from '../../proposals/lib/format.js';
import { DetailItem, FormSection } from './procurement-ui.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';
import type {
  SimClarification,
  SimClarificationStatus,
  SimVendor,
} from '../lib/rfp-lifecycle-sim.js';

function VendorStatusPill({
  label,
  tone,
}: {
  label: string;
  tone: 'sky' | 'amber' | 'emerald' | 'default';
}) {
  const className = {
    sky: 'border-sky-200 bg-sky-50 text-sky-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-800',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    default: 'border-brand-border bg-brand-hover text-brand-ink/70',
  }[tone];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${className}`}
    >
      {label}
    </span>
  );
}

function vendorClarificationLabel(
  t: (key: string) => string,
  status: SimClarificationStatus,
) {
  return status === 'closed'
    ? t('rfp:sim.vendor.answered')
    : t('rfp:sim.vendor.pendingResponse');
}

export function RfpVendorOverview({
  vendor,
  clarifications,
  deadline,
  rfpId,
  onSubmitProposal,
  onRaiseClarification,
}: {
  vendor: SimVendor;
  clarifications: SimClarification[];
  deadline: string;
  rfpId: string;
  onSubmitProposal: () => void;
  onRaiseClarification: (input: {
    subject: string;
    question: string;
    attachmentName?: string | null;
  }) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const submitted = vendor.proposalStatus === 'submitted';
  const invited = vendor.invitationStatus !== 'not_invited';
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [detail, setDetail] = useState<SimClarification | null>(null);

  return (
    <div className="space-y-5">
      <FormSection title={t('rfp:sim.vendor.participation')}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <DetailItem
            label={t('rfp:sim.fields.invitation')}
            value={
              <VendorStatusPill
                label={
                  invited
                    ? t('rfp:sim.vendor.accepted')
                    : t('rfp:sim.invitation.not_invited')
                }
                tone={invited ? 'sky' : 'default'}
              />
            }
          />
          <DetailItem
            label={t('rfp:sim.fields.proposal')}
            value={
              <VendorStatusPill
                label={
                  submitted
                    ? t('rfp:sim.vendor.submitted')
                    : t('rfp:sim.vendor.notSubmitted')
                }
                tone={submitted ? 'emerald' : 'amber'}
              />
            }
          />
          <DetailItem
            label={t('rfp:fields.deadline')}
            value={formatDate(deadline)}
          />
          {submitted ? (
            <DetailItem
              label={t('rfp:sim.vendor.submittedOn')}
              value={formatDateTime(vendor.submittedAt)}
            />
          ) : null}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" disabled={!invited || submitted} onClick={onSubmitProposal}>
            {submitted
              ? t('rfp:sim.vendor.proposalSubmitted')
              : t('rfp:sim.vendor.submitProposal')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void navigate({ to: '/proposals/$rfpId', params: { rfpId } })
            }
          >
            {t('rfp:sim.vendor.goToProposal')}
          </Button>
        </div>
        <p className="mt-4 text-sm text-brand-ink/70">
          {t('rfp:sim.vendor.questionHint')}
        </p>
        <Button
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={() => setRaiseOpen(true)}
          disabled={!invited}
        >
          {t('rfp:sim.vendor.raiseClarification')}
        </Button>
      </FormSection>

      <FormSection title={t('rfp:sim.vendor.myClarifications')}>
        {clarifications.length ? (
          <SimTable
            headers={[
              t('rfp:sim.vendor.subject'),
              t('rfp:sim.vendor.status'),
              t('rfp:sim.vendor.updated'),
            ]}
          >
            {clarifications.map((item) => (
              <SimTableRow key={item.id}>
                <SimTd>
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => setDetail(item)}
                  >
                    {item.subject}
                  </button>
                </SimTd>
                <SimTd>
                  <VendorStatusPill
                    label={vendorClarificationLabel(t, item.status)}
                    tone={item.status === 'closed' ? 'emerald' : 'amber'}
                  />
                </SimTd>
                <SimTd>
                  {formatDate(item.respondedAt ?? item.askedAt)}
                </SimTd>
              </SimTableRow>
            ))}
          </SimTable>
        ) : (
          <p className="text-sm text-brand-muted">
            {t('rfp:sim.clarifications.empty')}
          </p>
        )}
      </FormSection>

      <RaiseClarificationDrawer
        open={raiseOpen}
        onClose={() => setRaiseOpen(false)}
        onSubmit={(input) => {
          onRaiseClarification(input);
          setRaiseOpen(false);
        }}
      />

      <RfpSideDrawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={t('rfp:sim.vendor.clarificationDetails')}
        description={detail?.subject}
      >
        {detail ? (
          <dl className="grid gap-4">
            <DetailItem
              label={t('rfp:sim.vendor.subject')}
              value={detail.subject}
            />
            <DetailItem
              label={t('rfp:sim.clarifications.question')}
              value={
                <span className="whitespace-pre-wrap">“{detail.question}”</span>
              }
            />
            <DetailItem
              label={t('rfp:sim.vendor.raisedDate')}
              value={formatDate(detail.askedAt)}
            />
            <DetailItem
              label={t('rfp:sim.vendor.status')}
              value={
                <VendorStatusPill
                  label={vendorClarificationLabel(t, detail.status)}
                  tone={detail.status === 'closed' ? 'emerald' : 'amber'}
                />
              }
            />
            {detail.attachmentName ? (
              <DetailItem
                label={t('rfp:sim.vendor.attachment')}
                value={detail.attachmentName}
              />
            ) : null}
            {detail.response ? (
              <>
                <DetailItem
                  label={t('rfp:sim.vendor.ownerResponse')}
                  value={
                    <span className="whitespace-pre-wrap">
                      “{detail.response}”
                    </span>
                  }
                />
                <DetailItem
                  label={t('rfp:sim.clarifications.respondedAt')}
                  value={formatDate(detail.respondedAt)}
                />
              </>
            ) : null}
          </dl>
        ) : null}
      </RfpSideDrawer>
    </div>
  );
}

function RaiseClarificationDrawer({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: {
    subject: string;
    question: string;
    attachmentName?: string | null;
  }) => void;
}) {
  const { t } = useTranslation();
  const [subject, setSubject] = useState('');
  const [question, setQuestion] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);

  function reset() {
    setSubject('');
    setQuestion('');
    setAttachmentName(null);
  }

  function close() {
    reset();
    onClose();
  }

  const canSubmit = subject.trim() && question.trim();

  return (
    <RfpSideDrawer
      open={open}
      onClose={close}
      title={t('rfp:sim.vendor.raiseClarification')}
      footer={
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={close}>
            {t('rfp:sim.actions.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={!canSubmit}
            onClick={() => {
              onSubmit({ subject, question, attachmentName });
              reset();
            }}
          >
            {t('rfp:sim.vendor.submitClarification')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="vendor-clarify-subject">
            {t('rfp:sim.vendor.subject')}
            <span className="ms-0.5 text-red-600" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="vendor-clarify-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vendor-clarify-question">
            {t('rfp:sim.clarifications.question')}
            <span className="ms-0.5 text-red-600" aria-hidden>
              *
            </span>
          </Label>
          <Textarea
            id="vendor-clarify-question"
            rows={5}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vendor-clarify-file">
            {t('rfp:sim.vendor.attachmentOptional')}
          </Label>
          <Input
            id="vendor-clarify-file"
            type="file"
            onChange={(e) =>
              setAttachmentName(e.target.files?.[0]?.name ?? null)
            }
          />
        </div>
      </div>
    </RfpSideDrawer>
  );
}

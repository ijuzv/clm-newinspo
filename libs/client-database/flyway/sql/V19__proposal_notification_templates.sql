-- V19__proposal_notification_templates.sql-- Theme: Proposal status, notification templates-- Original Flyway range: V121 through V127 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V121__proposal_status_need_clarification.sql  (Flyway V121)
--------------------------------------------------------------------------------

-- Proposal status: need_clarification (eval Q&A during evaluation)
-- Proposal evaluation clarifications: subject, document, per-row deadline

-- 1) Enum value on forms.proposal_status
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'forms'
          AND t.typname = 'proposal_status'
          AND e.enumlabel = 'need_clarification'
    ) THEN
        ALTER TYPE forms.proposal_status ADD VALUE 'need_clarification';
    END IF;
END
$$;

-- 2) proposalClarifications columns (matches Prisma schema)
ALTER TABLE forms."proposalClarifications"
    ADD COLUMN IF NOT EXISTS subject VARCHAR(255);

ALTER TABLE forms."proposalClarifications"
    ADD COLUMN IF NOT EXISTS "documentAttachmentId" UUID;

ALTER TABLE forms."proposalClarifications"
    ADD COLUMN IF NOT EXISTS "clarificationEndDate" DATE;

COMMENT ON COLUMN forms."proposalClarifications".subject
    IS 'Subject line for approver-requested clarification';

COMMENT ON COLUMN forms."proposalClarifications"."documentAttachmentId"
    IS 'Foreign key to fileAttachments for supporting document';

COMMENT ON COLUMN forms."proposalClarifications"."clarificationEndDate"
    IS 'Deadline for vendor to respond to this clarification';

-- 3) FK to fileAttachments
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_clarifications_document'
    ) THEN
        ALTER TABLE forms."proposalClarifications"
            ADD CONSTRAINT fk_proposal_clarifications_document
            FOREIGN KEY ("documentAttachmentId")
            REFERENCES forms."fileAttachments"(id)
            ON UPDATE NO ACTION
            ON DELETE SET NULL;
    END IF;
END
$$;

-- 4) Index for document lookups
CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_document
    ON forms."proposalClarifications" ("documentAttachmentId");

--------------------------------------------------------------------------------
-- ORIGINAL: V122__rfp_workflow_notification_templates.sql  (Flyway V122)
--------------------------------------------------------------------------------

-- ==========================================================
-- RFP publish-approval workflow notification templates
-- (rfp_pending, rfp_refer_back, rfp_rejected)
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'RFP Pending Approval',
    'rfp_pending',
    'Sent to pending approvers when an RFP enters or advances in the publish-approval workflow.',
    '"{{requestor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{submitted_date}}", "{{action_link}}", "{{sla}}"',
    TRUE
),
(
    'RFP Referred Back',
    'rfp_refer_back',
    'Sent to the requestor when an approver refers an RFP back.',
    '"{{user_name}}", "{{approver_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{referred_back_date}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Rejected',
    'rfp_rejected',
    'Sent to the requestor when an approver rejects an RFP.',
    '"{{user_name}}", "{{approver_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{rejected_date}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{user_name}}", "{{approver_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{referred_back_date}}", "{{action_link}}"'
WHERE code = 'rfp_refer_back';

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{user_name}}", "{{approver_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{rejected_date}}", "{{action_link}}"'
WHERE code = 'rfp_rejected';

INSERT INTO notifications."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'rfp_pending',
        'RFP Pending Approval Default Template',
        'RFP Pending Approval - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">An RFP submitted by {{requestor_name}} is pending your approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{sla}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can review and take action using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_refer_back',
        'RFP Referred Back Default Template',
        'RFP Referred Back - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP has been referred back by {{approver_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Referred Back Date: {{referred_back_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please update and resubmit using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_rejected',
        'RFP Rejected Default Template',
        'RFP Rejected - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP has been rejected by {{approver_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Rejected Date: {{rejected_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please find the reason for rejection below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V123__proposal_award_notification_templates.sql  (Flyway V123)
--------------------------------------------------------------------------------

-- ==========================================================
-- Proposal award notification templates
-- (proposal_awarded, proposal_not_selected, contract_creation_required)
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'Proposal Awarded',
    'proposal_awarded',
    'Sent to the winning vendor when an RFP proposal is awarded.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{awarded_date}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Not Selected',
    'proposal_not_selected',
    'Sent individually to each non-winning vendor when an RFP proposal is awarded.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{action_link}}"',
    TRUE
),
(
    'Contract Creation Required',
    'contract_creation_required',
    'Sent to the RFP requestor after award — create contract for the awarded vendor.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{awarded_date}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{awarded_date}}", "{{action_link}}"'
WHERE code = 'proposal_awarded';

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{action_link}}"'
WHERE code = 'proposal_not_selected';

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{awarded_date}}", "{{action_link}}"'
WHERE code = 'contract_creation_required';

INSERT INTO notifications."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'proposal_awarded',
        'Proposal Awarded Default Template',
        'Proposal Awarded — {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Congratulations. Your proposal has been awarded for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Award Date: {{awarded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Comments:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view details using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'proposal_not_selected',
        'Proposal Not Selected Default Template',
        'Proposal Not Selected — {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Thank you for submitting your proposal for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">After careful evaluation, your proposal was not selected on this occasion. We appreciate your participation and encourage you to respond to future opportunities.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have any clarifications, please contact the procurement team through the usual support channels.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'contract_creation_required',
        'Contract Creation Required Default Template',
        'Contract Creation Required — {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor {{vendor_name}} has been awarded for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Award Date: {{awarded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Justification:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please proceed to create the contract for this RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V124__notification_proposal_declined.sql  (Flyway V124)
--------------------------------------------------------------------------------

-- ==========================================================
-- Proposal declined (vendor declines RFP invitation)
-- Matches emit context in build-proposal-declined-notification-context.ts
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'Proposal Declined',
    'proposal_declined',
    'Sent to the RFP requestor when a vendor declines an invitation.',
    '"{{recipient_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{rfp_label}}", "{{decline_reason}}", "{{submission_deadline}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{recipient_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{rfp_label}}", "{{decline_reason}}", "{{submission_deadline}}"'
WHERE code = 'proposal_declined';

INSERT INTO notifications."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'proposal_declined',
        'Proposal Declined Default Template',
        'Proposal Declined — {{rfp_label}}',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor {{vendor_name}} has declined the invitation for RFP {{rfp_label}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Decline Reason:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{decline_reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V125__notification_esign_expired.sql  (Flyway V125)
--------------------------------------------------------------------------------

-- ==========================================================
-- E-sign expired — type exists (V44); add params + default body
-- Placeholders match esign-notification.adapter mapExpiredContext
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'E-sign Expired',
    'esign_expired',
    'Sent when an e-sign link expires.',
    '"{{contract_id}}", "{{vendor_name}}", "{{requester_name}}", "{{expired_date}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{contract_id}}", "{{vendor_name}}", "{{requester_name}}", "{{expired_date}}", "{{action_link}}"'
WHERE code = 'esign_expired';

INSERT INTO notifications."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'esign_expired',
        'E-Sign Expired Default Template',
        'E-Signature Request Expired – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear User,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The e-signature request for contract {{contract_id}} has expired.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor: {{vendor_name}}</span></div><div><span style="font-size: 14px;">Requested By: {{requester_name}}</span></div><div><span style="font-size: 14px;">Expired Date: {{expired_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the contract and initiate a new e-signature request if needed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V126__evaluation_pending_notification_template.sql  (Flyway V126)
--------------------------------------------------------------------------------

-- ==========================================================
-- Proposal evaluation pending notification template
-- (evaluation_pending)
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'Evaluation Pending',
    'evaluation_pending',
    'Sent to pending evaluators when proposal evaluation starts or advances to the next level.',
    '"{{requestor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{evaluation_date}}", "{{action_link}}", "{{sla}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{requestor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{evaluation_date}}", "{{action_link}}", "{{sla}}"'
WHERE code = 'evaluation_pending';

INSERT INTO notifications."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'evaluation_pending',
        'Evaluation Pending Default Template',
        'Proposal Evaluation Pending — {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Proposal evaluation for RFP {{rfp_name}} ({{rfp_number}}), submitted by {{requestor_name}}, is pending your review.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Evaluation date: {{evaluation_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{sla}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the submitted proposals and take action using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V127__notification_templates_v56_style.sql  (Flyway V127)
--------------------------------------------------------------------------------

-- ==========================================================
-- Align V122–V126 default template bodies to V56 div/span style
-- (for environments where those migrations already ran)
-- ==========================================================

UPDATE notifications."notificationTemplates" nt
SET message = s.message
FROM (
    VALUES
    (
        'rfp_pending',
        $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">An RFP submitted by {{requestor_name}} is pending your approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{sla}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can review and take action using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_refer_back',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP has been referred back by {{approver_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Referred Back Date: {{referred_back_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please update and resubmit using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_rejected',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP has been rejected by {{approver_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Rejected Date: {{rejected_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please find the reason for rejection below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'proposal_awarded',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Congratulations. Your proposal has been awarded for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Award Date: {{awarded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Comments:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view details using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'proposal_not_selected',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Thank you for submitting your proposal for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">After careful evaluation, your proposal was not selected on this occasion. We appreciate your participation and encourage you to respond to future opportunities.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have any clarifications, please contact the procurement team through the usual support channels.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'contract_creation_required',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor {{vendor_name}} has been awarded for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Award Date: {{awarded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Justification:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please proceed to create the contract for this RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'proposal_declined',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor {{vendor_name}} has declined the invitation for RFP {{rfp_label}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Decline Reason:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{decline_reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'esign_expired',
        $html$<div><span style="font-size: 14px;">Dear User,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The e-signature request for contract {{contract_id}} has expired.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor: {{vendor_name}}</span></div><div><span style="font-size: 14px;">Requested By: {{requester_name}}</span></div><div><span style="font-size: 14px;">Expired Date: {{expired_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the contract and initiate a new e-signature request if needed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'evaluation_pending',
        $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Proposal evaluation for RFP {{rfp_name}} ({{rfp_number}}), submitted by {{requestor_name}}, is pending your review.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Evaluation date: {{evaluation_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{sla}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the submitted proposals and take action using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE nt."templateTypeId" = t.id
  AND nt."isDefault" = TRUE;

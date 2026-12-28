-- NDA notification templates
-- organisation_nda_uploaded: tenant admin first NDA → all vendors
-- organisation_nda_updated: tenant admin replaces the NDA → all vendors
-- vendor_nda_uploaded: vendor first signed NDA → tenant admin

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
    'Organisation NDA Uploaded',
    'organisation_nda_uploaded',
    'Sent to all vendors when the tenant admin uploads an NDA for the first time.',
    '"{{recipient_name}}", "{{file_name}}", "{{uploaded_date}}", "{{action_link}}"',
    TRUE
),
(
    'Organisation NDA Updated',
    'organisation_nda_updated',
    'Sent to all vendors when the tenant admin uploads a later NDA.',
    '"{{recipient_name}}", "{{file_name}}", "{{uploaded_date}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor NDA Uploaded',
    'vendor_nda_uploaded',
    'Sent to the tenant admin when a vendor uploads a signed NDA for the first time.',
    '"{{recipient_name}}", "{{vendor_name}}", "{{file_name}}", "{{uploaded_date}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{recipient_name}}", "{{file_name}}", "{{uploaded_date}}", "{{action_link}}"'
WHERE code IN ('organisation_nda_uploaded', 'organisation_nda_updated');

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{recipient_name}}", "{{vendor_name}}", "{{file_name}}", "{{uploaded_date}}", "{{action_link}}"'
WHERE code = 'vendor_nda_uploaded';

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'vendor_management'
  AND ntt.code IN (
      'organisation_nda_uploaded',
      'organisation_nda_updated',
      'vendor_nda_uploaded'
  );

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
        'organisation_nda_uploaded',
        'Organisation NDA Uploaded Template',
        'NDA uploaded — please review and sign',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">An NDA has been uploaded. Please review and sign it.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">File: {{file_name}}</span></div><div><span style="font-size: 14px;">Uploaded Date: {{uploaded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the NDA, sign it, and upload the signed copy using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'organisation_nda_updated',
        'Organisation NDA Updated Template',
        'NDA was updated — please review and sign',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The NDA was updated. Please use this latest version.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">File: {{file_name}}</span></div><div><span style="font-size: 14px;">Uploaded Date: {{uploaded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review this latest NDA, sign it, and upload the signed copy using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'vendor_nda_uploaded',
        'Vendor NDA Uploaded Template',
        '{{vendor_name}} uploaded an NDA',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{vendor_name}} has uploaded an NDA.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Vendor: {{vendor_name}}</span></div><div><span style="font-size: 14px;">File: {{file_name}}</span></div><div><span style="font-size: 14px;">Uploaded Date: {{uploaded_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can review the NDA using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;"><a href="{{action_link}}">{{action_link}}</a></span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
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

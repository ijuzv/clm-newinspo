-- V10__ai_contracts_delegate.sql-- Theme: AI seeds, contract repo, delegate lists-- Original Flyway range: V58 through V64 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V58__deactivate_ai_dashboard_intelligence.sql  (Flyway V58)
--------------------------------------------------------------------------------

-- Remove AI Dashboard / Intelligence from nav (soft-deactivate).

UPDATE "userAccess".modules
SET "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE code = 'ai_dashboard';

UPDATE "userAccess".components
SET "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE code = 'view_ai_dashboard_page';

UPDATE "userAccess".features
SET "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE code = 'intelligence';

--------------------------------------------------------------------------------
-- ORIGINAL: V59__move_ai_insights_to_overview.sql  (Flyway V59)
--------------------------------------------------------------------------------

-- Move AI Insights module under Overview (with Dashboard).

UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 2
FROM "userAccess".features f
WHERE m.code = 'ai_insights'
  AND f.code = 'overview';

UPDATE "userAccess".modules
SET "order" = 1
WHERE code = 'dashboard';

--------------------------------------------------------------------------------
-- ORIGINAL: V60__ai_dashboard_nlq_seed.sql  (Flyway V60)
--------------------------------------------------------------------------------

-- ============================================================
-- V50: AI Insights demo vendors (names only)
-- Seeds the 4 fixture vendors used by AI Insights so the
-- vendor dropdown / renewal outlook load names from DB.
-- Sentiment and feedback details remain fixture/mock data.
-- ============================================================

INSERT INTO master.organisations
(
    "organisationCode",
    "organisationName",
    "legalName",
    "tradeName",
    "organisationType",
    industry,
    description,
    email,
    phone,
    "contactPersonName",
    "websiteUrl",
    "addressLine1",
    "zipCode",
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    v.code,
    v.name,
    v.legal_name,
    v.trade_name,
    v.org_type,
    v.industry,
    v.description,
    v.email,
    v.phone,
    v.contact_person,
    v.website,
    v.address_line1,
    v.zip_code,
    TRUE,
    admin.id,
    admin.id
FROM (
    VALUES
        (
            'NEXUS',
            'Nexus Corp',
            'Nexus Corporation Limited',
            'Nexus',
            'vendor',
            'Logistics',
            'AI Insights demo vendor — Nexus Corp.',
            'contact@nexus.example.com',
            '+1-555-0101',
            'Nexus Contact',
            'https://www.nexus.example.com',
            '100 Logistics Way',
            '10001'
        ),
        (
            'APEX',
            'Apex Logistics',
            'Apex Logistics LLC',
            'Apex',
            'vendor',
            'Logistics',
            'AI Insights demo vendor — Apex Logistics.',
            'contact@apex.example.com',
            '+1-555-0102',
            'Apex Contact',
            'https://www.apex.example.com',
            '200 Freight Ave',
            '10002'
        ),
        (
            'ZENITH',
            'Zenith IT Services',
            'Zenith IT Services Inc',
            'Zenith',
            'vendor',
            'Technology',
            'AI Insights demo vendor — Zenith IT Services.',
            'contact@zenith.example.com',
            '+1-555-0103',
            'Zenith Contact',
            'https://www.zenith.example.com',
            '300 Tech Park',
            '10003'
        ),
        (
            'MERIDIAN',
            'Meridian Supplies',
            'Meridian Supplies Co',
            'Meridian',
            'vendor',
            'Supply Chain',
            'AI Insights demo vendor — Meridian Supplies.',
            'contact@meridian.example.com',
            '+1-555-0104',
            'Meridian Contact',
            'https://www.meridian.example.com',
            '400 Supply Blvd',
            '10004'
        )
) AS v(
    code,
    name,
    legal_name,
    trade_name,
    org_type,
    industry,
    description,
    email,
    phone,
    contact_person,
    website,
    address_line1,
    zip_code
)
CROSS JOIN (
    SELECT id
    FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au'
    LIMIT 1
) admin
WHERE NOT EXISTS (
    SELECT 1
    FROM master.organisations o
    WHERE o."organisationCode" = v.code
       OR lower(o."organisationName") = lower(v.name)
);

-- ==========================================================
-- V51 — Consolidated AI Dashboard NLQ seed
-- Merges V43 + V45 seeds and V46/V47 status fixes into one
-- idempotent script. Relative dates (CURRENT_DATE) stay valid.
--
-- NLQ coverage:
--   top value / vendor by value  → executed high budgets
--   active                       → executed + endDate >= today
--   expired                      → executed + endDate < today
--   expiring soon                → executed + endDate within 90 days
--   attention                    → draft / pending / esign / referback / rejected
--   by status                    → each status has ≥1 row
--   status breakdown             → mixed statuses above
--   workflow / waiting at role   → Finance / Legal / EGM queues
--   contract / vendor details    → named titles (Esign Flow A, India Services Pack, …)
--   all contract names / count   → full seed set
--   unique vendors               → sst + acme orgs
--
-- Fixed UUIDs:
--   Base template  …000001
--   Workflow       …000002
--   Level Finance  …000003 (order 1)
--   Level Legal    …000005 (order 2)
--   Level EGM      …000004 (order 3)
--   Submissions    …000101 – …000143
--   Approvals      …000201 – …000220
-- ==========================================================

-- ---------- 1) Vendors ----------
INSERT INTO master.organisations
(
    "organisationCode",
    "organisationName",
    "organisationType",
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    v.code,
    v.name,
    'vendor',
    TRUE,
    admin.id,
    admin.id
FROM (
    VALUES
        ('sst', 'SST'),
        ('acme', 'Acme Corporation')
) AS v(code, name)
CROSS JOIN (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE NOT EXISTS (
    SELECT 1 FROM master.organisations o
    WHERE LOWER(o."organisationCode") = v.code
);

-- ---------- 2) Base contract template + workflow ----------
INSERT INTO forms."formTemplates"
(
    id,
    "formTypeId",
    title,
    "formCode",
    description,
    version,
    status,
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    'a1000000-0000-4000-8000-000000000001'::uuid,
    ft.id,
    'Contract Intake Form',
    'AI_DASHBOARD_CONTRACT',
    'Seed template for AI Dashboard NLQ testing',
    1,
    'published',
    TRUE,
    admin.id,
    admin.id
FROM forms."formTypes" ft
CROSS JOIN (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE ft.code = 'contract'
  AND NOT EXISTS (
      SELECT 1 FROM forms."formTemplates"
      WHERE id = 'a1000000-0000-4000-8000-000000000001'::uuid
  );

INSERT INTO workflow."workflowSetups"
(
    id,
    name,
    "formTemplateId",
    description,
    status,
    "versionNumber",
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    'a1000000-0000-4000-8000-000000000002'::uuid,
    'AI Dashboard Contract Workflow',
    'a1000000-0000-4000-8000-000000000001'::uuid,
    'Finance → Legal → EGM for dashboard NLQ seed',
    'published',
    1,
    TRUE,
    admin.id,
    admin.id
FROM (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE NOT EXISTS (
    SELECT 1 FROM workflow."workflowSetups"
    WHERE id = 'a1000000-0000-4000-8000-000000000002'::uuid
);

-- Finance (1), Legal (2), EGM (3)
INSERT INTO workflow."workflowLevels"
(
    id,
    "workflowSetupId",
    "levelOrder",
    "roleId",
    "approverType",
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    v.id,
    'a1000000-0000-4000-8000-000000000002'::uuid,
    v.level_order,
    r.id,
    'role_based',
    TRUE,
    admin.id,
    admin.id
FROM (
    VALUES
        ('a1000000-0000-4000-8000-000000000003'::uuid, 1, 'finance'),
        ('a1000000-0000-4000-8000-000000000005'::uuid, 2, 'legal'),
        ('a1000000-0000-4000-8000-000000000004'::uuid, 3, 'egm')
) AS v(id, level_order, role_code)
INNER JOIN "userAccess".roles r ON r.code = v.role_code
CROSS JOIN (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE NOT EXISTS (
    SELECT 1 FROM workflow."workflowLevels" wl WHERE wl.id = v.id
);

UPDATE workflow."workflowLevels"
SET "levelOrder" = v.level_order,
    "updatedAt" = NOW()
FROM (
    VALUES
        ('a1000000-0000-4000-8000-000000000003'::uuid, 1),
        ('a1000000-0000-4000-8000-000000000005'::uuid, 2),
        ('a1000000-0000-4000-8000-000000000004'::uuid, 3)
) AS v(id, level_order)
WHERE workflow."workflowLevels".id = v.id
  AND workflow."workflowLevels"."levelOrder" IS DISTINCT FROM v.level_order;

-- ---------- 3) Contract submissions (insert missing) ----------
INSERT INTO forms."formSubmissions"
(
    id,
    "formTemplateId",
    "vendorId",
    status,
    "isActive",
    "departmentId",
    "contractStartDate",
    "contractEndDate",
    "budgetCurrency",
    "budgetValue",
    "createdAt",
    "updatedAt",
    "createdBy",
    "updatedBy"
)
SELECT
    s.id,
    'a1000000-0000-4000-8000-000000000001'::uuid,
    org.id,
    s.status,
    TRUE,
    dept.id,
    (CURRENT_DATE - INTERVAL '180 days')::date,
    s.end_offset,
    s.currency,
    s.value,
    s.created_at,
    NOW(),
    admin.id,
    admin.id
FROM (
    VALUES
        -- Active / top value (executed + future end)
        ('a1000000-0000-4000-8000-000000000101'::uuid, 'acme', 'executed', 'commercial',           10000000.00, 'USD', CURRENT_DATE + 365, CURRENT_DATE - INTERVAL '150 days'),
        ('a1000000-0000-4000-8000-000000000102'::uuid, 'acme', 'executed', 'operations',            3939393.00, 'USD', CURRENT_DATE + 180, CURRENT_DATE - INTERVAL '140 days'),
        ('a1000000-0000-4000-8000-000000000103'::uuid, 'sst',  'executed', 'technology',             500000.00, 'USD', CURRENT_DATE + 120, CURRENT_DATE - INTERVAL '130 days'),
        ('a1000000-0000-4000-8000-000000000104'::uuid, 'sst',  'executed', 'technology',            7500000.00, 'INR', CURRENT_DATE +  90, CURRENT_DATE - INTERVAL '120 days'),

        -- Attention + by-status samples
        ('a1000000-0000-4000-8000-000000000105'::uuid, 'acme', 'draft',           'commercial',            45000.00, 'USD', CURRENT_DATE +  60, CURRENT_DATE - INTERVAL '20 days'),
        ('a1000000-0000-4000-8000-000000000106'::uuid, 'sst',  'draft',           'operations',            30000.00, 'USD', CURRENT_DATE +  30, CURRENT_DATE - INTERVAL '18 days'),
        ('a1000000-0000-4000-8000-000000000107'::uuid, 'acme', 'pending',         'finance_investments', 10000000.00, 'USD', CURRENT_DATE + 200, CURRENT_DATE - INTERVAL '10 days'),
        ('a1000000-0000-4000-8000-000000000108'::uuid, 'sst',  'esign-initiated', 'technology',           250000.00, 'USD', CURRENT_DATE +  45, CURRENT_DATE - INTERVAL '8 days'),
        ('a1000000-0000-4000-8000-000000000109'::uuid, 'acme', 'completed',       'commercial',           120000.00, 'USD', CURRENT_DATE + 100, CURRENT_DATE - INTERVAL '45 days'),
        ('a1000000-0000-4000-8000-000000000110'::uuid, 'sst',  'rejected',        'operations',           500000.00, 'USD', CURRENT_DATE +  10, CURRENT_DATE - INTERVAL '5 days'),

        -- Expired (executed + past end) — V47 rule
        ('a1000000-0000-4000-8000-000000000111'::uuid, 'acme', 'executed', 'commercial',               700.00, 'USD', CURRENT_DATE -  60, CURRENT_DATE - INTERVAL '200 days'),
        ('a1000000-0000-4000-8000-000000000112'::uuid, 'acme', 'executed', 'operations',               100.00, 'USD', CURRENT_DATE -  30, CURRENT_DATE - INTERVAL '195 days'),
        ('a1000000-0000-4000-8000-000000000113'::uuid, 'acme', 'executed', 'finance_investments',     9999.00, 'USD', CURRENT_DATE -  15, CURRENT_DATE - INTERVAL '190 days'),
        ('a1000000-0000-4000-8000-000000000114'::uuid, 'acme', 'executed', 'commercial',           3939393.00, 'USD', CURRENT_DATE -  90, CURRENT_DATE - INTERVAL '185 days'),

        -- Expiring soon buckets (executed only — matches NLQ rule)
        ('a1000000-0000-4000-8000-000000000115'::uuid, 'sst',  'executed', 'technology',            50000.00, 'USD', CURRENT_DATE +   5, CURRENT_DATE - INTERVAL '60 days'),
        ('a1000000-0000-4000-8000-000000000116'::uuid, 'sst',  'executed', 'technology',            80000.00, 'USD', CURRENT_DATE +   8, CURRENT_DATE - INTERVAL '58 days'),
        ('a1000000-0000-4000-8000-000000000117'::uuid, 'sst',  'executed', 'operations',            40000.00, 'USD', CURRENT_DATE +  22, CURRENT_DATE - INTERVAL '55 days'),
        ('a1000000-0000-4000-8000-000000000118'::uuid, 'acme', 'executed', 'commercial',           200000.00, 'USD', CURRENT_DATE +  45, CURRENT_DATE - INTERVAL '50 days'),
        ('a1000000-0000-4000-8000-000000000119'::uuid, 'acme', 'executed', 'finance_investments',  150000.00, 'USD', CURRENT_DATE +  75, CURRENT_DATE - INTERVAL '48 days'),

        -- Workflow: Finance queue (pending) — V46 rule (not submitted)
        ('a1000000-0000-4000-8000-000000000120'::uuid, 'acme', 'pending',   'finance_investments',  80000.00, 'USD', CURRENT_DATE + 120, CURRENT_DATE - INTERVAL '3 days'),
        ('a1000000-0000-4000-8000-000000000121'::uuid, 'sst',  'pending',   'technology',           60000.00, 'USD', CURRENT_DATE + 100, CURRENT_DATE - INTERVAL '2 days'),
        ('a1000000-0000-4000-8000-000000000122'::uuid, 'acme', 'pending',   'operations',           55000.00, 'USD', CURRENT_DATE + 110, CURRENT_DATE - INTERVAL '1 day'),

        -- Workflow: EGM queue
        ('a1000000-0000-4000-8000-000000000123'::uuid, 'sst',  'pending',   'commercial',           90000.00, 'USD', CURRENT_DATE + 130, CURRENT_DATE - INTERVAL '4 days'),

        -- Workflow: refer back (attention + by-status + EGM/legal)
        ('a1000000-0000-4000-8000-000000000124'::uuid, 'acme', 'referback', 'finance_investments',  70000.00, 'USD', CURRENT_DATE + 140, CURRENT_DATE - INTERVAL '6 days'),

        -- Extra status samples
        ('a1000000-0000-4000-8000-000000000142'::uuid, 'sst',  'pending',   'technology',           88000.00, 'USD', CURRENT_DATE + 150, CURRENT_DATE - INTERVAL '2 days'),
        ('a1000000-0000-4000-8000-000000000143'::uuid, 'acme', 'pending',   'commercial',           77000.00, 'USD', CURRENT_DATE + 160, CURRENT_DATE - INTERVAL '3 days'),
        ('a1000000-0000-4000-8000-000000000144'::uuid, 'sst',  'approved',  'operations',           66000.00, 'USD', CURRENT_DATE + 170, CURRENT_DATE - INTERVAL '7 days'),
        ('a1000000-0000-4000-8000-000000000145'::uuid, 'acme', 'submitted', 'commercial',           55000.00, 'USD', CURRENT_DATE + 180, CURRENT_DATE - INTERVAL '9 days'),

        -- Over-time / registry volume
        ('a1000000-0000-4000-8000-000000000125'::uuid, 'sst',  'draft',           'general',              10000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'),
        ('a1000000-0000-4000-8000-000000000126'::uuid, 'acme', 'draft',           'general',              15000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '5 months' + INTERVAL '3 days'),
        ('a1000000-0000-4000-8000-000000000127'::uuid, 'sst',  'pending',         'technology',           20000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '5 months' + INTERVAL '5 days'),
        ('a1000000-0000-4000-8000-000000000128'::uuid, 'acme', 'pending',         'commercial',           25000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '4 months'),
        ('a1000000-0000-4000-8000-000000000129'::uuid, 'sst',  'rejected',        'operations',           30000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '4 months' + INTERVAL '2 days'),
        ('a1000000-0000-4000-8000-000000000130'::uuid, 'acme', 'executed',      'commercial',           40000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '3 months'),
        ('a1000000-0000-4000-8000-000000000131'::uuid, 'sst',  'executed',      'technology',           45000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '3 months' + INTERVAL '4 days'),
        ('a1000000-0000-4000-8000-000000000132'::uuid, 'acme', 'completed',       'operations',           50000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '3 months' + INTERVAL '8 days'),
        ('a1000000-0000-4000-8000-000000000133'::uuid, 'sst',  'esign-initiated', 'commercial',           55000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '2 months'),
        ('a1000000-0000-4000-8000-000000000134'::uuid, 'acme', 'pending',         'finance_investments',  60000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '2 months' + INTERVAL '6 days'),
        ('a1000000-0000-4000-8000-000000000135'::uuid, 'sst',  'pending',         'technology',           65000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '2 months' + INTERVAL '10 days'),
        ('a1000000-0000-4000-8000-000000000136'::uuid, 'acme', 'executed',      'commercial',           70000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'),
        ('a1000000-0000-4000-8000-000000000137'::uuid, 'sst',  'executed',      'operations',           75000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '1 month' + INTERVAL '5 days'),
        ('a1000000-0000-4000-8000-000000000138'::uuid, 'acme', 'executed',      'technology',           80000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) - INTERVAL '1 month' + INTERVAL '12 days'),
        ('a1000000-0000-4000-8000-000000000139'::uuid, 'sst',  'draft',           'general',              85000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE)),
        ('a1000000-0000-4000-8000-000000000140'::uuid, 'acme', 'pending',         'commercial',           90000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) + INTERVAL '4 days'),
        ('a1000000-0000-4000-8000-000000000141'::uuid, 'sst',  'executed',      'technology',           95000.00, 'USD', CURRENT_DATE + 200, date_trunc('month', CURRENT_DATE) + INTERVAL '8 days')
) AS s(
    id,
    org_code,
    status,
    dept_code,
    value,
    currency,
    end_offset,
    created_at
)
INNER JOIN master.organisations org
    ON LOWER(org."organisationCode") = LOWER(s.org_code)
INNER JOIN "userAccess".departments dept ON dept.code = s.dept_code
CROSS JOIN (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE NOT EXISTS (
    SELECT 1 FROM forms."formSubmissions" fs WHERE fs.id = s.id
);

-- ---------- 4) Canonical status / date repair (V46 + V47 + expiry NLQ) ----------
UPDATE forms."formSubmissions" fs
SET
    status = v.status,
    "contractEndDate" = v.end_date,
    "isActive" = TRUE,
    "updatedAt" = NOW()
FROM (
    VALUES
        ('a1000000-0000-4000-8000-000000000101'::uuid, 'executed', CURRENT_DATE + 365),
        ('a1000000-0000-4000-8000-000000000102'::uuid, 'executed', CURRENT_DATE + 180),
        ('a1000000-0000-4000-8000-000000000103'::uuid, 'executed', CURRENT_DATE + 120),
        ('a1000000-0000-4000-8000-000000000104'::uuid, 'executed', CURRENT_DATE +  90),
        ('a1000000-0000-4000-8000-000000000105'::uuid, 'draft',      CURRENT_DATE +  60),
        ('a1000000-0000-4000-8000-000000000106'::uuid, 'draft',      CURRENT_DATE +  30),
        ('a1000000-0000-4000-8000-000000000107'::uuid, 'pending',    CURRENT_DATE + 200),
        ('a1000000-0000-4000-8000-000000000108'::uuid, 'esign-initiated', CURRENT_DATE + 45),
        ('a1000000-0000-4000-8000-000000000109'::uuid, 'completed',  CURRENT_DATE + 100),
        ('a1000000-0000-4000-8000-000000000110'::uuid, 'rejected',   CURRENT_DATE +  10),
        ('a1000000-0000-4000-8000-000000000111'::uuid, 'executed', CURRENT_DATE -  60),
        ('a1000000-0000-4000-8000-000000000112'::uuid, 'executed', CURRENT_DATE -  30),
        ('a1000000-0000-4000-8000-000000000113'::uuid, 'executed', CURRENT_DATE -  15),
        ('a1000000-0000-4000-8000-000000000114'::uuid, 'executed', CURRENT_DATE -  90),
        ('a1000000-0000-4000-8000-000000000115'::uuid, 'executed', CURRENT_DATE +   5),
        ('a1000000-0000-4000-8000-000000000116'::uuid, 'executed', CURRENT_DATE +   8),
        ('a1000000-0000-4000-8000-000000000117'::uuid, 'executed', CURRENT_DATE +  22),
        ('a1000000-0000-4000-8000-000000000118'::uuid, 'executed', CURRENT_DATE +  45),
        ('a1000000-0000-4000-8000-000000000119'::uuid, 'executed', CURRENT_DATE +  75),
        ('a1000000-0000-4000-8000-000000000120'::uuid, 'pending',    CURRENT_DATE + 120),
        ('a1000000-0000-4000-8000-000000000121'::uuid, 'pending',    CURRENT_DATE + 100),
        ('a1000000-0000-4000-8000-000000000122'::uuid, 'pending',    CURRENT_DATE + 110),
        ('a1000000-0000-4000-8000-000000000123'::uuid, 'pending',    CURRENT_DATE + 130),
        ('a1000000-0000-4000-8000-000000000124'::uuid, 'referback',  CURRENT_DATE + 140),
        ('a1000000-0000-4000-8000-000000000142'::uuid, 'pending',    CURRENT_DATE + 150),
        ('a1000000-0000-4000-8000-000000000143'::uuid, 'pending',    CURRENT_DATE + 160),
        ('a1000000-0000-4000-8000-000000000144'::uuid, 'approved',   CURRENT_DATE + 170),
        ('a1000000-0000-4000-8000-000000000145'::uuid, 'submitted',  CURRENT_DATE + 180)
) AS v(id, status, end_date)
WHERE fs.id = v.id;

-- ---------- 5) Named templates (contract details NLQ) ----------
INSERT INTO forms."formTemplates"
(
    id,
    "formTypeId",
    title,
    "formCode",
    description,
    version,
    status,
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    s.submission_id,
    ft.id,
    s.title,
    s.form_code,
    'AI Dashboard seed contract',
    1,
    'published',
    TRUE,
    admin.id,
    admin.id
FROM (
    VALUES
        ('a1000000-0000-4000-8000-000000000101'::uuid, 'Enterprise MSA',           'AI_DASH_101'),
        ('a1000000-0000-4000-8000-000000000102'::uuid, 'Regional Supply Agreement','AI_DASH_102'),
        ('a1000000-0000-4000-8000-000000000103'::uuid, 'Platform License',         'AI_DASH_103'),
        ('a1000000-0000-4000-8000-000000000104'::uuid, 'India Services Pack',      'AI_DASH_104'),
        ('a1000000-0000-4000-8000-000000000105'::uuid, 'Pilot Agreement',          'AI_DASH_105'),
        ('a1000000-0000-4000-8000-000000000106'::uuid, 'Renewal Draft',            'AI_DASH_106'),
        ('a1000000-0000-4000-8000-000000000107'::uuid, 'Mega Pending Deal',        'AI_DASH_107'),
        ('a1000000-0000-4000-8000-000000000108'::uuid, 'Esign Flow A',             'AI_DASH_108'),
        ('a1000000-0000-4000-8000-000000000109'::uuid, 'Completed Deal',           'AI_DASH_109'),
        ('a1000000-0000-4000-8000-000000000110'::uuid, 'Rejected Bid',             'AI_DASH_110'),
        ('a1000000-0000-4000-8000-000000000111'::uuid, 'Expired Micro 700',        'AI_DASH_111'),
        ('a1000000-0000-4000-8000-000000000112'::uuid, 'Expired Micro 100',        'AI_DASH_112'),
        ('a1000000-0000-4000-8000-000000000113'::uuid, 'Expired Mid 9999',         'AI_DASH_113'),
        ('a1000000-0000-4000-8000-000000000114'::uuid, 'Expired Legacy MSA',       'AI_DASH_114'),
        ('a1000000-0000-4000-8000-000000000115'::uuid, 'Near Expiry Critical A',   'AI_DASH_115'),
        ('a1000000-0000-4000-8000-000000000116'::uuid, 'Near Expiry Critical B',   'AI_DASH_116'),
        ('a1000000-0000-4000-8000-000000000117'::uuid, 'Near Expiry Warning',      'AI_DASH_117'),
        ('a1000000-0000-4000-8000-000000000118'::uuid, 'Near Expiry Caution',      'AI_DASH_118'),
        ('a1000000-0000-4000-8000-000000000119'::uuid, 'Near Expiry Ok',           'AI_DASH_119'),
        ('a1000000-0000-4000-8000-000000000120'::uuid, 'Finance Queue A',          'AI_DASH_120'),
        ('a1000000-0000-4000-8000-000000000121'::uuid, 'Finance Queue B',          'AI_DASH_121'),
        ('a1000000-0000-4000-8000-000000000122'::uuid, 'Finance Queue C',          'AI_DASH_122'),
        ('a1000000-0000-4000-8000-000000000123'::uuid, 'EGM Queue A',              'AI_DASH_123'),
        ('a1000000-0000-4000-8000-000000000124'::uuid, 'Legal Referback Deal',     'AI_DASH_124'),
        ('a1000000-0000-4000-8000-000000000125'::uuid, 'OT Draft A',               'AI_DASH_125'),
        ('a1000000-0000-4000-8000-000000000126'::uuid, 'OT Draft B',               'AI_DASH_126'),
        ('a1000000-0000-4000-8000-000000000127'::uuid, 'OT Pending A',             'AI_DASH_127'),
        ('a1000000-0000-4000-8000-000000000128'::uuid, 'OT Pending B',             'AI_DASH_128'),
        ('a1000000-0000-4000-8000-000000000129'::uuid, 'OT Rejected A',            'AI_DASH_129'),
        ('a1000000-0000-4000-8000-000000000130'::uuid, 'OT Executed A',           'AI_DASH_130'),
        ('a1000000-0000-4000-8000-000000000131'::uuid, 'OT Executed B',           'AI_DASH_131'),
        ('a1000000-0000-4000-8000-000000000132'::uuid, 'OT Completed A',            'AI_DASH_132'),
        ('a1000000-0000-4000-8000-000000000133'::uuid, 'OT Esign A',               'AI_DASH_133'),
        ('a1000000-0000-4000-8000-000000000134'::uuid, 'OT Pending C',             'AI_DASH_134'),
        ('a1000000-0000-4000-8000-000000000135'::uuid, 'OT Pending D',             'AI_DASH_135'),
        ('a1000000-0000-4000-8000-000000000136'::uuid, 'OT Executed C',           'AI_DASH_136'),
        ('a1000000-0000-4000-8000-000000000137'::uuid, 'OT Executed D',           'AI_DASH_137'),
        ('a1000000-0000-4000-8000-000000000138'::uuid, 'OT Executed E',           'AI_DASH_138'),
        ('a1000000-0000-4000-8000-000000000139'::uuid, 'OT Draft C',               'AI_DASH_139'),
        ('a1000000-0000-4000-8000-000000000140'::uuid, 'OT Pending E',             'AI_DASH_140'),
        ('a1000000-0000-4000-8000-000000000141'::uuid, 'OT Executed F',           'AI_DASH_141'),
        ('a1000000-0000-4000-8000-000000000142'::uuid, 'Legal Queue A',            'AI_DASH_142'),
        ('a1000000-0000-4000-8000-000000000143'::uuid, 'Legal Queue B',            'AI_DASH_143'),
        ('a1000000-0000-4000-8000-000000000144'::uuid, 'Approved Sample',          'AI_DASH_144'),
        ('a1000000-0000-4000-8000-000000000145'::uuid, 'Submitted Sample',         'AI_DASH_145')
) AS s(submission_id, title, form_code)
CROSS JOIN forms."formTypes" ft
CROSS JOIN (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE ft.code = 'contract'
  AND NOT EXISTS (
      SELECT 1 FROM forms."formTemplates" t WHERE t.id = s.submission_id
  );

UPDATE forms."formTemplates" t
SET title = v.title,
    "updatedAt" = NOW()
FROM (
    VALUES
        ('a1000000-0000-4000-8000-000000000108'::uuid, 'Esign Flow A'),
        ('a1000000-0000-4000-8000-000000000104'::uuid, 'India Services Pack'),
        ('a1000000-0000-4000-8000-000000000124'::uuid, 'Legal Referback Deal'),
        ('a1000000-0000-4000-8000-000000000142'::uuid, 'Legal Queue A'),
        ('a1000000-0000-4000-8000-000000000143'::uuid, 'Legal Queue B')
) AS v(id, title)
WHERE t.id = v.id;

UPDATE forms."formSubmissions" fs
SET "formTemplateId" = fs.id,
    "updatedAt" = NOW()
WHERE fs.id IN (
    SELECT id FROM forms."formTemplates" WHERE "formCode" LIKE 'AI_DASH_%'
);

-- ---------- 6) Workflow approvals (replace seed rows) ----------
DELETE FROM workflow."submissionApprovals"
WHERE id IN (
    'a1000000-0000-4000-8000-000000000201'::uuid,
    'a1000000-0000-4000-8000-000000000202'::uuid,
    'a1000000-0000-4000-8000-000000000203'::uuid,
    'a1000000-0000-4000-8000-000000000204'::uuid,
    'a1000000-0000-4000-8000-000000000205'::uuid,
    'a1000000-0000-4000-8000-000000000206'::uuid,
    'a1000000-0000-4000-8000-000000000207'::uuid,
    'a1000000-0000-4000-8000-000000000208'::uuid,
    'a1000000-0000-4000-8000-000000000209'::uuid,
    'a1000000-0000-4000-8000-000000000210'::uuid,
    'a1000000-0000-4000-8000-000000000211'::uuid,
    'a1000000-0000-4000-8000-000000000212'::uuid,
    'a1000000-0000-4000-8000-000000000213'::uuid,
    'a1000000-0000-4000-8000-000000000214'::uuid,
    'a1000000-0000-4000-8000-000000000215'::uuid,
    'a1000000-0000-4000-8000-000000000216'::uuid,
    'a1000000-0000-4000-8000-000000000217'::uuid,
    'a1000000-0000-4000-8000-000000000218'::uuid,
    'a1000000-0000-4000-8000-000000000219'::uuid,
    'a1000000-0000-4000-8000-000000000220'::uuid
);

INSERT INTO workflow."submissionApprovals"
(
    id,
    "submissionId",
    "workflowLevelId",
    "roleId",
    "levelOrder",
    "approvalStatus",
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    v.approval_id,
    v.submission_id,
    v.level_id,
    r.id,
    wl."levelOrder",
    v.approval_status,
    TRUE,
    admin.id,
    admin.id
FROM (
    VALUES
        -- Finance queue (…120–122): waiting at Finance
        ('a1000000-0000-4000-8000-000000000201'::uuid, 'a1000000-0000-4000-8000-000000000120'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'pending'),
        ('a1000000-0000-4000-8000-000000000208'::uuid, 'a1000000-0000-4000-8000-000000000120'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'upcoming'),
        ('a1000000-0000-4000-8000-000000000211'::uuid, 'a1000000-0000-4000-8000-000000000120'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'egm',     'upcoming'),

        ('a1000000-0000-4000-8000-000000000202'::uuid, 'a1000000-0000-4000-8000-000000000121'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'pending'),
        ('a1000000-0000-4000-8000-000000000209'::uuid, 'a1000000-0000-4000-8000-000000000121'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'upcoming'),
        ('a1000000-0000-4000-8000-000000000212'::uuid, 'a1000000-0000-4000-8000-000000000121'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'egm',     'upcoming'),

        ('a1000000-0000-4000-8000-000000000203'::uuid, 'a1000000-0000-4000-8000-000000000122'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'pending'),
        ('a1000000-0000-4000-8000-000000000210'::uuid, 'a1000000-0000-4000-8000-000000000122'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'upcoming'),
        ('a1000000-0000-4000-8000-000000000213'::uuid, 'a1000000-0000-4000-8000-000000000122'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'egm',     'upcoming'),

        -- Legal queue (…142–143): waiting at Legal
        ('a1000000-0000-4000-8000-000000000214'::uuid, 'a1000000-0000-4000-8000-000000000142'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'approved'),
        ('a1000000-0000-4000-8000-000000000215'::uuid, 'a1000000-0000-4000-8000-000000000142'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'pending'),
        ('a1000000-0000-4000-8000-000000000216'::uuid, 'a1000000-0000-4000-8000-000000000142'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'egm',     'upcoming'),

        ('a1000000-0000-4000-8000-000000000217'::uuid, 'a1000000-0000-4000-8000-000000000143'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'approved'),
        ('a1000000-0000-4000-8000-000000000218'::uuid, 'a1000000-0000-4000-8000-000000000143'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'pending'),
        ('a1000000-0000-4000-8000-000000000219'::uuid, 'a1000000-0000-4000-8000-000000000143'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'egm',     'upcoming'),

        -- EGM queue (…123)
        ('a1000000-0000-4000-8000-000000000204'::uuid, 'a1000000-0000-4000-8000-000000000123'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'approved'),
        ('a1000000-0000-4000-8000-000000000205'::uuid, 'a1000000-0000-4000-8000-000000000123'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'approved'),
        ('a1000000-0000-4000-8000-000000000220'::uuid, 'a1000000-0000-4000-8000-000000000123'::uuid, 'a1000000-0000-4000-8000-000000000004'::uuid, 'egm',     'pending'),

        -- Referback at Legal (…124)
        ('a1000000-0000-4000-8000-000000000206'::uuid, 'a1000000-0000-4000-8000-000000000124'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 'finance', 'approved'),
        ('a1000000-0000-4000-8000-000000000207'::uuid, 'a1000000-0000-4000-8000-000000000124'::uuid, 'a1000000-0000-4000-8000-000000000005'::uuid, 'legal',   'referback')
) AS v(approval_id, submission_id, level_id, role_code, approval_status)
INNER JOIN "userAccess".roles r ON r.code = v.role_code
INNER JOIN workflow."workflowLevels" wl ON wl.id = v.level_id
CROSS JOIN (
    SELECT id FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au' LIMIT 1
) admin
WHERE EXISTS (
    SELECT 1 FROM forms."formSubmissions" fs WHERE fs.id = v.submission_id
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM forms."formSubmissions"
        WHERE id = 'a1000000-0000-4000-8000-000000000108'::uuid
          AND status = 'esign-initiated'
    ) THEN
        RAISE EXCEPTION
            'V51 AI dashboard seed incomplete. Ensure admin@sstcloud.com.au, orgs sst/acme, departments, and roles finance/legal/egm exist.';
    END IF;
END $$;

--------------------------------------------------------------------------------
-- ORIGINAL: V61__subsettable_update.sql  (Flyway V61)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Update pending approval notification template message
-- Only updates when the templateTypeId exists in notificationTemplateTypes
-- and a matching notificationTemplates row exists.
-- ============================================================================

UPDATE notifications."notificationTemplates" t
SET
    message = $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You have been assigned a contract with {{vendor_name}} (Contract ID: {{contract_id}}) for your review and approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;">{{sla}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><p>Please review the contract at your earliest convenience.</p></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your timely response is appreciated.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">Contract Approval System</span></div>$html$,
    "updatedAt" = NOW()
WHERE t."templateTypeId" = '019fb42b-9f4c-795b-b200-e95667de7d8c';

--update submissionapprovalsubset (idempotent: skip if already renamed)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'workflow'
      AND table_name = 'submissionApprovalsSubset'
      AND column_name = 'delegateRootUserId'
  ) THEN
    ALTER TABLE workflow."submissionApprovalsSubset"
    RENAME COLUMN "delegateRootUserId" TO "delegateUserId";
  END IF;
END $$;




--------------------------------------------------------------------------------
-- ORIGINAL: V62__contrac_repository_schema.sql  (Flyway V62)
--------------------------------------------------------------------------------

-- ============================================================
-- Migration : Update forms.get_submission_audit_history()
-- Description:
--   - Maps pending -> initiated / reinitiated
--   - Removes intermediate workflow statuses
--   - Hides user information for completed/executed
-- ============================================================

DROP FUNCTION IF EXISTS forms.get_submission_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_submission_audit_history
(
    p_source_id uuid
)
RETURNS TABLE
(
    "sourceId" uuid,
    status varchar,
    "userName" varchar,
    "userEmail" varchar,
    "updatedAt" timestamptz,
    "Department" varchar,
    "Role" varchar,
    "Vendor" varchar
)
LANGUAGE sql
STABLE
AS
$function$

WITH history AS
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft','submitted')
             AND a.status = 'pending'
            THEN 'initiated'

            WHEN LAG(a.status) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) = 'referback'
             AND a.status = 'pending'
            THEN 'reinitiated'

            ELSE a.status
        END AS status,

        a."userName",
        a."userEmail",
        a."updatedAt",
        d.name AS "Department",
        ''::varchar AS "Role",
        o."organisationName" AS "Vendor"

    FROM forms."formSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."departmentId"

    INNER JOIN master.organisations o
        ON o.id = a."vendorId"

    WHERE a."sourceId" = p_source_id
),

filtered AS
(
    SELECT *
    FROM history
    WHERE status NOT IN
    (
        'submitted',
        'pending',
        'referback',
        'esign-initiated',
        'rejected'
    )
),

deduped AS
(
    SELECT
        h.*,

        LAG(status) OVER
        (
            PARTITION BY "sourceId"
            ORDER BY "updatedAt"
        ) AS prev_status,

        LAG("userEmail") OVER
        (
            PARTITION BY "sourceId"
            ORDER BY "updatedAt"
        ) AS prev_user_email

    FROM filtered h
)

SELECT
    "sourceId",
    status,

    CASE
        WHEN status IN ('completed','executed')
        THEN ''
        ELSE "userName"
    END AS "userName",

    CASE
        WHEN status IN ('completed','executed')
        THEN ''
        ELSE "userEmail"
    END AS "userEmail",

    "updatedAt",
    "Department",
    "Role",
    "Vendor"

FROM deduped
WHERE NOT
(
    status = prev_status
    AND "userEmail" IS NOT DISTINCT FROM prev_user_email
)
ORDER BY
    "updatedAt";

$function$;

COMMENT ON FUNCTION forms.get_submission_audit_history(uuid)
IS 'Returns submission audit history with initiated/reinitiated mapping and removes consecutive duplicate events.';


-- ============================================================
-- Vxxx__create_contract_details.sql
-- ============================================================

-- ============================================================
-- Create Schema
-- ============================================================

CREATE SCHEMA IF NOT EXISTS contracts;

-- ============================================================
-- Create Contract Status Enum
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS
    (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'contract_status'
          AND n.nspname = 'contracts'
    ) THEN
        CREATE TYPE contracts.contract_status AS ENUM
        (
            'active',
            'expired',
            'suspended',
            'cancelled'
        );
    END IF;
END
$$;

-- ============================================================
-- Contract Details
-- ============================================================

CREATE TABLE IF NOT EXISTS contracts."contractDetails"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "contractName"           VARCHAR(250) NOT NULL,
    "contractCode"           VARCHAR(250) NOT NULL,

    "submissionRefId"        UUID NOT NULL,
    "vendorId"               UUID NOT NULL,

    "formSubmissionCode"     VARCHAR(250),

    "budgetCurrency"         VARCHAR(3),
    "budgetValue"            NUMERIC(12,2),

    "contractStartDate"      DATE,
    "contractEndDate"        DATE,

    "departmentId"           UUID,

    "requestorName"          VARCHAR(100),
    "requestorEmail"         VARCHAR(100),

    status                   contracts.contract_status
                             NOT NULL DEFAULT 'active',

    "parentContractId"       UUID,

    "isActive"               BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy"              UUID,
    "updatedBy"              UUID,

    ----------------------------------------------------------------
    -- Self Reference
    ----------------------------------------------------------------
    CONSTRAINT fk_contract_parent
        FOREIGN KEY ("parentContractId")
        REFERENCES contracts."contractDetails"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    ----------------------------------------------------------------
    -- Form Submission
    ----------------------------------------------------------------
    CONSTRAINT fk_contract_submission
        FOREIGN KEY ("submissionRefId")
        REFERENCES forms."formSubmissions"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    ----------------------------------------------------------------
    -- Vendor
    ----------------------------------------------------------------
    CONSTRAINT fk_contract_vendor
        FOREIGN KEY ("vendorId")
        REFERENCES master.organisations(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    ----------------------------------------------------------------
    -- Department
    ----------------------------------------------------------------
    CONSTRAINT fk_contract_department
        FOREIGN KEY ("departmentId")
        REFERENCES "userAccess".departments(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    ----------------------------------------------------------------
    -- Audit Users
    ----------------------------------------------------------------
    CONSTRAINT fk_contract_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_contract_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ============================================================
-- Unique Constraints
-- ============================================================

ALTER TABLE contracts."contractDetails"
ADD CONSTRAINT uq_contract_code
UNIQUE ("contractCode");

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_contract_submission
ON contracts."contractDetails" ("submissionRefId");

CREATE INDEX IF NOT EXISTS idx_contract_vendor
ON contracts."contractDetails" ("vendorId");

CREATE INDEX IF NOT EXISTS idx_contract_department
ON contracts."contractDetails" ("departmentId");

CREATE INDEX IF NOT EXISTS idx_contract_parent
ON contracts."contractDetails" ("parentContractId");

CREATE INDEX IF NOT EXISTS idx_contract_status
ON contracts."contractDetails" (status);

CREATE INDEX IF NOT EXISTS idx_contract_created_by
ON contracts."contractDetails" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_contract_updated_by
ON contracts."contractDetails" ("updatedBy");

CREATE INDEX IF NOT EXISTS idx_contract_dates
ON contracts."contractDetails"
(
    "contractStartDate",
    "contractEndDate"
);

CREATE INDEX IF NOT EXISTS idx_contract_isactive
ON contracts."contractDetails" ("isActive");

CREATE INDEX IF NOT EXISTS idx_contract_requestor_email
ON contracts."contractDetails" ("requestorEmail");


-- ============================================================
-- Add parentContractId to formSubmissions
-- ============================================================

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "parentContractId" UUID;

-- ============================================================
-- Foreign Key to contracts.contractDetails
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_formsubmissions_parent_contract'
    ) THEN
        ALTER TABLE forms."formSubmissions"
        ADD CONSTRAINT fk_formsubmissions_parent_contract
        FOREIGN KEY ("parentContractId")
        REFERENCES contracts."contractDetails"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;
    END IF;
END
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V63__delegate_myapproval.sql  (Flyway V63)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: My Approved Requests — single (history) + multi (subset/delegate)
-- Purpose  :
--   1) Single approver: keep V43/V57 behaviour from submissionApprovalsHistory
--      (sourceType = 'approval', status = approved). Works for direct and
--      delegated actors via history.userEmail.
--   2) Multi approver (subset table):
--        Case 1: userId set, delegateUserId NULL, approved
--                → show on that userId's My Approved list
--        Case 2: userId + delegateUserId set, approved
--                → show on that delegateUserId's My Approved list
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_approved_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP VIEW IF EXISTS reports."approvedRequestsSubmissionSummaryView";

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView"
AS
SELECT
    u.*
FROM
(
    -----------------------------------------------------------------------
    -- Path A: Single approver (submissionApprovals → history)
    -- Same shape as V43: s.* + approvalStatus, roleId, userEmail
    -----------------------------------------------------------------------
    (
        SELECT DISTINCT ON
        (
            s."submissionId",
            sh."userEmail"
        )
            s.*,
            sh."approvalStatus",
            sh."roleId",
            sh."userEmail"
        FROM reports."myRequestsSubmissionSummaryView" s
        INNER JOIN workflow."submissionApprovalsHistory" sh
            ON s."submissionId" = sh."submissionId"
        WHERE sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
        ORDER BY
            s."submissionId",
            sh."userEmail",
            sh."historyAt" DESC,
            sh.id DESC
    )

    UNION ALL

    -----------------------------------------------------------------------
    -- Path B: Multi approver (submissionApprovalsSubset)
    --   Case 1 (no delegate)  → viewer = userId
    --   Case 2 (has delegate) → viewer = delegateUserId
    -----------------------------------------------------------------------
    (
        SELECT DISTINCT ON
        (
            s."submissionId",
            viewer.email
        )
            s.*,
            sas."approvalStatus",
            sas."roleId",
            viewer.email AS "userEmail"
        FROM reports."myRequestsSubmissionSummaryView" s
        INNER JOIN workflow."submissionApprovalsSubset" sas
            ON s."submissionId" = sas."submissionId"
        INNER JOIN "userAccess"."userProfiles" viewer
            ON viewer.id = COALESCE(sas."delegateUserId", sas."userId")
        WHERE sas."approvalStatus" = 'approved'
          AND sas."userId" IS NOT NULL
          AND sas."isActive" = TRUE
        ORDER BY
            s."submissionId",
            viewer.email,
            sas."actionAt" DESC NULLS LAST,
            sas.id DESC
    )
) u;


CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."approvedRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE
    -----------------------------------------------------------------------
    -- Visibility:
    --   A) Single approver (history): match history.userEmail
    --   B) Multi / subset:
    --        Case 1 — userId, no delegate → that user
    --        Case 2 — userId + delegateUserId → the delegate
    -----------------------------------------------------------------------
    (
        lower(s."userEmail") = lower(p_email)
        OR EXISTS (
            SELECT 1
            FROM workflow."submissionApprovalsSubset" sas
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sas."userId"
            WHERE sas."submissionId" = s."submissionId"
              AND sas."approvalStatus" = 'approved'
              AND sas."userId" IS NOT NULL
              AND sas."delegateUserId" IS NULL
              AND sas."isActive" = TRUE
              AND lower(up.email) = lower(p_email)
        )
        OR EXISTS (
            SELECT 1
            FROM workflow."submissionApprovalsSubset" sas
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sas."delegateUserId"
            WHERE sas."submissionId" = s."submissionId"
              AND sas."approvalStatus" = 'approved'
              AND sas."userId" IS NOT NULL
              AND sas."delegateUserId" IS NOT NULL
              AND sas."isActive" = TRUE
              AND lower(up.email) = lower(p_email)
        )
    )
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
      )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
      )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
    ORDER BY
        s."formSubmittedAt" DESC,
        s."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;

UPDATE notifications."notificationTemplateTypes"
SET
    name = 'Executed',
    code = 'executed',
    "updatedAt" = NOW()
WHERE code = 'fulfilled';

UPDATE notifications."notificationTemplateTypes"
SET
    "notificationParams" = '"{{contract_id}}", "{{submitted_date}}", "{{auto_approval_date}}"',
    "updatedAt" = NOW()
WHERE code = 'auto_approved';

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
    'Welcome',
    'welcome',
    'Sent when a new user is welcomed to the system.',
    '"{{user_name}}", "{{email}}", "{{login_link}}", "{{created_by}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V64__delegate_myapproval_update.sql  (Flyway V64)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: My Approved — V53-style sections (direct / delegate / RM / role / dept)
-- Purpose  :
--   Same shape as pending (V53): simple history view + function visibility
--   via submissionId IN (...), with the same section names.
--
--   Pending asks "who can still act?" → live submissionApprovals + mappings.
--   My Approved asks "who already approved?" → history (anyone/single) +
--   subset (everyone/majority), using the action stamp:
--     Case A: userId set, delegateUserId NULL → that user
--     Case B: userId + delegateUserId set     → that delegate
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_approved_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP VIEW IF EXISTS reports."approvedRequestsSubmissionSummaryView";

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView"
AS
SELECT DISTINCT ON
(
    s."submissionId"
)
    s.*,
    sh."approvalStatus",
    sh."roleId",
    sh."userEmail"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN workflow."submissionApprovalsHistory" sh
    ON s."submissionId" = sh."submissionId"
WHERE sh."approvalStatus" = 'approved'
ORDER BY
    s."submissionId",
    sh."historyAt" DESC,
    sh.id DESC;


-----------------------------------------------------------------------
-- Function: V53-style sections for My Approved
-----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."approvedRequestsSubmissionSummaryView" s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
s."submissionId" IN
(
    -----------------------------------------------------------------------
    -- Direct Approver
    -- Anyone / single level: owner approved themselves (history).
    -- Excludes everyone / majority (those votes live in subset below).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Delegate Approver
    -- Anyone / single level: delegate approved on behalf of owner (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Reporting Manager
    -- RM level: manager approved themselves (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Delegate Approver - Reporting Manager
    -- RM level: delegate approved on behalf of the manager (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Role Only
    -- Role pool, no department (anyone → history; everyone/majority → subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Department + Role Approval
    -- Role + department (anyone → history; everyone/majority → subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)
)

AND
(
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND
        (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR
    (
        p_form_template_id IS NULL
        AND ft.status = 'published'
    )
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_organisation_name IS NULL
    OR btrim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR btrim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
    OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- V2__user_access_forms_master.sql-- Theme: userAccess, forms, organisations-- Original Flyway range: V7 through V9 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V7__user_access_tables.sql  (Flyway V7)
--------------------------------------------------------------------------------

-- ==========================================================
-- Schema
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS "userAccess";

-- ==========================================================
-- User Profiles
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess"."userProfiles"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL,
    "employeeId" VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL,
    "primaryManagerId" UUID,
    "secondaryManagerId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_user_profiles_primary_manager_id
        FOREIGN KEY ("primaryManagerId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_user_profiles_secondary_manager_id
        FOREIGN KEY ("secondaryManagerId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- User profiles are created before auth users; auth.user.email must match an existing profile.
ALTER TABLE auth."user"
    ADD CONSTRAINT fk_auth_user_user_profile_email
    FOREIGN KEY (email)
    REFERENCES "userAccess"."userProfiles"(email)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

-- ==========================================================
-- Departments
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess".departments
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_departments_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_departments_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);


-- ==========================================================
-- Roles
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess".roles
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_roles_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_roles_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);



-- ==========================================================
-- Features
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess".features
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_features_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_features_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ==========================================================
-- Modules
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess".modules
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "featureId" UUID,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_modules_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_modules_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE restrict,
    CONSTRAINT fk_modules_feature_id
        FOREIGN KEY ("featureId")
        REFERENCES "userAccess".features(id)
        ON DELETE RESTRICT
);

-- ==========================================================
-- Components
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess".components
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "moduleId" UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_components_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_components_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_components_module_id
        FOREIGN KEY ("moduleId")
        REFERENCES "userAccess".modules(id)
        ON DELETE RESTRICT
);

-- ==========================================================
-- User Mappings
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess"."userMappings"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "userId" UUID NOT NULL,
    "departmentId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "effectiveFrom" DATE NOT NULL DEFAULT CURRENT_DATE,
    "effectiveTo" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_user_mappings_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_user_mappings_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_user_mappings_user_id
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_user_mappings_department_id
        FOREIGN KEY ("departmentId")
        REFERENCES "userAccess".departments(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_user_mappings_role_id
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_user_department_role
        UNIQUE
        (
            "userId",
            "departmentId",
            "roleId",
            "effectiveFrom"
        )
);

-- ==========================================================
-- Role Permissions
-- ==========================================================

CREATE TABLE IF NOT EXISTS "userAccess"."rolePermissions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "roleId" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "componentId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_role_permissions_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_role_id
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_module_id
        FOREIGN KEY ("moduleId")
        REFERENCES "userAccess".modules(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_component_id
        FOREIGN KEY ("componentId")
        REFERENCES "userAccess".components(id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_role_module_component
        UNIQUE
        (
            "roleId",
            "moduleId",
            "componentId"
        )
);

-- ==========================================================
-- Indexes
-- ==========================================================

CREATE INDEX IF NOT EXISTS idx_modules_feature
ON "userAccess".modules("featureId");

CREATE INDEX IF NOT EXISTS idx_components_module
ON "userAccess".components("moduleId");

CREATE INDEX IF NOT EXISTS idx_user_mappings_user
ON "userAccess"."userMappings"("userId");

CREATE INDEX IF NOT EXISTS idx_user_mappings_department
ON "userAccess"."userMappings"("departmentId");

CREATE INDEX IF NOT EXISTS idx_user_mappings_role
ON "userAccess"."userMappings"("roleId");

CREATE INDEX IF NOT EXISTS idx_user_mappings_active
ON "userAccess"."userMappings"
(
    "userId",
    "isActive",
    "effectiveFrom",
    "effectiveTo"
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role
ON "userAccess"."rolePermissions"("roleId");

CREATE INDEX IF NOT EXISTS idx_role_permissions_module
ON "userAccess"."rolePermissions"("moduleId");

CREATE INDEX IF NOT EXISTS idx_role_permissions_component
ON "userAccess"."rolePermissions"("componentId");

CREATE INDEX IF NOT EXISTS idx_role_permissions_active
ON "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId",
    "isActive"
);


-- ==========================================================
-- Seed Data - Features
-- ==========================================================

INSERT INTO "userAccess".features
(
    name,
    code,
    "isActive"
)
VALUES
(
    'General',
    'general',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- ==========================================================
-- Seed Data - Modules
-- ==========================================================

INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    "isActive"
)
SELECT
    f.id,
    'Contract',
    'contract',
    TRUE
FROM "userAccess".features f
WHERE f.code = 'general'
ON CONFLICT (code) DO NOTHING;

-- ==========================================================
-- Seed Data - Components
-- ==========================================================

INSERT INTO "userAccess".components
(
    "moduleId",
    name,
    code,
    "isActive"
)
SELECT
    m.id,
    'My Requests',
    'myrequests',
    TRUE
FROM "userAccess".modules m
WHERE m.code = 'contract'
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V8__forms_tables.sql  (Flyway V8)
--------------------------------------------------------------------------------

-- ==========================================================
-- Forms Schema
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS forms;

-- ==========================================================
-- Form Types
-- ==========================================================

CREATE TABLE IF NOT EXISTS forms."formTypes"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(50) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_form_types_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_types_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ==========================================================
-- Seed Data
-- ==========================================================

INSERT INTO forms."formTypes"
(
    name,
    code,
    description
)
VALUES
(
    'Contract',
    'contract',
    'Contract Forms'
)
ON CONFLICT (code) DO NOTHING;

-- not used in code base as of now. Will be used in future.

/* CREATE TABLE forms."formFieldInputTypes" (
    id SERIAL PRIMARY KEY,
    "inputTypeCode" VARCHAR(50) NOT NULL,
    "inputTypeName" VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    "isMultiOption" BOOLEAN NOT NULL DEFAULT FALSE,
    "isMultiSelection" BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" int NOT NULL,
    "updatedBy" int NOT NULL,
    CONSTRAINT form_field_input_types_input_type_code_key UNIQUE ("inputTypeCode")
);

INSERT INTO forms."formFieldInputTypes" (
    "inputTypeCode",
    "inputTypeName",
    "isMultiOption",
    "isMultiSelection"
) VALUES
    ('textbox', 'Text Box', FALSE, FALSE),
    ('textarea', 'Text Area', FALSE, FALSE),
    ('number', 'Number', FALSE, FALSE),
    ('date', 'Date Picker', FALSE, FALSE),
    ('dropdown', 'Dropdown', TRUE, FALSE),
    ('combobox', 'Combo Box', TRUE, TRUE),
    ('radio', 'Radio Button', TRUE, FALSE),
    ('checkbox', 'Checkbox', FALSE, FALSE),
    ('toggle', 'On/Off Toggle', FALSE, FALSE),
    ('file', 'File Upload', FALSE, FALSE);*/


CREATE TABLE IF NOT EXISTS forms."formTemplates"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formTypeId" UUID NOT NULL,
    title VARCHAR(200) NOT NULL,
    "formCode" VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'submitted', 'published')),
    "layoutMode" TEXT,
    "columnCount" INTEGER,
    "canvasWidth" DOUBLE PRECISION,
    "canvasHeight" DOUBLE PRECISION,
    "canvasScale" DOUBLE PRECISION,
    "snapToGrid" BOOLEAN,
    "loadingText" TEXT,
    "successTitle" TEXT,
    "successMessage" TEXT,
    "cancelConfirm" TEXT,
    "errorTitle" TEXT,
    "errorMessage" TEXT,
    "resetConfirm" TEXT,
    "validationMessage" TEXT,
    "loadingImagePath" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_form_templates_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_templates_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_templates_form_type_id
        FOREIGN KEY ("formTypeId")
        REFERENCES forms."formTypes"(id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_form_templates_form_type
ON forms."formTemplates"("formTypeId");

CREATE INDEX IF NOT EXISTS idx_form_templates_status
ON forms."formTemplates"(status);

CREATE INDEX IF NOT EXISTS idx_form_templates_active
ON forms."formTemplates"("isActive");

-- not needed in code base as of now.
/*CREATE TABLE forms."formSections" (
    id SERIAL PRIMARY KEY,
    "formId" INTEGER NOT NULL,
    "sectionName" VARCHAR(100) NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    placeholder VARCHAR(255),
    "isRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "isDependent" BOOLEAN NOT NULL DEFAULT FALSE,
    "parentSectionId" INTEGER,
    "dependencyTriggerValue" VARCHAR(255),
    "defaultValue" VARCHAR(500),
    "validationRule" VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT form_sections_form_id_fkey
        FOREIGN KEY ("formId") REFERENCES forms.forms (id) ON DELETE CASCADE,
    CONSTRAINT form_sections_parent_section_id_fkey
        FOREIGN KEY ("parentSectionId") REFERENCES forms."formSections" (id) ON DELETE SET NULL
);*/


CREATE TABLE IF NOT EXISTS forms."formFields"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formTemplateId" UUID NOT NULL,
    type TEXT,
    label TEXT,
    "fieldKey" TEXT,
    required BOOLEAN,
    "sortOrder" INTEGER,
    placeholder TEXT,
    "helpText" TEXT,
    "readOnly" BOOLEAN,
    "defaultValue" TEXT,
    "labelColor" TEXT,
    "valueColor" TEXT,
    "optionLayout" TEXT,
    "colSpan" INTEGER,
    "fieldAlign" TEXT,
    "minLength" INTEGER,
    "maxLength" INTEGER,
    "minValue" TEXT,
    "maxValue" TEXT,
    "stepValue" INTEGER,
    "dateFormat" TEXT,
    "timestampFormat" TEXT,
    "defaultCountryIso" TEXT,
    "currencyCode" TEXT,
    x DOUBLE PRECISION,
    y DOUBLE PRECISION,
    width DOUBLE PRECISION,
    height DOUBLE PRECISION,
    accept TEXT,
    "maxSizeMb" INTEGER,
    "multipleFiles" BOOLEAN,
    "termsText" TEXT,
    action TEXT,
    variant TEXT,
    subtitle TEXT,
    "bannerVariant" TEXT,
    "requireValid" BOOLEAN,
    "redirectLink" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_form_fields_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_fields_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_fields_form_template_id
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS forms."formFieldInputOptions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formFieldId" UUID NOT NULL,
    "optionValue" VARCHAR(255) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isDefault" BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_form_field_input_options_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_field_input_options_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_field_input_options_form_field_id
        FOREIGN KEY ("formFieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE CASCADE
);


CREATE INDEX IF NOT EXISTS idx_form_fields_template
ON forms."formFields"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_form_fields_sort
ON forms."formFields"("formTemplateId", "sortOrder");

CREATE INDEX IF NOT EXISTS idx_form_fields_active
ON forms."formFields"("isActive");

CREATE INDEX IF NOT EXISTS idx_field_options_field
ON forms."formFieldInputOptions"("formFieldId");

CREATE INDEX IF NOT EXISTS idx_field_options_order
ON forms."formFieldInputOptions"("formFieldId", "displayOrder");


CREATE TABLE IF NOT EXISTS forms."fieldSetValueRules"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formTemplateId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "ruleValue" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_field_set_value_rules_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_field_set_value_rules_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_field_set_value_rules_form_template_id
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_field_set_value_rules_field_id
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS forms."fieldSetValueRuleConditions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "ruleId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    operator TEXT NOT NULL,
    value TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_field_set_value_rule_conditions_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_field_set_value_rule_conditions_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_field_set_value_rule_conditions_rule_id
        FOREIGN KEY ("ruleId")
        REFERENCES forms."fieldSetValueRules"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_field_set_value_rule_conditions_field_id
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS forms."fieldDependencies"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formTemplateId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "sourceFieldId" UUID NOT NULL,
    operator TEXT NOT NULL,
    value TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_field_dependencies_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_field_dependencies_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_field_dependencies_form_template_id
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_field_dependencies_field_id
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_field_dependencies_source_field_id
        FOREIGN KEY ("sourceFieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE CASCADE
);


CREATE INDEX IF NOT EXISTS idx_field_set_value_rules_form_template
ON forms."fieldSetValueRules"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_field_set_value_rules_field
ON forms."fieldSetValueRules"("fieldId");

CREATE INDEX IF NOT EXISTS idx_field_set_value_rules_sort
ON forms."fieldSetValueRules"("formTemplateId", "sortOrder");

CREATE INDEX IF NOT EXISTS idx_field_set_value_rule_conditions_rule
ON forms."fieldSetValueRuleConditions"("ruleId");

CREATE INDEX IF NOT EXISTS idx_field_set_value_rule_conditions_field
ON forms."fieldSetValueRuleConditions"("fieldId");

CREATE INDEX IF NOT EXISTS idx_field_dependencies_form_template
ON forms."fieldDependencies"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_field_dependencies_field
ON forms."fieldDependencies"("fieldId");

CREATE INDEX IF NOT EXISTS idx_field_dependencies_source_field
ON forms."fieldDependencies"("sourceFieldId");

CREATE INDEX IF NOT EXISTS idx_field_dependencies_sort
ON forms."fieldDependencies"("formTemplateId", "sortOrder");

--------------------------------------------------------------------------------
-- ORIGINAL: V9__organisation_tables.sql  (Flyway V9)
--------------------------------------------------------------------------------

-- ==========================================================
-- Master Schema - Organisation Tables
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS master;

-- ==========================================================
-- Countries
-- ==========================================================

CREATE TABLE IF NOT EXISTS master.countries
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    iso3 VARCHAR(50),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    CONSTRAINT fk_countries_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_countries_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_countries_name
ON master.countries(name);

-- ==========================================================
-- States
-- ==========================================================

CREATE TABLE IF NOT EXISTS master.states
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "countryId" UUID NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    CONSTRAINT fk_states_country_id
        FOREIGN KEY ("countryId")
        REFERENCES master.countries(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_states_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_states_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_states_country_name
        UNIQUE ("countryId", name)
);

CREATE INDEX IF NOT EXISTS idx_states_country
ON master.states("countryId");

-- ==========================================================
-- Cities
-- ==========================================================

CREATE TABLE IF NOT EXISTS master.cities
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "stateId" UUID,
    "countryId" UUID NOT NULL,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    CONSTRAINT fk_cities_state_id
        FOREIGN KEY ("stateId")
        REFERENCES master.states(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_cities_country_id
        FOREIGN KEY ("countryId")
        REFERENCES master.countries(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_cities_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_cities_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_cities_country
ON master.cities("countryId");

CREATE INDEX IF NOT EXISTS idx_cities_state
ON master.cities("stateId");

-- ==========================================================
-- Organisations
-- ==========================================================

CREATE TABLE IF NOT EXISTS master.organisations
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "organisationCode" VARCHAR(50) NOT NULL UNIQUE,
    "organisationName" VARCHAR(200) NOT NULL,
    "legalName" VARCHAR(250),
    "tradeName" VARCHAR(200),
    "organisationType" VARCHAR(50),
    industry VARCHAR(100),
    description VARCHAR(1000),
    "logoUrl" VARCHAR(500),
    email VARCHAR(150),
    phone VARCHAR(30),
    "contactPersonName" VARCHAR(150),
    "alternatePhone" VARCHAR(30),
    fax VARCHAR(30),
    "websiteUrl" VARCHAR(500),
    "linkedinUrl" VARCHAR(500),
    "addressLine1" VARCHAR(255),
    "addressLine2" VARCHAR(255),
    landmark VARCHAR(255),
    "zipCode" VARCHAR(20),
    "countryId" UUID,
    "stateId" UUID,
    "cityId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    CONSTRAINT fk_organisations_country_id
        FOREIGN KEY ("countryId")
        REFERENCES master.countries(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_organisations_state_id
        FOREIGN KEY ("stateId")
        REFERENCES master.states(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_organisations_city_id
        FOREIGN KEY ("cityId")
        REFERENCES master.cities(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_organisations_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_organisations_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_organisations_code
ON master.organisations("organisationCode");

CREATE INDEX IF NOT EXISTS idx_organisations_name
ON master.organisations("organisationName");

CREATE INDEX IF NOT EXISTS idx_organisations_legal_name
ON master.organisations("legalName");

CREATE INDEX IF NOT EXISTS idx_organisations_active
ON master.organisations("isActive");

CREATE INDEX IF NOT EXISTS idx_organisations_country
ON master.organisations("countryId");

CREATE INDEX IF NOT EXISTS idx_organisations_state
ON master.organisations("stateId");

CREATE INDEX IF NOT EXISTS idx_organisations_city
ON master.organisations("cityId");

CREATE TABLE IF NOT EXISTS forms."formSubmissions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formTemplateId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'submitted', 'approved', 'rejected')),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_form_submissions_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_submissions_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_submissions_form_template_id
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_submissions_vendor_id
        FOREIGN KEY ("vendorId")
        REFERENCES master.organisations(id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_form_submissions_form_template
ON forms."formSubmissions"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_form_submissions_vendor
ON forms."formSubmissions"("vendorId");

CREATE INDEX IF NOT EXISTS idx_form_submissions_status
ON forms."formSubmissions"(status);

CREATE INDEX IF NOT EXISTS idx_form_submissions_created_at
ON forms."formSubmissions"("createdAt");

CREATE INDEX IF NOT EXISTS idx_form_submissions_active
ON forms."formSubmissions"("isActive");

CREATE INDEX IF NOT EXISTS idx_form_submissions_form_status
ON forms."formSubmissions"("formTemplateId", status);


CREATE TABLE IF NOT EXISTS forms."formSubmissionResponses"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "submissionId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "optionValueRef" UUID,
    "valueText" TEXT,
    "valueNum" DOUBLE PRECISION,
    "valueBool" BOOLEAN,
    "valueDate" DATE,
    "valueTs" TIMESTAMP,
    "dateFrom" DATE,
    "dateTo" DATE,
    "dialCode" VARCHAR(5),
    "phoneNumber" VARCHAR(20),
    "currencyCode" VARCHAR(3),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_form_submission_responses_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_submission_responses_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_submission_responses_submission_id
        FOREIGN KEY ("submissionId")
        REFERENCES forms."formSubmissions"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_form_submission_responses_field_id
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_form_submission_responses_option_id
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL,
    CONSTRAINT uq_submission_field
        UNIQUE ("submissionId", "fieldId")
);

CREATE INDEX IF NOT EXISTS idx_form_templates_form_type
ON forms."formTemplates"("formTypeId");

CREATE INDEX IF NOT EXISTS idx_form_templates_created_by
ON forms."formTemplates"("createdBy");

CREATE INDEX IF NOT EXISTS idx_form_fields_template
ON forms."formFields"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_form_fields_sort
ON forms."formFields"("formTemplateId", "sortOrder");

CREATE INDEX IF NOT EXISTS idx_field_options_field
ON forms."formFieldInputOptions"("formFieldId");

CREATE INDEX IF NOT EXISTS idx_form_submissions_template
ON forms."formSubmissions"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_form_submissions_vendor
ON forms."formSubmissions"("vendorId");

CREATE INDEX IF NOT EXISTS idx_form_submissions_status
ON forms."formSubmissions"(status);

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_submission
ON forms."formSubmissionResponses"("submissionId");

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_field
ON forms."formSubmissionResponses"("fieldId");

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_option
ON forms."formSubmissionResponses"("optionValueRef");

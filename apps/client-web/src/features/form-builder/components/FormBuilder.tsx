import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '@heroui/react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { useTranslation } from '@clm/language';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { FieldInspector } from './FieldInspector.js';
import { FieldPalette } from './FieldPalette.js';
import { GridDesignCanvas } from './GridDesignCanvas.js';
import { FloatingCanvas } from './FloatingCanvas.js';
import { FormPagedRenderer } from './FormPagedRenderer.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import {
  formRowStatusToListTab,
  parseBuilderListTab,
  parseBuilderReturnFrom,
  saveOutcomeToListTab,
} from '../../../lib/builder-list-tabs.js';
import { listProfiles } from '../lib/api-stub.js';
import {
  DEFAULT_FORM_TYPE,
  isContractFormType,
  isEvaluationFormType,
  isProposalsFormType,
  isRfpFormType,
  isQuestionnaireFormType,
  normalizeFormType,
} from '../lib/form-catalog.js';
import { canSelectFormType } from '../lib/form-type-access.js';
import type { FormBuilderInitial } from '../lib/form-builder-initial.js';
import { usePermissions } from '../../../lib/permissions/index.js';
import { applyPlatformBrandToHeaders } from '../lib/apply-platform-brand-header.js';
import {
  createEmptyFormBuilder,
  createEvaluationFormBuilder,
  createProposalsFormBuilder,
  createRfpFormBuilder,
} from '../lib/form-templates.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import {
  ensureUniqueFieldKey,
  slugifyFieldKey,
} from '../lib/form-field-utils.js';
import {
  CANVAS_DEFAULT_WIDTH,
  FIELD_DEFAULT_SIZES,
  getColumnCount,
  getLayoutMode,
  layoutPresetFromSettings,
  migrateFieldsToFreeLayout,
  migrateToGridLayout,
  reflowFieldWidthsForColumns,
  reorderFields,
  resolveFieldColSpan,
  settingsFromLayoutPreset,
  widthForColSpan,
  withFreeLayoutDefaults,
  withGridLayoutDefaults,
  type LayoutPreset,
} from '../lib/form-layout.js';
import {
  DEFAULT_SETTINGS,
  handleConditionalFormChange,
  isFormValid,
  defaultLabelPosition,
  isDecorativeField,
  type ButtonAction,
  type BannerVariant,
  type FieldType,
  type FormField,
  type FormNavigationMode,
  type FormPageSizeId,
  type FormSchema,
  type FormSettings,
} from '../lib/form-types.js';
import { fieldTypeLabel } from '../lib/form-i18n.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { Input } from '../ui/input.js';
import { Label } from '../ui/label.js';
import { Textarea } from '../ui/textarea.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.js';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.js';
import { Checkbox } from '../ui/checkbox.js';
import {
  Check,
  Eye,
  Grid3x3,
  Minus,
  Move,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  SidebarLeftCollapse,
  SidebarLeftExpand,
  SidebarRightCollapse,
  SidebarRightExpand,
  X,
  ZoomIn,
} from './icons.js';
import { toast } from '../lib/toast.js';
import {
  FORM_PAGE_SIZE_OPTIONS,
  formatPageSizeHint,
  getPageSizeDimensions,
  resolvePageSizeId,
  withPageSizeDefaults,
} from '../lib/form-page-sizes.js';
import { cn } from '../lib/utils.js';
import { formTemplatesApi } from '../api/form-templates-api.js';
import { formTemplateKeys, useFormTypesDropdown } from '../api/queries.js';
import type { FormTemplateStatus } from '../api/types.js';

function resolveBuilderSeed(initial?: FormBuilderInitial): FormBuilderInitial {
  const empty = createEmptyFormBuilder();
  if (!initial) return empty;
  return {
    ...empty,
    ...initial,
    fields: initial.fields,
    settings: withPageSizeDefaults({ ...empty.settings, ...initial.settings }),
  };
}

function BuilderPanelScroller({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('relative min-h-0 flex-1 basis-0', className)}>
      <div className="builder-panel-scroll fb-sidebar-body absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-y-contain !scrollbar-none !px-2">
        {children}
      </div>
    </div>
  );
}

function PanelSidebarToggle({
  side,
  open,
  onToggle,
  className,
}: {
  side: 'left' | 'right';
  open: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const Icon =
    side === 'left'
      ? open
        ? SidebarLeftCollapse
        : SidebarLeftExpand
      : open
        ? SidebarRightCollapse
        : SidebarRightExpand;
  const label =
    side === 'left'
      ? t('formBuilder:components')
      : t('formBuilder:properties');

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn(
        'fb-panel-toggle h-7 w-7 shrink-0',
        open && 'fb-panel-toggle--active',
        className,
      )}
      title={label}
      aria-expanded={open}
      aria-controls={
        side === 'left' ? 'fb-components-panel' : 'fb-properties-panel'
      }
      aria-label={label}
      onClick={onToggle}
    >
      <Icon className="h-4 w-4" strokeWidth={1.5} />
    </Button>
  );
}

export type { FormBuilderInitial } from '../lib/form-builder-initial.js';

interface FormBuilderProps {
  initial?: FormBuilderInitial;
  /** Open existing Preview toggle/pane on first paint (preview route). */
  startInPreview?: boolean;
  /** Parent remounts the builder (preferred Clear form path — same as first open). */
  onResetToEmpty?: () => void;
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function defaultsFor(type: FieldType): Partial<FormField> {
  switch (type) {
    case 'select':
    case 'multicheckbox':
    case 'multiselect':
    case 'lookup':
    case 'dynamicselect':
      return { options: ['Option 1', 'Option 2'] };
    case 'radio':
      return {
        options: ['Option 1', 'Option 2'],
        optionLayout: 'vertical' as const,
      };
    case 'file':
      return { accept: '', maxSizeMB: 30, multiple: false };
    case 'terms':
      return {
        label: 'I agree to the terms and conditions',
        termsText:
          'By checking this box you agree to our terms of service and privacy policy.',
      };
    case 'button':
      return {
        label: 'Submit',
        action: 'submit',
        variant: 'success',
        requireValid: true,
      };
    case 'separator':
      return { label: '' };
    case 'header':
      return {
        label: 'Section title',
        subtitle: 'Optional description for this section',
      };
    case 'formheader':
      return {
        label: '',
        subtitle: '',
        metaText: '',
        imageUrl: '',
        darkImageUrl: '',
      };
    case 'section':
      return { label: 'Section', subtitle: '' };
    case 'paragraph':
      return { label: 'Enter paragraph text in field properties.' };
    case 'accordion':
      return {
        label: 'Accordion section',
        subtitle: 'Expandable content area',
      };
    case 'stepper':
      return {
        label: 'Next step',
        subtitle: 'Start a new step in the stepper',
      };
    case 'role':
      return { label: 'Role' };
    case 'roles':
      return { label: 'Roles' };
    case 'banner':
      return {
        label: 'Important information for users.',
        bannerVariant: 'info' as BannerVariant,
      };
    case 'alert':
      return {
        label: 'Please review this alert before continuing.',
        bannerVariant: 'warning' as BannerVariant,
      };
    case 'phone':
      return { defaultCountryIso: 'US', placeholder: 'Phone number' };
    case 'timestamp':
    case 'datetime':
      return { timestampFormat: 'yyyy-MM-dd HH:mm' as const };
    case 'url':
      return { placeholder: 'https://example.com' };
    case 'percentage':
      // Value ceiling stays hardcoded at 100 in FieldRenderer; `max` = digit count.
      return { min: 0, step: 0.1 };
    case 'currency':
      return { currencyCode: 'USD', step: 0.01, placeholder: '0.00' };
    case 'formula':
      return { formulaExpression: '{{amount}} * 1.08', readOnly: true };
    case 'total':
      return { readOnly: true };
    case 'api':
      return { apiUrl: '', label: 'API field' };
    case 'toggle':
      return {
        optionItems: [
          { label: 'On', value: 'true' },
          { label: 'Off', value: 'false' },
        ],
      };
    default:
      return {};
  }
}

export function FormBuilder({
  initial,
  startInPreview = false,
  onResetToEmpty,
}: FormBuilderProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const returnFrom = parseBuilderReturnFrom(search.from);
  const queryClient = useQueryClient();
  const platformBrand = useProfileStore((s) => s.platformBrand);
  const brandHeaders = useCallback(
    (seededFields: FormField[]) =>
      applyPlatformBrandToHeaders(seededFields, {
        title: platformBrand?.websiteTitle,
        imageUrl: platformBrand?.logoPreviewUrl,
        darkImageUrl: platformBrand?.darkLogoPreviewUrl,
      }),
    [
      platformBrand?.websiteTitle,
      platformBrand?.logoPreviewUrl,
      platformBrand?.darkLogoPreviewUrl,
    ],
  );
  const seed = useMemo(() => {
    const base = resolveBuilderSeed(initial);
    // Existing templates keep saved header; new forms get platform branding.
    if (base.formId?.trim()) return base;
    return { ...base, fields: brandHeaders(base.fields) };
  }, [initial, brandHeaders]);
  const isReadOnly = seed.status === 'published' || seed.status === 'inactive';
  const [title, setTitle] = useState(seed.title);
  const [description, setDescription] = useState(seed.description);
  const [approverId, setApproverId] = useState<string>(seed.approverId);
  const [formType, setFormType] = useState<string>(
    normalizeFormType(seed.formType ?? DEFAULT_FORM_TYPE),
  );
  const [fields, setFields] = useState<FormField[]>(seed.fields);
  const [settings, setSettings] = useState<FormSettings>(() =>
    withPageSizeDefaults(seed.settings ?? { ...DEFAULT_SETTINGS }),
  );
  const [saving, setSaving] = useState(false);
  const [formId, setFormId] = useState(seed.formId);
  const [previewMode, setPreviewMode] = useState(startInPreview);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Kept for previous debug payload preview flow (commented modal below).
  // const [payloadModal, setPayloadModal] = useState<{ status: "draft" | "published"; payload: unknown } | null>(null);
  const [componentsOpen, setComponentsOpen] = useState(true);
  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [canvasKey, setCanvasKey] = useState(0);
  const [paletteExpand, setPaletteExpand] = useState<{
    allExpanded: boolean;
    toggleAll: () => void;
  } | null>(null);
  const onPaletteExpandReady = useCallback(
    (controls: { allExpanded: boolean; toggleAll: () => void }) => {
      setPaletteExpand(controls);
    },
    [],
  );

  // Brand may load after first paint — fill empty header slots only (Properties edits win).
  useEffect(() => {
    if (formId?.trim()) return;
    const title = platformBrand?.websiteTitle?.trim();
    const imageUrl = platformBrand?.logoPreviewUrl?.trim();
    const darkImageUrl = platformBrand?.darkLogoPreviewUrl?.trim();
    if (!title && !imageUrl && !darkImageUrl) return;
    setFields((prev) => {
      const header = prev.find((f) => f.type === 'formheader');
      if (!header) return prev;
      const needsTitle = Boolean(title && !header.label?.trim());
      const needsImage = Boolean(imageUrl && !header.imageUrl?.trim());
      const needsDark = Boolean(darkImageUrl && !header.darkImageUrl?.trim());
      if (!needsTitle && !needsImage && !needsDark) return prev;
      return applyPlatformBrandToHeaders(prev, {
        title: needsTitle ? title : null,
        imageUrl: needsImage ? imageUrl : null,
        darkImageUrl: needsDark ? darkImageUrl : null,
      });
    });
  }, [
    formId,
    platformBrand?.websiteTitle,
    platformBrand?.logoPreviewUrl,
    platformBrand?.darkLogoPreviewUrl,
  ]);

  const selectedField = fields.find((f) => f.id === selectedId) ?? null;
  const layoutMode = getLayoutMode(settings, fields);

  const { data: people } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => listProfiles(),
  });
  const { canAll } = usePermissions();
  const { data: formTypes = [] } = useFormTypesDropdown();
  const visibleFormTypes = useMemo(
    () =>
      formTypes.filter(
        (ft) =>
          canSelectFormType(ft.value, canAll) ||
          normalizeFormType(ft.value) === normalizeFormType(formType),
      ),
    [formTypes, canAll, formType],
  );

  function applyLayoutPreset(preset: LayoutPreset) {
    const nextSettings = settingsFromLayoutPreset(preset, settings);
    setSettings(nextSettings);
    if (preset === 'free') {
      setFields((f) => migrateFieldsToFreeLayout(f, nextSettings));
    } else {
      setFields((f) => migrateToGridLayout(f, nextSettings));
    }
  }

  function addField(type: FieldType, overrides?: Partial<FormField>) {
    const label = overrides?.label ?? fieldTypeLabel(t, type);
    const base: FormField = {
      id: uid(),
      type,
      label,
      required: false,
      labelPosition: defaultLabelPosition(type),
      ...(type !== 'button' && !isDecorativeField(type)
        ? { fieldKey: ensureUniqueFieldKey(slugifyFieldKey(label), fields) }
        : {}),
      ...defaultsFor(type),
      ...overrides,
    };
    const mode = getLayoutMode(settings, fields);
    const columnCount = getColumnCount(settings);
    const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
    const size = FIELD_DEFAULT_SIZES[type];

    let positioned: FormField;
    if (mode === 'grid') {
      const withGrid = withGridLayoutDefaults(base, columnCount);
      const span = resolveFieldColSpan(withGrid, columnCount);
      positioned = {
        ...withGrid,
        width: widthForColSpan(span, columnCount, canvasWidth),
        height: size.height,
      };
    } else {
      positioned = withFreeLayoutDefaults(base, fields);
    }
    setFields((f) => [...f, positioned]);
    setSelectedId(positioned.id);
    setPropertiesOpen(true);
  }

  function selectField(id: string | null) {
    setSelectedId(id);
    if (id) setPropertiesOpen(true);
  }

  function reorderField(dragId: string, dropId: string) {
    setFields((f) => reorderFields(f, dragId, dropId));
  }

  function updateField(id: string, patch: Partial<FormField>) {
    setFields((f) =>
      f.map((x) => {
        if (x.id !== id) return x;
        const next = { ...x, ...patch };
        // Locked system fields stay undeletable; only requestor keeps readOnly forced on.
        if (x.locked) next.locked = true;
        if (x.readOnlyLocked) {
          next.readOnlyLocked = true;
          next.readOnly = true;
        }
        return next;
      }),
    );
  }

  function removeField(id: string) {
    const target = fields.find((f) => f.id === id);
    if (target?.locked) return;
    setFields((f) => f.filter((x) => x.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  function duplicateField(id: string) {
    const source = fields.find((f) => f.id === id);
    if (!source) return;
    const copyLabel = `${source.label} (copy)`;
    const copy: FormField = {
      ...source,
      id: uid(),
      label: copyLabel,
      locked: undefined,
      readOnlyLocked: undefined,
      fieldKey:
        source.type !== 'button'
          ? ensureUniqueFieldKey(slugifyFieldKey(copyLabel), fields)
          : undefined,
      x: (source.x ?? 40) + 24,
      y: (source.y ?? 40) + 24,
    };
    setFields((f) => [...f, copy]);
    setSelectedId(copy.id);
  }

  /** Contract/RFP/Proposals/Evaluation → static defaults; any other type → empty canvas. */
  function onFormTypeChange(next: string) {
    if (next === formType) return;
    const code = normalizeFormType(next);
    setFormType(code);
    if (isContractFormType(code)) {
      const seeded = createEmptyFormBuilder();
      setFields(brandHeaders(seeded.fields));
      setSettings(withPageSizeDefaults(seeded.settings));
    } else if (isRfpFormType(code)) {
      const seeded = createRfpFormBuilder();
      setFields(brandHeaders(seeded.fields));
      setSettings(withPageSizeDefaults(seeded.settings));
    } else if (isProposalsFormType(code)) {
      const seeded = createProposalsFormBuilder();
      setFields(brandHeaders(seeded.fields));
      setSettings(withPageSizeDefaults(seeded.settings));
    } else if (isEvaluationFormType(code)) {
      const seeded = createEvaluationFormBuilder();
      setFields(brandHeaders(seeded.fields));
      setSettings(withPageSizeDefaults(seeded.settings));
    } else {
      setFields([]);
    }
    setSelectedId(null);
    setCanvasKey((k) => k + 1);
  }

  function clearFormLocal() {
    const empty = createEmptyFormBuilder();
    setPreviewMode(false);
    setSettingsOpen(false);
    setSelectedId(null);
    setFormId(empty.formId);
    setApproverId(empty.approverId);
    setTitle(empty.title);
    setDescription(empty.description);
    setFormType(empty.formType);
    setFields(brandHeaders(empty.fields));
    setSettings(withPageSizeDefaults({ ...empty.settings }));
    setCanvasKey((k) => k + 1);
    toast.success(t('formBuilder:clearFormToast'));
  }

  function requestClearForm() {
    // Remount via parent = identical to initial load. Fallback resets local state.
    if (onResetToEmpty) {
      onResetToEmpty();
      return;
    }
    clearFormLocal();
  }

  function hasFormContent() {
    return (
      fields.length > 0 ||
      title.trim().length > 0 ||
      description.trim().length > 0
    );
  }

  function buildPayload(status: FormTemplateStatus) {
    const persistedType = normalizeFormType(formType);
    const schema: FormSchema = { fields, settings, formType: persistedType };
    return {
      title: title.trim(),
      description: description.trim() || null,
      schema,
      approver_id: approverId || null,
      form_type: persistedType,
      status,
    };
  }

  function persistFallbackMessage(
    status: FormTemplateStatus,
    isUpdate: boolean,
  ): string {
    if (status === 'published' && isQuestionnaireFormType(formType)) {
      return t('contracts:formBuilderQuestionnairePublished');
    }
    if (status === 'submitted') {
      return isUpdate
        ? t('contracts:formBuilderMarkedReady')
        : t('contracts:formBuilderMarkedReadyCreate');
    }
    return isUpdate
      ? t('contracts:formBuilderDraftUpdated')
      : t('contracts:formBuilderDraftSaved');
  }

  const isQuestionnaire = isQuestionnaireFormType(formType);
  const primarySaveStatus: FormTemplateStatus = isQuestionnaire
    ? 'published'
    : 'submitted';

  async function persist(status: FormTemplateStatus) {
    if (!title.trim()) {
      return toast.error(t('contracts:formBuilderTitleRequired'));
    }
    if (fields.length === 0) {
      return toast.error(t('contracts:formBuilderFieldsRequired'));
    }

    setSaving(true);
    const payload = buildPayload(status);
    console.log(JSON.stringify(payload, null, 2));
    try {
      if (formId) {
        const res = await formTemplatesApi.update(formId, payload);
        toast.success(
          res.message || persistFallbackMessage(status, true),
        );
      } else {
        const res = await formTemplatesApi.create(payload);
        setFormId(res.id);
        toast.success(
          res.message || persistFallbackMessage(status, false),
        );
      }

      await queryClient.invalidateQueries({ queryKey: formTemplateKeys.all });
      void navigate({
        to: '/form-builder',
        search: { status: saveOutcomeToListTab(status) },
      });
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : t('contracts:formBuilderSaveFailed');
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }



  const backLink =
    returnFrom === 'workflows'
      ? {
        to: '/workflows' as const,
        search: { status: parseBuilderListTab(search.status) },
      }
      : {
        to: '/form-builder' as const,
        search: {
          status: parseBuilderListTab(
            search.status,
            formRowStatusToListTab(seed.status),
          ),
        },
      };

  return (
    <div className="clm-builder-shell clm-page--wide flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="clm-builder-header !px-3 !py-2 !border-b !border-brand-border shrink-0">
        <div className="flex w-full flex-col gap-2 md:flex-row md:flex-nowrap md:items-center md:justify-between md:gap-1.5 lg:gap-3">
          <div className="flex min-w-0 flex-nowrap items-center gap-2 md:gap-1.5 lg:gap-2">
            <Link
              {...backLink}
              aria-label={t('common:back')}
              title={t('common:back')}
            >
              <ArrowLeftIcon className="clm-page-back-icon" aria-hidden />
            </Link>
            <div
              className="hidden h-4 w-px shrink-0 bg-brand-border sm:block"
              aria-hidden
            />
            <h1 className="clm-builder-title hidden shrink-0 lg:block">
              {t('contracts:formBuilderTitle')}
            </h1>
            {!isReadOnly && (
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('formBuilder:formTitlePlaceholder')}
                className="!h-8 min-w-0 flex-1 text-sm font-medium md:!w-[7.5rem] md:flex-none lg:!w-[160px]"
              />
            )}
            {!isReadOnly && (
              <div className="relative shrink-0">
                <Select
                  value={
                    visibleFormTypes.find(
                      (ft) =>
                        normalizeFormType(ft.value) ===
                        normalizeFormType(formType),
                    )?.value ?? formType
                  }
                  onValueChange={onFormTypeChange}
                >
                  <SelectTrigger className="!h-8 w-[6rem] text-xs lg:w-[120px]">
                    <SelectValue placeholder={t('formBuilder:type')} />
                  </SelectTrigger>
                  <SelectContent>
                    {visibleFormTypes.map((ft) => (
                      <SelectItem key={ft.id} value={ft.value}>
                        {ft.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {!isReadOnly ? (
              <div className="fb-quick-actions flex shrink-0 items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 px-2 text-xs md:px-1.5 lg:px-2.5"
                  title={t('formBuilder:clearFormTitle')}
                  onClick={requestClearForm}
                  disabled={!hasFormContent()}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{t('formBuilder:clearForm')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 gap-1.5 px-2 md:px-1.5 text-xs lg:px-2.5"
                  title={t('formBuilder:settings')}
                  onClick={() => setSettingsOpen(true)}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{t('formBuilder:settings')}</span>
                </Button>
              </div>
            ) : null}
          </div>
          {!isReadOnly ? (
            <div className="flex w-full flex-nowrap items-center justify-end gap-1.5 md:w-auto md:shrink-0 md:gap-1 lg:gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2 md:px-1.5 lg:px-2.5"
                onClick={() => setPreviewMode((p) => !p)}
                title={previewMode ? t('common:edit') : t('common:preview')}
              >
                {previewMode ? (
                  <Pencil className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span className="ml-1.5 hidden lg:inline">
                  {previewMode ? t('common:edit') : t('common:preview')}
                </span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="h-8 flex-1 px-2 sm:flex-none md:px-2 lg:px-2.5"
                onClick={() => persist('draft')}
                disabled={saving}
              >
                <span className="lg:hidden">{t('formBuilder:draft')}</span>
                <span className="hidden lg:inline">
                  {t('contracts:formBuilderSaveDraft')}
                </span>
              </Button>

              <Button
                size="sm"
                className="h-8 min-w-0 flex-1 px-2 sm:flex-none md:max-w-[8rem] lg:max-w-none lg:px-3"
                variant="default"
                onClick={() => persist(primarySaveStatus)}
                disabled={saving}
              >
                <Check className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {isQuestionnaire
                    ? t('common:publish')
                    : t('contracts:formBuilderMarkReady')}
                </span>
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <Modal isOpen={settingsOpen} onOpenChange={setSettingsOpen}>
        <Modal.Backdrop isDismissable={false}>
          <Modal.Container
            placement="center"
            className="h-auto max-h-[90vh] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-none sm:w-[90vw] sm:max-w-[90vw] md:w-[75vw] md:max-w-[75vw]"
          >
            <Modal.Dialog className="my-auto w-full max-w-none">
              <Modal.Header className="flex items-start gap-3">
                <Modal.Heading className="flex-1">
                  {t('formBuilder:formSettings')}
                </Modal.Heading>
                <Modal.CloseTrigger
                  aria-label={t('formBuilder:closeSettings')}
                  className="shrink-0"
                />
              </Modal.Header>
              <Modal.Body className="max-h-[70vh] overflow-y-auto">
                <FormSettingsPanel
                  description={description}
                  setDescription={setDescription}
                  approverId={approverId}
                  setApproverId={setApproverId}
                  people={people ?? []}
                  settings={settings}
                  setSettings={setSettings}
                  setFields={setFields}
                  onLayoutPresetChange={applyLayoutPreset}
                />
              </Modal.Body>
              <Modal.Footer>
                <Button
                  variant="default"
                  onClick={() => setSettingsOpen(false)}
                >
                  {t('formBuilder:done')}
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* --- previous debug payload modal (kept for reference) ---
      <Modal
        isOpen={payloadModal !== null}
        onOpenChange={(open) => {
          if (!open) setPayloadModal(null);
        }}
      >
        <Modal.Backdrop isDismissable>
          <Modal.Container className="max-w-3xl">
            <Modal.Dialog>
              {payloadModal ? (
                <>
                  <Modal.Header>
                    <Modal.Heading>
                      {payloadModal.status === "published" ? "Publish payload" : "Draft payload"}
                    </Modal.Heading>
                  </Modal.Header>
                  <Modal.Body className="max-h-[70vh] overflow-y-auto">
                    <pre className="overflow-x-auto rounded-lg border border-brand-border bg-brand-hover p-4 text-xs">
                      {JSON.stringify(payloadModal.payload, null, 2)}
                    </pre>
                  </Modal.Body>
                  <Modal.Footer>
                    <Button variant="secondary" onPress={() => setPayloadModal(null)}>
                      Close
                    </Button>
                  </Modal.Footer>
                </>
              ) : null}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
      */}

      {previewMode ? (
        <div className="min-h-0 flex-1 basis-0 overflow-x-hidden overflow-y-auto overscroll-y-contain">
          <div className="p-4 md:p-6">
            <PreviewPane
              title={title}
              description={description}
              fields={fields}
              settings={settings}
            />
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 basis-0 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 basis-0 overflow-hidden md:flex-row">
            <aside
              id="fb-components-panel"
              className={cn(
                'fb-sidebar 2xl:!w-[16rem] hidden min-h-0 flex-col overflow-hidden border-r border-brand-border transition-[width] duration-200 ease-out md:flex',
                componentsOpen
                  ? 'shrink-0'
                  : 'fb-sidebar--collapsed border-r-transparent',
              )}
            >
              {componentsOpen && (
                <>
                  <div className="fb-sidebar-header">
                    <p className="fb-sidebar-title">{t('formBuilder:components')}</p>
                    {paletteExpand && (
                      <button
                        type="button"
                        className="fb-palette-toolbar-btn shrink-0"
                        onClick={paletteExpand.toggleAll}
                      >
                        {paletteExpand.allExpanded
                          ? t('formBuilder:collapseAll')
                          : t('formBuilder:expandAll')}
                      </button>
                    )}
                  </div>
                  <BuilderPanelScroller>
                    <FieldPalette
                      onAdd={addField}
                      onExpandControlsReady={onPaletteExpandReady}
                    />
                  </BuilderPanelScroller>
                </>
              )}
            </aside>

            {/* Canvas + properties dock */}
            <div className="fb-canvas-dock relative flex min-h-0 min-w-0 flex-1">
              <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-gradient-to-b from-background to-muted/20">
                <div className="fb-canvas-toolbar !border-b !border-brand-border">
                  <div className="flex items-center gap-1.5">
                    <PanelSidebarToggle
                      side="left"
                      open={componentsOpen}
                      onToggle={() => setComponentsOpen((open) => !open)}
                      className="!hidden md:!flex"
                    />
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Grid3x3 className="h-3.5 w-3.5" />
                      <span>
                        {t('formBuilder:fieldCount', {
                          count: fields.length,
                        })}
                      </span>
                      <span className="hidden text-border sm:inline">·</span>
                      <span className="hidden sm:inline">
                        {layoutMode === 'free'
                          ? t('formBuilder:freeFlow')
                          : t('formBuilder:columnGrid', {
                            count: getColumnCount(settings),
                          })}
                      </span>
                      {layoutMode === 'free' && (
                        <>
                          <span className="hidden text-border sm:inline">
                            ·
                          </span>
                          <span className="hidden items-center gap-1 sm:flex">
                            <Move className="h-3 w-3" />{' '}
                            {t('formBuilder:dragToPosition')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {layoutMode === 'free' && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="!h-7 !w-7"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              canvasScale: Math.max(
                                0.5,
                                Math.round(((s.canvasScale ?? 1) - 0.1) * 10) /
                                10,
                              ),
                            }))
                          }
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="min-w-[2.5rem] text-center text-[11px] font-medium tabular-nums">
                          {Math.round((settings.canvasScale ?? 1) * 100)}%
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="!h-7 !w-7"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              canvasScale: Math.min(
                                1.5,
                                Math.round(((s.canvasScale ?? 1) + 0.1) * 10) /
                                10,
                              ),
                            }))
                          }
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            setSettings((s) => ({ ...s, canvasScale: 1 }))
                          }
                        >
                          <ZoomIn className="mr-1 h-3 w-3" />
                          Reset
                        </Button>
                      </>
                    )}
                    <PanelSidebarToggle
                      side="right"
                      open={propertiesOpen}
                      onToggle={() => setPropertiesOpen((open) => !open)}
                      className="!hidden md:!flex"
                    />
                  </div>
                </div>
                <div className="flex min-h-0 min-w-0 overflow-auto scrollbar-none">
                  <div
                    key={canvasKey}
                    className="flex min-h-full min-w-0 w-full max-w-[1400px] flex-1 basis-0 flex-col"
                  >
                    {layoutMode === 'grid' ? (
                      <GridDesignCanvas
                        fields={fields}
                        settings={settings}
                        selectedId={selectedId}
                        onSelect={selectField}
                        onUpdate={updateField}
                        onReorder={reorderField}
                        onRemove={removeField}
                        onDuplicate={duplicateField}
                      />
                    ) : (
                      <FloatingCanvas
                        fields={fields}
                        settings={settings}
                        selectedId={selectedId}
                        onSelect={selectField}
                        onUpdate={updateField}
                        onRemove={removeField}
                        onDuplicate={duplicateField}
                      />
                    )}
                  </div>
                </div>
              </main>

              {/* Properties — collapsible sidebar (scrolls internally) */}
              <aside
                id="fb-properties-panel"
                className={cn(
                  'fb-sidebar 2xl:!w-[16rem] hidden min-h-0 flex-col overflow-hidden border-l border-brand-border transition-[width] duration-200 ease-out md:flex',
                  propertiesOpen
                    ? 'shrink-0'
                    : 'fb-sidebar--collapsed border-l-transparent',
                )}
              >
                {propertiesOpen && (
                  <>
                    <div className="fb-sidebar-header !p-0 !px-2">
                      <div className="flex gap-1 min-w-0">
                        {selectedField && (
                          <p className="fb-sidebar-title">
                            {fieldTypeLabel(t, selectedField.type)}
                          </p>
                        )}
                        <p className="fb-sidebar-title">
                          {t('formBuilder:properties')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {selectedField && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="!h-5 !w-5 !justify-end"
                            title={t('formBuilder:deselectField')}
                            onClick={() => setSelectedId(null)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <BuilderPanelScroller>
                      <FieldInspector
                        embedded
                        field={selectedField}
                        allFields={fields}
                        settings={settings}
                        onUpdate={updateField}
                        onRemove={removeField}
                        onDeselect={() => setSelectedId(null)}
                      />
                    </BuilderPanelScroller>
                  </>
                )}
              </aside>
            </div>
          </div>

          {/* Phone only: compact icon strip + properties below canvas (tablets use side panels) */}
          <div className="flex shrink-0 flex-col border-t border-brand-border bg-brand-hover/50 md:hidden">
            <div className="w-full overflow-x-auto overscroll-x-contain px-2">
              <FieldPalette onAdd={addField} orientation="horizontal" />
            </div>
            {selectedField && (
              <div className="flex flex-col border-t border-brand-border">
                <div className="fb-sidebar-header !min-h-9 !px-3 !py-1.5 sm:!min-h-10 sm:!px-4">
                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                    <p className="fb-sidebar-title truncate text-[0.6875rem] sm:text-xs">
                      {fieldTypeLabel(t, selectedField.type)}
                    </p>
                    <p className="fb-sidebar-title text-[0.6875rem] sm:text-xs">
                      {t('formBuilder:properties')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="!h-7 !w-7 !justify-end shrink-0 sm:!h-8 sm:!w-8"
                    title={t('formBuilder:deselectField')}
                    onClick={() => setSelectedId(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="builder-panel-scroll max-h-48 overflow-y-auto overscroll-y-contain px-3 py-3 sm:max-h-64 sm:px-4 md:max-h-72">
                  <FieldInspector
                    embedded
                    field={selectedField}
                    allFields={fields}
                    settings={settings}
                    onUpdate={updateField}
                    onRemove={removeField}
                    onDeselect={() => setSelectedId(null)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

interface FormSettingsPanelProps {
  description: string;
  setDescription: (value: string) => void;
  approverId: string;
  setApproverId: (value: string) => void;
  people: { id: string; email: string; full_name: string | null }[];
  settings: FormSettings;
  setSettings: Dispatch<SetStateAction<FormSettings>>;
  setFields: Dispatch<SetStateAction<FormField[]>>;
  onLayoutPresetChange: (preset: LayoutPreset) => void;
}

function FormSettingsPanel({
  description,
  setDescription,
  approverId,
  setApproverId,
  people,
  settings,
  setSettings,
  setFields,
  onLayoutPresetChange,
}: FormSettingsPanelProps) {
  const { t } = useTranslation();
  const layoutPreset = layoutPresetFromSettings(settings);

  function patchSettings(partial: Partial<FormSettings>) {
    setSettings((s) => ({ ...s, ...partial }));
  }

  function patchPageSize(pageSize: FormPageSizeId) {
    const { width, height } = getPageSizeDimensions(pageSize);
    setSettings((s) => {
      const next = { ...s, pageSize, canvasWidth: width, canvasHeight: height };
      setFields((f) =>
        getLayoutMode(next, f) === 'grid'
          ? reflowFieldWidthsForColumns(f, next)
          : f,
      );
      return next;
    });
  }

  const pageSizeId = resolvePageSizeId(settings);

  return (
    <Card className="border-border/80 p-4 shadow-none">
      <div className="grid gap-4 md:grid-cols-2">
        <SettingRow label={t('formBuilder:labels.description')}>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('formBuilder:placeholders.description')}
            rows={2}
            className="resize-none text-sm"
          />
        </SettingRow>
        <SettingRow label={t('formBuilder:labels.fallbackApprover')}>
          <Select
            value={approverId || 'none'}
            onValueChange={(v) => setApproverId(v === 'none' ? '' : v)}
          >
            <SelectTrigger className="!h-8 text-sm">
              <SelectValue
                placeholder={t('formBuilder:labels.selectApprover')}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                {t('formBuilder:labels.noneWorkflowOnly')}
              </SelectItem>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.full_name || p.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            {t('formBuilder:labels.approverHint')}
          </p>
        </SettingRow>
      </div>

      <Tabs defaultValue="messages" className="mt-4">
        <TabsList className="h-8">
          <TabsTrigger value="messages" className="text-xs">
            {t('formBuilder:labels.messages')}
          </TabsTrigger>
          <TabsTrigger value="canvas" className="text-xs">
            {t('formBuilder:labels.canvas')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="messages" className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingRow label={t('formBuilder:labels.loadingText')}>
              <Input
                value={settings.loadingText ?? ''}
                onChange={(e) => patchSettings({ loadingText: e.target.value })}
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.validationMessage')}>
              <Input
                value={settings.validationMessage ?? ''}
                onChange={(e) =>
                  patchSettings({ validationMessage: e.target.value })
                }
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.successTitle')}>
              <Input
                value={settings.successTitle ?? ''}
                onChange={(e) =>
                  patchSettings({ successTitle: e.target.value })
                }
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.successMessage')}>
              <Input
                value={settings.successMessage ?? ''}
                onChange={(e) =>
                  patchSettings({ successMessage: e.target.value })
                }
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.errorTitle')}>
              <Input
                value={settings.errorTitle ?? ''}
                onChange={(e) => patchSettings({ errorTitle: e.target.value })}
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.errorMessage')}>
              <Input
                value={settings.errorMessage ?? ''}
                onChange={(e) =>
                  patchSettings({ errorMessage: e.target.value })
                }
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.cancelConfirmation')}>
              <Input
                value={settings.cancelConfirm ?? ''}
                onChange={(e) =>
                  patchSettings({ cancelConfirm: e.target.value })
                }
                className="h-9 text-sm"
              />
            </SettingRow>
            <SettingRow label={t('formBuilder:labels.resetConfirmation')}>
              <Input
                value={settings.resetConfirm ?? ''}
                onChange={(e) =>
                  patchSettings({ resetConfirm: e.target.value })
                }
                className="h-9 text-sm"
              />
            </SettingRow>
          </div>
        </TabsContent>
        <TabsContent value="canvas" className="mt-3 space-y-4">
          <SettingRow label={t('formBuilder:labels.formNavigation')}>
            <ToggleGroup
              type="single"
              value={settings.navigationMode ?? 'single'}
              onValueChange={(v) => {
                if (v)
                  patchSettings({ navigationMode: v as FormNavigationMode });
              }}
              className="flex flex-wrap justify-start gap-1 ml-1"
            >
              <ToggleGroupItem value="single" className="h-8 px-3 text-xs">
                {t('formBuilder:labels.singlePage')}
              </ToggleGroupItem>
              <ToggleGroupItem value="stepper" className="h-8 px-3 text-xs">
                {t('formBuilder:labels.stepper')}
              </ToggleGroupItem>
              <ToggleGroupItem value="paginated" className="h-8 px-3 text-xs">
                {t('formBuilder:labels.paginated')}
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-[11px] text-muted-foreground">
              {settings.navigationMode === 'stepper'
                ? t('formBuilder:labels.navHintStepper')
                : settings.navigationMode === 'paginated'
                  ? t('formBuilder:labels.navHintPaginated')
                  : t('formBuilder:labels.navHintSingle')}
            </p>
          </SettingRow>
          {(settings.navigationMode ?? 'single') === 'paginated' && (
            <SettingRow label={t('formBuilder:labels.fieldsPerPage')}>
              <Input
                type="number"
                min={3}
                max={20}
                value={settings.fieldsPerPage ?? 8}
                onChange={(e) =>
                  patchSettings({
                    fieldsPerPage: Math.min(
                      20,
                      Math.max(3, Number(e.target.value) || 8),
                    ),
                  })
                }
                className="h-9 w-24 text-sm"
              />
            </SettingRow>
          )}
          <SettingRow label={t('formBuilder:labels.formLayout')}>
            <ToggleGroup
              type="single"
              value={layoutPreset}
              onValueChange={(v) => {
                if (v) onLayoutPresetChange(v as LayoutPreset);
              }}
              className="flex flex-wrap justify-start gap-1 ml-1"
            >
              <ToggleGroupItem value="free" className="h-8 px-3 text-xs">
                Free flow
              </ToggleGroupItem>
              <ToggleGroupItem value="1" className="h-8 px-3 text-xs">
                1 column
              </ToggleGroupItem>
              <ToggleGroupItem value="2" className="h-8 px-3 text-xs">
                2 columns
              </ToggleGroupItem>
              <ToggleGroupItem value="3" className="h-8 px-3 text-xs">
                3 columns
              </ToggleGroupItem>
              <ToggleGroupItem value="4" className="h-8 px-3 text-xs">
                4 columns
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-[11px] text-muted-foreground">
              {layoutPreset === 'free'
                ? 'Drag and resize fields freely on the canvas.'
                : `Fields snap to a ${layoutPreset}-column grid. Adjust each field’s column span in the properties panel.`}
            </p>
          </SettingRow>
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingRow label="Page size">
              <Select
                value={pageSizeId}
                onValueChange={(v) => patchPageSize(v as FormPageSizeId)}
              >
                <SelectTrigger className="!h-8 text-sm">
                  <SelectValue placeholder="Select page size" />
                </SelectTrigger>
                <SelectContent>
                  {FORM_PAGE_SIZE_OPTIONS.map((page) => (
                    <SelectItem key={page.id} value={page.id}>
                      {page.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {formatPageSizeHint(pageSizeId)} — print-oriented canvas size
              </p>
            </SettingRow>
            <SettingRow label="Snap to grid">
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input px-3">
                <Checkbox
                  checked={settings.snapToGrid !== false}
                  onCheckedChange={(checked) =>
                    patchSettings({ snapToGrid: checked === true })
                  }
                  disabled={layoutPreset !== 'free'}
                />
                <span
                  className={cn(
                    'text-sm',
                    layoutPreset !== 'free' && 'text-muted-foreground',
                  )}
                >
                  8px grid snap
                </span>
              </label>
            </SettingRow>
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

function PreviewPane({
  title,
  description,
  fields,
  settings,
}: {
  title: string;
  description: string;
  fields: FormField[];
  settings: FormSettings;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant?: 'default' | 'destructive';
    onConfirm: () => void;
  } | null>(null);
  const valid = useMemo(() => isFormValid(fields, values), [fields, values]);

  function handleAction(action: ButtonAction | undefined) {
    if (action === 'reset') {
      setConfirm({
        title: 'Clear form?',
        description:
          settings.resetConfirm ||
          DEFAULT_SETTINGS.resetConfirm ||
          'Clear all entered values?',
        confirmLabel: 'Clear all',
        variant: 'destructive',
        onConfirm: () => {
          setValues({});
          toast.success('Form cleared');
        },
      });
    } else if (action === 'cancel') {
      setConfirm({
        title: 'Leave form?',
        description:
          settings.cancelConfirm ||
          DEFAULT_SETTINGS.cancelConfirm ||
          'Discard your changes and leave this form?',
        confirmLabel: 'Discard changes',
        variant: 'destructive',
        onConfirm: () => toast('Cancel confirmed (preview only)'),
      });
    } else if (action === 'back') {
      toast('Back (preview)');
    } else if (action === 'submit') {
      if (!valid)
        return toast.error(
          settings.validationMessage ||
          DEFAULT_SETTINGS.validationMessage ||
          'Please complete all required fields.',
        );
      toast.loading(
        settings.loadingText ||
        DEFAULT_SETTINGS.loadingText ||
        'Submitting your request...',
        {
          id: 'preview-submit',
        },
      );
      setTimeout(() => {
        toast.success(
          settings.successTitle ||
          DEFAULT_SETTINGS.successTitle ||
          'Submitted',
          {
            id: 'preview-submit',
            description: settings.successMessage,
          },
        );
      }, 800);
    }
  }

  return (
    <>
      <Card className="mx-auto h-fit w-full max-w-5xl overflow-hidden border-border/80 shadow-elegant">
        <div className="border-b border-border bg-muted/30 px-6 py-4">
          <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
            Live preview
          </span>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">
            {title || 'Untitled form'}
          </h2>
          {description && (
            <p className="mt-1 text-muted-foreground">{description}</p>
          )}
        </div>
        <div className="h-fit p-6 md:p-8">
          {fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('formBuilder:noFieldsYet')}
            </p>
          ) : (
            <FormPagedRenderer
              fields={fields}
              settings={settings}
              values={values}
              onChange={(id, v) =>
                setValues((s) => handleConditionalFormChange(fields, s, id, v))
              }
              onAction={handleAction}
              valid={valid}
              responsiveCanvas
            />
          )}
        </div>
      </Card>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.title}
        description={confirm?.description ?? ''}
        confirmLabel={confirm?.confirmLabel}
        variant={confirm?.variant}
        onConfirm={() => {
          confirm?.onConfirm();
          setConfirm(null);
        }}
      />
    </>
  );
}

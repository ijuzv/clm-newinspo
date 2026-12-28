import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type SVGProps,
} from 'react';
import {
  AlignLeft,
  Building2,
  Calendar,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  CircleDot,
  DollarSign,
  Hash,
  Heading,
  FormHeader,
  Layers,
  Link2,
  ListChecks,
  ListPlus,
  Mail,
  Megaphone,
  Minus,
  PanelTop,
  Percent,
  Phone,
  Pilcrow,
  Stepper,
  Terms,
  ToggleLeft,
  Type,
  User,
  Upload,
  KeyRound,
  ChevronDown,
} from './icons.js';
import type { FieldType, FormField } from '../lib/form-types.js';
import { fieldTypeLabel } from '../lib/form-i18n.js';
import { cn } from '../lib/utils.js';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../ui/collapsible.js';
import { useTranslation } from '@clm/language';

type IconComponent = ComponentType<
  SVGProps<SVGSVGElement> & { strokeWidth?: number }
>;

type PaletteItem = {
  key: string;
  type: FieldType;
  icon: IconComponent;
  descriptionKey: string;
  defaults?: Partial<FormField>;
};

type PaletteCategory = {
  id: string;
  items: PaletteItem[];
};

const CATEGORIES: PaletteCategory[] = [
  {
    id: 'text',
    items: [
      { key: 'text', type: 'text', icon: Type, descriptionKey: 'singleLine' },
      {
        key: 'textarea',
        type: 'textarea',
        icon: AlignLeft,
        descriptionKey: 'multiLine',
      },
      {
        key: 'richtext',
        type: 'richtext',
        icon: Pilcrow,
        descriptionKey: 'richText',
      },
      { key: 'email', type: 'email', icon: Mail, descriptionKey: 'email' },
      { key: 'phone', type: 'phone', icon: Phone, descriptionKey: 'phone' },
      { key: 'url', type: 'url', icon: Link2, descriptionKey: 'url' },
    ],
  },
  {
    id: 'numbers',
    items: [
      { key: 'number', type: 'number', icon: Hash, descriptionKey: 'number' },
      {
        key: 'currency',
        type: 'currency',
        icon: DollarSign,
        descriptionKey: 'currency',
      },
      {
        key: 'percentage',
        type: 'percentage',
        icon: Percent,
        descriptionKey: 'percentage',
      },
    ],
  },
  {
    id: 'date',
    items: [
      { key: 'date', type: 'date', icon: Calendar, descriptionKey: 'date' },
      {
        key: 'datetime',
        type: 'datetime',
        icon: CalendarClock,
        descriptionKey: 'dateTime',
      },
      {
        key: 'daterange',
        type: 'daterange',
        icon: CalendarRange,
        descriptionKey: 'dateRange',
      },
    ],
  },
  {
    id: 'choices',
    items: [
      {
        key: 'select',
        type: 'select',
        icon: ListChecks,
        descriptionKey: 'dropdown',
      },
      {
        key: 'multiselect',
        type: 'multiselect',
        icon: ListPlus,
        descriptionKey: 'multiSelect',
        defaults: { options: ['Option 1', 'Option 2'] },
      },
      { key: 'radio', type: 'radio', icon: CircleDot, descriptionKey: 'radio' },
      {
        key: 'checkbox',
        type: 'checkbox',
        icon: CheckSquare,
        descriptionKey: 'checkbox',
      },
      {
        key: 'toggle',
        type: 'toggle',
        icon: ToggleLeft,
        descriptionKey: 'toggle',
      },
      {
        key: 'currency-code',
        type: 'currency',
        icon: DollarSign,
        descriptionKey: 'currencyCodeOnly',
        defaults: {
          label: 'Currency',
          currencyCode: 'USD',
          currencyCodeOnly: true,
        },
      },
    ],
  },
  {
    id: 'lookups',
    items: [
      { key: 'user', type: 'user', icon: User, descriptionKey: 'user' },
      {
        key: 'department',
        type: 'department',
        icon: Building2,
        descriptionKey: 'department',
      },
      {
        key: 'vendor',
        type: 'vendor',
        icon: Building2,
        descriptionKey: 'vendor',
      },
      { key: 'role', type: 'role', icon: KeyRound, descriptionKey: 'role' },
    ],
  },
  {
    id: 'advanced',
    items: [
      {
        key: 'file',
        type: 'file',
        icon: Upload,
        descriptionKey: 'fileUpload',
        defaults: { accept: '', maxSizeMB: 30, multiple: false },
      },
      { key: 'terms', type: 'terms', icon: Terms, descriptionKey: 'terms' },
    ],
  },
  {
    id: 'criteria',
    items: [
      {
        key: 'evaluationCriteria',
        type: 'evaluationCriteria',
        icon: ListChecks,
        descriptionKey: 'evaluationCriteria',
        defaults: { label: 'Evaluation Criteria', colSpan: 2 },
      },
      {
        key: 'pricingCriteria',
        type: 'pricingCriteria',
        icon: DollarSign,
        descriptionKey: 'pricingCriteria',
        defaults: { label: 'Pricing Criteria', colSpan: 2 },
      },
    ],
  },
  {
    id: 'layout',
    items: [
      {
        key: 'formheader',
        type: 'formheader',
        icon: FormHeader,
        descriptionKey: 'brandedHeader',
        defaults: {
          label: '',
          subtitle: '',
          metaText: '',
          imageUrl: '',
          darkImageUrl: '',
        },
      },
      {
        key: 'section',
        type: 'section',
        icon: Layers,
        descriptionKey: 'section',
      },
      { key: 'header', type: 'header', icon: Heading, descriptionKey: 'header' },
      {
        key: 'paragraph',
        type: 'paragraph',
        icon: AlignLeft,
        descriptionKey: 'paragraph',
      },
      {
        key: 'separator',
        type: 'separator',
        icon: Minus,
        descriptionKey: 'divider',
      },
      {
        key: 'accordion',
        type: 'accordion',
        icon: PanelTop,
        descriptionKey: 'accordion',
      },
      {
        key: 'stepper',
        type: 'stepper',
        icon: Stepper,
        descriptionKey: 'step',
        defaults: {
          label: 'Next step',
          subtitle: 'Fields below belong to this step',
        },
      },
    ],
  },
  {
    id: 'display',
    items: [
      {
        key: 'banner',
        type: 'banner',
        icon: Megaphone,
        descriptionKey: 'banner',
      },
    ],
  },
];

function emptyOpenState(): Record<string, boolean> {
  return Object.fromEntries(CATEGORIES.map((cat) => [cat.id, false]));
}

interface FieldPaletteProps {
  onAdd: (type: FieldType, defaults?: Partial<FormField>) => void;
  orientation?: 'vertical' | 'horizontal';
  /** Parent can render Expand/Collapse in the sticky sidebar header. */
  onExpandControlsReady?: (controls: {
    allExpanded: boolean;
    toggleAll: () => void;
  }) => void;
}

function PaletteTile({
  item,
  onAdd,
  compact = false,
}: {
  item: PaletteItem;
  onAdd: (type: FieldType, defaults?: Partial<FormField>) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { type, icon: Icon, descriptionKey, defaults } = item;
  const label = fieldTypeLabel(t, type);
  const description = t(`formBuilder:palette.${descriptionKey}`);

  return (
    <button
      type="button"
      title={description ? `${label} — ${description}` : label}
      onClick={() => onAdd(type, defaults)}
      className={cn('fb-palette-item', compact && 'fb-palette-item--compact')}
      aria-label={label}
    >
      <span className="fb-palette-icon">
        <Icon strokeWidth={1.5} />
      </span>
      {!compact && <span className="fb-palette-label">{label}</span>}
    </button>
  );
}

function PaletteCategorySection({
  category,
  onAdd,
  open,
  onOpenChange,
}: {
  category: PaletteCategory;
  onAdd: (type: FieldType, defaults?: Partial<FormField>) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const title = t(`formBuilder:categories.${category.id}`);

  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
      className="fb-palette-segment"
    >
      <CollapsibleTrigger className="fb-palette-segment-trigger">
        <span className="fb-palette-segment-title">{title}</span>
        <span className="fb-palette-segment-meta">
          <span className="fb-palette-segment-count">
            {category.items.length}
          </span>
          <ChevronDown className="fb-palette-segment-chevron" strokeWidth={2} />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="fb-palette-segment-body">
        <div className="fb-palette-grid">
          {category.items.map((item) => (
            <PaletteTile key={item.key} item={item} onAdd={onAdd} />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ToolbarPalette({
  onAdd,
  orientation,
  onExpandControlsReady,
}: {
  onAdd: (type: FieldType, defaults?: Partial<FormField>) => void;
  orientation: 'vertical' | 'horizontal';
  onExpandControlsReady?: FieldPaletteProps['onExpandControlsReady'];
}) {
  const { t } = useTranslation();
  const compact = orientation === 'horizontal';
  const [openMap, setOpenMap] =
    useState<Record<string, boolean>>(emptyOpenState);

  const allExpanded = useMemo(
    () => CATEGORIES.every((cat) => openMap[cat.id]),
    [openMap],
  );

  const toggleAll = useCallback(() => {
    setOpenMap((prev) => {
      const nextOpen = !CATEGORIES.every((cat) => prev[cat.id]);
      return Object.fromEntries(CATEGORIES.map((cat) => [cat.id, nextOpen]));
    });
  }, []);

  useEffect(() => {
    onExpandControlsReady?.({ allExpanded, toggleAll });
  }, [allExpanded, toggleAll, onExpandControlsReady]);

  if (compact) {
    return (
      <div className="fb-palette-strip ">
        {CATEGORIES.flatMap((cat) =>
          cat.items.map((item) => (
            <PaletteTile key={item.key} item={item} onAdd={onAdd} compact />
          )),
        )}
      </div>
    );
  }

  return (
    <div className="fb-palette">
      {!onExpandControlsReady && (
        <div className="fb-palette-toolbar">
          <button
            type="button"
            className="fb-palette-toolbar-btn"
            onClick={toggleAll}
          >
            {allExpanded
              ? t('formBuilder:collapseAll')
              : t('formBuilder:expandAll')}
          </button>
        </div>
      )}
      {CATEGORIES.map((cat) => (
        <PaletteCategorySection
          key={cat.id}
          category={cat}
          onAdd={onAdd}
          open={openMap[cat.id] ?? false}
          onOpenChange={(open) =>
            setOpenMap((prev) => ({ ...prev, [cat.id]: open }))
          }
        />
      ))}
    </div>
  );
}

export function FieldPalette({
  onAdd,
  orientation = 'vertical',
  onExpandControlsReady,
}: FieldPaletteProps) {
  return (
    <ToolbarPalette
      onAdd={onAdd}
      orientation={orientation}
      onExpandControlsReady={onExpandControlsReady}
    />
  );
}

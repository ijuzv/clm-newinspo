import type {
  ColumnCount,
  ColSpan,
  FieldAlign,
  FieldType,
  FormField,
  FormSettings,
} from './form-types.js';

export const GRID_COLS_CLASS: Record<ColumnCount, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};

/** Runtime fill layout — collapse to 1 col on small screens. */
export const RESPONSIVE_GRID_COLS_CLASS: Record<ColumnCount, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

export const COL_SPAN_CLASS: Record<ColSpan, string> = {
  1: 'col-span-1',
  2: 'col-span-2',
  3: 'col-span-3',
  4: 'col-span-4',
};

export function getColumnCount(settings: FormSettings): ColumnCount {
  const n = settings.columnCount ?? 2;
  if (n <= 1) return 1;
  if (n >= 4) return 4;
  return n as ColumnCount;
}

export function resolveFieldColSpan(
  field: FormField,
  columnCount: ColumnCount,
): ColSpan {
  const raw = field.colSpan ?? columnCount;
  return Math.min(Math.max(1, raw), columnCount) as ColSpan;
}

export function colSpanLabel(span: ColSpan, columnCount: ColumnCount): string {
  if (span >= columnCount) {
    return columnCount === 1
      ? 'Full width'
      : `Full width (${columnCount} columns)`;
  }
  const pct = Math.round((span / columnCount) * 100);
  return `${span} column${span > 1 ? 's' : ''} · ${pct}% width`;
}

export type LayoutMode = 'grid' | 'free';

export const CANVAS_DEFAULT_WIDTH = 794;
export const CANVAS_MIN_HEIGHT = 1123;
export const SNAP_GRID = 8;

export const FIELD_DEFAULT_SIZES: Record<
  FieldType,
  { width: number; height: number; minWidth: number; minHeight: number }
> = {
  text: { width: 320, height: 80, minWidth: 160, minHeight: 64 },
  email: { width: 320, height: 80, minWidth: 160, minHeight: 64 },
  number: { width: 200, height: 80, minWidth: 120, minHeight: 64 },
  currency: { width: 320, height: 80, minWidth: 200, minHeight: 64 },
  date: { width: 220, height: 80, minWidth: 140, minHeight: 64 },
  timestamp: { width: 360, height: 96, minWidth: 240, minHeight: 80 },
  phone: { width: 340, height: 80, minWidth: 240, minHeight: 64 },
  textarea: { width: 420, height: 140, minWidth: 200, minHeight: 100 },
  richtext: { width: 480, height: 260, minWidth: 280, minHeight: 200 },
  select: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  checkbox: { width: 280, height: 56, minWidth: 160, minHeight: 48 },
  terms: { width: 420, height: 120, minWidth: 240, minHeight: 80 },
  multicheckbox: { width: 320, height: 140, minWidth: 200, minHeight: 100 },
  radio: { width: 320, height: 140, minWidth: 200, minHeight: 100 },
  file: { width: 380, height: 168, minWidth: 240, minHeight: 140 },
  signature: { width: 420, height: 160, minWidth: 280, minHeight: 120 },
  button: { width: 148, height: 44, minWidth: 100, minHeight: 40 },
  separator: { width: 480, height: 40, minWidth: 200, minHeight: 32 },
  header: { width: 480, height: 72, minWidth: 240, minHeight: 48 },
  banner: { width: 480, height: 88, minWidth: 240, minHeight: 56 },
  url: { width: 320, height: 80, minWidth: 160, minHeight: 64 },
  percentage: { width: 160, height: 80, minWidth: 120, minHeight: 64 },
  datetime: { width: 360, height: 96, minWidth: 240, minHeight: 80 },
  daterange: { width: 672, height: 120, minWidth: 280, minHeight: 100 },
  multiselect: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  toggle: { width: 320, height: 88, minWidth: 220, minHeight: 72 },
  user: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  users: { width: 320, height: 140, minWidth: 200, minHeight: 100 },
  department: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  vendor: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  group: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  manager: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  role: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  roles: { width: 320, height: 140, minWidth: 200, minHeight: 100 },
  lookup: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  dynamicselect: { width: 300, height: 80, minWidth: 180, minHeight: 64 },
  api: { width: 420, height: 72, minWidth: 240, minHeight: 56 },
  section: { width: 480, height: 64, minWidth: 240, minHeight: 48 },
  paragraph: { width: 480, height: 88, minWidth: 240, minHeight: 56 },
  accordion: { width: 480, height: 128, minWidth: 240, minHeight: 72 },
  stepper: { width: 480, height: 56, minWidth: 240, minHeight: 48 },
  alert: { width: 480, height: 88, minWidth: 240, minHeight: 56 },
  formheader: { width: 480, height: 112, minWidth: 280, minHeight: 88 },
  formula: { width: 280, height: 72, minWidth: 160, minHeight: 56 },
  evaluationCriteria: { width: 760, height: 280, minWidth: 400, minHeight: 220 },
  pricingCriteria: { width: 920, height: 300, minWidth: 480, minHeight: 220 },
  total: { width: 240, height: 72, minWidth: 140, minHeight: 56 },
  approver: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
  reviewer: { width: 280, height: 80, minWidth: 160, minHeight: 64 },
};

/** Collapsed accordion shows header only (px). */
export const ACCORDION_HEADER_HEIGHT = 42;

export function accordionFieldHeight(
  field: FormField,
  expanded: boolean,
): number {
  const full = field.height ?? FIELD_DEFAULT_SIZES.accordion.height;
  return expanded ? full : ACCORDION_HEADER_HEIGHT;
}

export function accordionContentHeight(field: FormField): number {
  const full = field.height ?? FIELD_DEFAULT_SIZES.accordion.height;
  return Math.max(48, full - ACCORDION_HEADER_HEIGHT);
}

export function fieldAlignClass(align?: FieldAlign): string {
  switch (align ?? 'left') {
    case 'center':
      return 'justify-center';
    case 'right':
      return 'justify-end';
    default:
      return 'justify-start';
  }
}

export function reorderFields(
  fields: FormField[],
  dragId: string,
  dropId: string,
): FormField[] {
  if (dragId === dropId) return fields;
  const from = fields.findIndex((f) => f.id === dragId);
  const to = fields.findIndex((f) => f.id === dropId);
  if (from < 0 || to < 0) return fields;
  const next = [...fields];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function spanFromDragDelta(
  originSpan: ColSpan,
  deltaX: number,
  columnCount: ColumnCount,
  colW: number,
  gap = 16,
): ColSpan {
  const step = colW + gap;
  const deltaCols = Math.round(deltaX / step);
  return Math.max(1, Math.min(columnCount, originSpan + deltaCols)) as ColSpan;
}

export function patchColSpan(
  field: FormField,
  span: ColSpan,
  columnCount: ColumnCount,
  canvasWidth: number,
): Partial<FormField> {
  const resolved = Math.min(span, columnCount) as ColSpan;
  return {
    colSpan: resolved,
    width: widthForColSpan(resolved, columnCount, canvasWidth),
  };
}

export function widthForColSpan(
  span: ColSpan,
  columnCount: ColumnCount,
  canvasWidth: number,
  gap = 16,
  paddingX = 40,
): number {
  const colW = columnContentWidth(canvasWidth, columnCount, gap, paddingX);
  return span * colW + Math.max(0, span - 1) * gap;
}

/** Inner width of one column on the canvas. */
export function columnContentWidth(
  canvasWidth: number,
  columnCount: ColumnCount,
  gap = 16,
  paddingX = 40,
): number {
  const inner = canvasWidth - paddingX * 2;
  if (columnCount <= 1) return inner;
  return Math.floor((inner - gap * (columnCount - 1)) / columnCount);
}

export type LayoutPreset = 'free' | '1' | '2' | '3' | '4';

export function layoutPresetFromSettings(settings: FormSettings): LayoutPreset {
  if (settings.layoutMode === 'free') return 'free';
  return String(getColumnCount(settings)) as LayoutPreset;
}

export function settingsFromLayoutPreset(
  preset: LayoutPreset,
  settings: FormSettings,
): FormSettings {
  if (preset === 'free') {
    return { ...settings, layoutMode: 'free' };
  }
  const columnCount = Number(preset) as ColumnCount;
  return { ...settings, layoutMode: 'grid', columnCount };
}

export function migrateToGridLayout(
  fields: FormField[],
  settings: FormSettings,
): FormField[] {
  const columnCount = getColumnCount(settings);
  const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;

  const sorted = [...fields].sort(
    (a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0),
  );

  return sorted.map((field) => {
    const size = FIELD_DEFAULT_SIZES[field.type];
    const colW = columnContentWidth(canvasWidth, columnCount);
    const w = field.width ?? size.width;
    const span = field.colSpan
      ? resolveFieldColSpan(field, columnCount)
      : (Math.max(
          1,
          Math.min(columnCount, Math.round(w / colW) || 1),
        ) as ColSpan);
    const width = widthForColSpan(span, columnCount, canvasWidth);
    return withGridLayoutDefaults(
      {
        ...field,
        colSpan: span,
        width,
        height: field.height ?? size.height,
      },
      columnCount,
    );
  });
}

export function migrateFieldsToFreeLayout(
  fields: FormField[],
  settings: FormSettings,
): FormField[] {
  const columnCount = getColumnCount(settings);
  const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
  let y = 40;

  return fields.map((field) => {
    if (field.x != null && field.y != null && settings.layoutMode === 'free') {
      return field;
    }
    const size = FIELD_DEFAULT_SIZES[field.type];
    const span = resolveFieldColSpan(field, columnCount);
    const width = widthForColSpan(span, columnCount, canvasWidth);
    const height = field.height ?? size.height;
    const next = {
      ...field,
      x: 40,
      y,
      width,
      height,
    };
    y = snap(y + height + 24);
    return next;
  });
}

export function reflowFieldWidthsForColumns(
  fields: FormField[],
  settings: FormSettings,
): FormField[] {
  const columnCount = getColumnCount(settings);
  const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
  const mode = settings.layoutMode ?? 'free';

  return fields.map((field) => {
    const span = resolveFieldColSpan(field, columnCount);
    const width = widthForColSpan(span, columnCount, canvasWidth);
    const size = FIELD_DEFAULT_SIZES[field.type];
    if (mode === 'grid') {
      return { ...field, colSpan: span, width };
    }
    return { ...field, colSpan: span, width: Math.max(size.minWidth, width) };
  });
}

export function snap(value: number, grid = SNAP_GRID): number {
  return Math.round(value / grid) * grid;
}

export function getLayoutMode(
  settings: FormSettings,
  fields: FormField[],
): LayoutMode {
  if (settings.layoutMode) return settings.layoutMode;
  return fields.some((f) => f.x != null && f.y != null) ? 'free' : 'grid';
}

export function nextFieldPosition(fields: FormField[]): {
  x: number;
  y: number;
} {
  if (fields.length === 0) return { x: 40, y: 40 };

  let maxBottom = 40;
  for (const f of fields) {
    const y = f.y ?? 40;
    const h = f.height ?? FIELD_DEFAULT_SIZES[f.type].height;
    maxBottom = Math.max(maxBottom, y + h);
  }
  return { x: 40, y: snap(maxBottom + 24) };
}

export function withGridLayoutDefaults(
  field: FormField,
  columnCount: ColumnCount = 2,
): FormField {
  if (field.type === 'button') {
    const colSpan = resolveFieldColSpan(
      { ...field, colSpan: field.colSpan ?? 1 },
      columnCount,
    );
    return {
      ...field,
      colSpan,
      fieldAlign: field.fieldAlign ?? 'left',
    };
  }
  const compact =
    field.type === 'separator' ||
    field.type === 'number' ||
    field.type === 'currency' ||
    field.type === 'date';
  const colSpan = field.colSpan ?? (compact ? 1 : columnCount);
  return {
    ...field,
    colSpan: resolveFieldColSpan({ ...field, colSpan }, columnCount),
  };
}

export function withFreeLayoutDefaults(
  field: FormField,
  fields: FormField[],
): FormField {
  const size = FIELD_DEFAULT_SIZES[field.type];
  const pos = nextFieldPosition(fields);
  const width =
    field.width ??
    (field.colSpan === 2
      ? Math.min(CANVAS_DEFAULT_WIDTH - 80, size.width + 120)
      : size.width);

  return {
    ...field,
    x: field.x ?? pos.x,
    y: field.y ?? pos.y,
    width,
    height: field.height ?? size.height,
  };
}

export function computeCanvasHeight(
  fields: FormField[],
  settings: FormSettings,
): number {
  const base = settings.canvasHeight ?? CANVAS_MIN_HEIGHT;
  if (fields.length === 0) return base;

  let maxBottom = 0;
  for (const f of fields) {
    const y = f.y ?? 0;
    const h = f.height ?? FIELD_DEFAULT_SIZES[f.type].height;
    maxBottom = Math.max(maxBottom, y + h);
  }
  return Math.max(base, snap(maxBottom + 80));
}

export function clampFieldBounds(
  field: FormField,
  patch: Partial<Pick<FormField, 'x' | 'y' | 'width' | 'height'>>,
  canvasWidth: number,
  canvasHeight: number,
): Partial<Pick<FormField, 'x' | 'y' | 'width' | 'height'>> {
  const size = FIELD_DEFAULT_SIZES[field.type];
  const x = snap(patch.x ?? field.x ?? 0);
  const y = snap(patch.y ?? field.y ?? 0);
  const width = Math.max(
    size.minWidth,
    Math.min(patch.width ?? field.width ?? size.width, canvasWidth - x - 16),
  );
  const height = Math.max(
    size.minHeight,
    Math.min(
      patch.height ?? field.height ?? size.height,
      canvasHeight - y - 16,
    ),
  );
  return {
    x: Math.max(0, Math.min(x, canvasWidth - size.minWidth)),
    y: Math.max(0, Math.min(y, canvasHeight - size.minHeight)),
    width: snap(width),
    height: snap(height),
  };
}

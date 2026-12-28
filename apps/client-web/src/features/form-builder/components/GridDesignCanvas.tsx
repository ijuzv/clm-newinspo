import {
  useCallback,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FieldRenderer } from '../../../components/FieldRenderer.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import {
  CANVAS_DEFAULT_WIDTH,
  CANVAS_MIN_HEIGHT,
  COL_SPAN_CLASS,
  GRID_COLS_CLASS,
  colSpanLabel,
  columnContentWidth,
  fieldAlignClass,
  getColumnCount,
  patchColSpan,
  resolveFieldColSpan,
  spanFromDragDelta,
} from '../lib/form-layout.js';
import { useTranslation } from '@clm/language';
import {
  getVisibleFields,
  handleConditionalFormChange,
  type ColSpan,
  type FormField,
  type FormSettings,
} from '../lib/form-types.js';
import { fieldTypeLabel } from '../lib/form-i18n.js';
import { cn } from '../lib/utils.js';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Trash2,
} from './icons.js';

interface GridDesignCanvasProps {
  fields: FormField[];
  settings: FormSettings;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<FormField>) => void;
  onReorder: (dragId: string, dropId: string) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
}

export function GridDesignCanvas({
  fields,
  settings,
  selectedId,
  onSelect,
  onUpdate,
  onReorder,
  onRemove,
  onDuplicate,
}: GridDesignCanvasProps) {
  const { t } = useTranslation();
  const [canvasValues, setCanvasValues] = useState<Record<string, unknown>>({});
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const resizeRef = useRef<{
    id: string;
    originSpan: ColSpan;
    startX: number;
  } | null>(null);

  const columnCount = getColumnCount(settings);
  const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
  const canvasHeight = settings.canvasHeight ?? CANVAS_MIN_HEIGHT;
  const colW = columnContentWidth(canvasWidth, columnCount);

  const onResizeMove = useCallback(
    (e: PointerEvent) => {
      const resize = resizeRef.current;
      if (!resize) return;
      const field = fields.find((f) => f.id === resize.id);
      if (!field) return;
      const deltaX = e.clientX - resize.startX;
      const span = spanFromDragDelta(
        resize.originSpan,
        deltaX,
        columnCount,
        colW,
      );
      onUpdate(resize.id, patchColSpan(field, span, columnCount, canvasWidth));
    },
    [canvasWidth, colW, columnCount, fields, onUpdate],
  );

  const endResize = useCallback(() => {
    resizeRef.current = null;
    window.removeEventListener('pointermove', onResizeMove);
    window.removeEventListener('pointerup', endResize);
  }, [onResizeMove]);

  function startSpanResize(e: ReactPointerEvent, field: FormField) {
    e.stopPropagation();
    e.preventDefault();
    onSelect(field.id);
    const span = resolveFieldColSpan(field, columnCount);
    resizeRef.current = { id: field.id, originSpan: span, startX: e.clientX };
    window.addEventListener('pointermove', onResizeMove);
    window.addEventListener('pointerup', endResize);
  }

  function nudgeSpan(field: FormField, delta: number) {
    const current = resolveFieldColSpan(field, columnCount);
    const next = Math.max(1, Math.min(columnCount, current + delta)) as ColSpan;
    onUpdate(field.id, patchColSpan(field, next, columnCount, canvasWidth));
  }

  function handleDragStart(e: DragEvent, id: string) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    setDraggingId(id);
  }

  function handleDragOver(e: DragEvent, id: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggingId !== id) setDragOverId(id);
  }

  function handleDrop(e: DragEvent, dropId: string) {
    e.preventDefault();
    e.stopPropagation();
    const dragId = e.dataTransfer.getData('text/plain') || draggingId;
    if (dragId && dragId !== dropId) onReorder(dragId, dropId);
    setDraggingId(null);
    setDragOverId(null);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDragOverId(null);
  }

  return (
    <div
      className="mx-auto min-h-0 shrink-0 overflow-visible bg-zinc-50/60 dark:bg-clm-surface/60 p-2 sm:p-3"
      style={{ width: canvasWidth + 24 }}
    >
      <div
        className="mx-auto"
        style={{ maxWidth: canvasWidth, width: canvasWidth }}
      >
        <div
          className="relative rounded-lg border border-zinc-300 bg-clm-surface p-4 sm:p-5 md:p-6 shadow-sm"
          style={fields.length === 0 ? { minHeight: canvasHeight } : undefined}
          onClick={() => onSelect(null)}
        >
          <div
            className="pointer-events-none absolute inset-x-6 top-6 bottom-6 grid gap-4 opacity-40"
            style={{
              gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: columnCount }).map((_, i) => (
              <div
                key={i}
                className="rounded-md border border-dashed border-primary/25 bg-primary/[0.03]"
              />
            ))}
          </div>

          {fields.length === 0 ? (
            <div className="relative flex min-h-full flex-col items-center justify-center p-8 text-center">
              <p className="text-base font-medium text-foreground">
                {columnCount}-column grid layout
              </p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Add components, drag the grip to reorder, drag the right edge to
                resize column span, and set left / center / right alignment in
                properties.
              </p>
            </div>
          ) : (
            <div
              className={cn(
                'relative grid gap-x-4 gap-y-7',
                GRID_COLS_CLASS[columnCount],
              )}
              onClick={(e) => e.stopPropagation()}
            >
              {getVisibleFields(fields, canvasValues).map((field) => {
                const selected = field.id === selectedId;
                const span = resolveFieldColSpan(field, columnCount);
                const isDragging = draggingId === field.id;
                const isDropTarget =
                  dragOverId === field.id && draggingId !== field.id;

                return (
                  <div
                    key={field.id}
                    onDragOver={(e) => handleDragOver(e, field.id)}
                    onDragLeave={() =>
                      setDragOverId((id) => (id === field.id ? null : id))
                    }
                    onDrop={(e) => handleDrop(e, field.id)}
                    className={cn(
                      'group relative min-w-0 rounded-lg transition-shadow',
                      COL_SPAN_CLASS[span],
                      selected
                        ? 'z-20 ring-2 ring-sky-400/70 ring-offset-2 ring-offset-white'
                        : 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-sky-300',
                      isDragging && 'opacity-50',
                      isDropTarget && 'ring-2 ring-dashed ring-sky-300',
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(field.id);
                    }}
                  >
                    {selected && (
                      <div
                        className="absolute -top-9 left-0 z-40 flex items-center gap-0.5 rounded-lg border border-brand-border bg-clm-surface dark:bg-clm-surface px-1 py-0.5 shadow-md"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          draggable
                          className="flex h-6 w-6 cursor-grab items-center justify-center rounded hover:bg-muted active:cursor-grabbing"
                          title="Drag to reorder"
                          onDragStart={(e) => {
                            e.stopPropagation();
                            handleDragStart(e, field.id);
                          }}
                          onDragEnd={handleDragEnd}
                        >
                          <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                        <Badge
                          variant="secondary"
                          className="h-6 px-1.5 text-[10px]"
                        >
                          {fieldTypeLabel(t, field.type)}
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          title="Narrower"
                          disabled={span <= 1}
                          onClick={() => nudgeSpan(field, -1)}
                        >
                          <ChevronLeft className="h-3 w-3" />
                        </Button>
                        <span className="min-w-[1.25rem] text-center text-[10px] tabular-nums text-muted-foreground">
                          {span}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          title="Wider"
                          disabled={span >= columnCount}
                          onClick={() => nudgeSpan(field, 1)}
                        >
                          <ChevronRight className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => onDuplicate(field.id)}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                        {!field.locked && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive"
                            onClick={() => onRemove(field.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    )}

                    <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                      <span className="truncate text-[10px] font-medium text-muted-foreground">
                        {field.label}
                      </span>
                      <span className="shrink-0 text-[9px] text-muted-foreground/80">
                        {colSpanLabel(span, columnCount)}
                      </span>
                    </div>

                    <div
                      className={cn(
                        'flex w-full min-w-0',
                        fieldAlignClass(field.fieldAlign),
                      )}
                    >
                      <div
                        className={cn(
                          'min-w-0',
                          field.type === 'button'
                            ? 'w-auto max-w-full'
                            : 'w-full',
                        )}
                      >
                        <FieldRenderer
                          field={field}
                          value={canvasValues[field.id] ?? field.defaultValue}
                          onChange={(v) =>
                            setCanvasValues((s) =>
                              handleConditionalFormChange(fields, s, field.id, v),
                            )
                          }
                          mode="design"
                          allFields={fields}
                          allValues={canvasValues}
                        />
                      </div>
                    </div>

                    {!selected && (
                      <button
                        type="button"
                        draggable
                        className="absolute left-0 top-1/2 z-10 flex h-6 w-5 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded border border-transparent bg-transparent opacity-0 transition-opacity hover:border-border hover:bg-muted/80 group-hover:opacity-100 active:cursor-grabbing"
                        title="Drag to reorder"
                        onDragStart={(e) => {
                          e.stopPropagation();
                          handleDragStart(e, field.id);
                        }}
                        onDragEnd={handleDragEnd}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <GripVertical className="h-3 w-3 text-muted-foreground" />
                      </button>
                    )}

                    {selected && (
                      <button
                        type="button"
                        className="absolute -right-1.5 top-1/2 z-30 flex h-8 w-3 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-accent/50 bg-accent/90 shadow-sm"
                        title="Drag to change column span"
                        onPointerDown={(e) => startSpanResize(e, field)}
                      >
                        <span className="sr-only">Resize span</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

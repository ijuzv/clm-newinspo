import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FieldRenderer } from '../../../components/FieldRenderer.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { getFieldPayloadKey } from '../lib/form-field-utils.js';
import {
  CANVAS_DEFAULT_WIDTH,
  CANVAS_MIN_HEIGHT,
  accordionFieldHeight,
  clampFieldBounds,
  computeCanvasHeight,
  FIELD_DEFAULT_SIZES,
  snap,
} from '../lib/form-layout.js';
import { useTranslation } from '@clm/language';
import {
  getVisibleFields,
  handleConditionalFormChange,
  isDecorativeField,
  type FormField,
  type FormSettings,
} from '../lib/form-types.js';
import { fieldTypeLabel } from '../lib/form-i18n.js';
import { cn } from '../lib/utils.js';
import { Copy, GripVertical, Maximize2, Move, Trash2 } from './icons.js';

interface FloatingCanvasProps {
  fields: FormField[];
  settings: FormSettings;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<FormField>) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
}

type DragMode = 'move' | 'resize-se';

export function FloatingCanvas({
  fields,
  settings,
  selectedId,
  onSelect,
  onUpdate,
  onRemove,
  onDuplicate,
}: FloatingCanvasProps) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [canvasValues, setCanvasValues] = useState<Record<string, unknown>>({});
  const [accordionOpen, setAccordionOpen] = useState<Record<string, boolean>>(
    {},
  );
  const [viewportWidth, setViewportWidth] = useState(0);
  const dragRef = useRef<{
    id: string;
    mode: DragMode;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);

  const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
  const pageHeight = settings.canvasHeight ?? CANVAS_MIN_HEIGHT;
  const canvasHeight = Math.max(
    pageHeight,
    computeCanvasHeight(fields, settings),
  );
  const canvasScale = settings.canvasScale ?? 1;
  const snapGrid = settings.snapToGrid !== false;
  const fitScale =
    viewportWidth > 0 ? Math.min(1, viewportWidth / canvasWidth) : 1;
  const renderScale = canvasScale * fitScale;

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewportWidth(el.clientWidth - 8);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const applySnap = useCallback(
    (v: number) => (snapGrid ? snap(v) : v),
    [snapGrid],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const field = fields.find((f) => f.id === drag.id);
      if (!field) return;

      const dx = (e.clientX - drag.startX) / renderScale;
      const dy = (e.clientY - drag.startY) / renderScale;

      if (drag.mode === 'move') {
        onUpdate(
          drag.id,
          clampFieldBounds(
            field,
            {
              x: applySnap(drag.originX + dx),
              y: applySnap(drag.originY + dy),
            },
            canvasWidth,
            canvasHeight,
          ),
        );
      } else {
        onUpdate(
          drag.id,
          clampFieldBounds(
            field,
            {
              width: applySnap(drag.originW + dx),
              height: applySnap(drag.originH + dy),
            },
            canvasWidth,
            canvasHeight,
          ),
        );
      }
    },
    [applySnap, canvasHeight, canvasWidth, fields, onUpdate, renderScale],
  );

  const endDrag = useCallback(() => {
    dragRef.current = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
  }, [onPointerMove]);

  function startDrag(
    e: ReactPointerEvent,
    id: string,
    mode: DragMode,
    field: FormField,
  ) {
    e.stopPropagation();
    e.preventDefault();
    onSelect(id);
    dragRef.current = {
      id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      originX: field.x ?? 0,
      originY: field.y ?? 0,
      originW: field.width ?? FIELD_DEFAULT_SIZES[field.type].width,
      originH: field.height ?? FIELD_DEFAULT_SIZES[field.type].height,
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
  }

  function fieldValue(field: FormField) {
    if (canvasValues[field.id] !== undefined) return canvasValues[field.id];
    if (field.defaultValue !== undefined) return field.defaultValue;
    return undefined;
  }

  return (
    <div
      ref={viewportRef}
      className="mx-auto min-h-0 shrink-0 overflow-visible bg-zinc-50/60 dark:bg-clm-surface/60 p-2 sm:p-3"
      style={{
        width: canvasWidth * renderScale + 24,
        minHeight: canvasHeight * renderScale + 24,
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onSelect(null);
      }}
    >
      <div
        className="relative mx-auto"
        style={{
          width: canvasWidth * renderScale,
          minHeight: canvasHeight * renderScale,
          maxWidth: '100%',
        }}
      >
        <div
          ref={canvasRef}
          className="relative origin-top-left rounded-lg border border-zinc-300 bg-clm-surface shadow-sm"
          style={{
            width: canvasWidth,
            minHeight: canvasHeight,
            transform: `scale(${renderScale})`,
            backgroundImage:
              'radial-gradient(circle, oklch(0.85 0.02 250 / 0.35) 1px, transparent 1px)',
            backgroundSize: `${snapGrid ? 8 : 16}px ${snapGrid ? 8 : 16}px`,
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onSelect(null);
          }}
        >
          {fields.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-12 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <Move className="h-6 w-6" />
              </div>
              <p className="text-base font-medium text-foreground">
                Free-flow canvas
              </p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Add fields and drag them anywhere. Resize from the corner handle
                when selected.
              </p>
            </div>
          )}

          {getVisibleFields(fields, canvasValues).map((field) => {
            const selected = field.id === selectedId;
            const w = field.width ?? FIELD_DEFAULT_SIZES[field.type].width;
            const isAccordion = field.type === 'accordion';
            const expanded = accordionOpen[field.id] ?? false;
            const h = isAccordion
              ? accordionFieldHeight(field, expanded)
              : (field.height ?? FIELD_DEFAULT_SIZES[field.type].height);
            const payloadKey = getFieldPayloadKey(field);

            return (
              <div
                key={field.id}
                className={cn(
                  'absolute rounded-lg transition-all duration-150 p-1',
                  selected
                    ? 'z-20 ring-2 ring-sky-400/70 ring-offset-2 ring-offset-white shadow-sm'
                    : 'z-10 hover:outline hover:outline-1 hover:outline-dashed hover:outline-sky-300',
                )}
                style={{
                  left: field.x ?? 0,
                  top: field.y ?? 0,
                  width: w,
                  height: h,
                  overflow: isAccordion ? 'hidden' : undefined,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(field.id);
                }}
              >
                {selected && (
                  <div
                    className="absolute -top-11 left-0 z-40 flex h-9 max-w-[min(100%,22rem)] items-center gap-1 overflow-hidden rounded-lg border border-brand-border bg-clm-surface px-1.5 py-1 shadow-md backdrop-blur supports-[backdrop-filter]:bg-clm-surface/85"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded hover:bg-zinc-100 active:cursor-grabbing"
                      title="Drag to move"
                      onPointerDown={(e) =>
                        startDrag(e, field.id, 'move', field)
                      }
                    >
                      <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                    <Badge
                      variant="outline"
                      className="h-5 shrink-0 px-1.5 text-[10px] font-medium"
                    >
                      {fieldTypeLabel(t, field.type)}
                    </Badge>
                    {field.type !== 'button' &&
                      !isDecorativeField(field.type) && (
                        <code className="max-w-[8rem] truncate rounded bg-zinc-100 px-1 text-[10px] text-zinc-600">
                          {payloadKey}
                        </code>
                      )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicate(field.id);
                      }}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                    {!field.locked && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0 text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(field.id);
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                )}

                <div
                  className={cn(
                    'h-full w-full overflow-visible scrollbar-none rounded-lg',
                    selected && 'bg-clm-surface',
                  )}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <FieldRenderer
                    field={field}
                    value={fieldValue(field)}
                    onChange={(v) =>
                      setCanvasValues((s) =>
                        handleConditionalFormChange(fields, s, field.id, v),
                      )
                    }
                    mode="design"
                    allFields={fields}
                    allValues={canvasValues}
                    accordionOpen={isAccordion ? expanded : undefined}
                    onAccordionOpenChange={
                      isAccordion
                        ? (open) =>
                            setAccordionOpen((s) => ({
                              ...s,
                              [field.id]: open,
                            }))
                        : undefined
                    }
                  />
                </div>

                {selected && (
                  <div
                    className="absolute -bottom-1 -right-1 z-30 flex h-4 w-4 cursor-se-resize items-center justify-center rounded-full bg-accent text-accent-foreground shadow"
                    onPointerDown={(e) =>
                      startDrag(e, field.id, 'resize-se', field)
                    }
                  >
                    <Maximize2 className="h-2 w-2 rotate-90" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

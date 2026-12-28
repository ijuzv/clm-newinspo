import { useEffect, useRef } from 'react';
import { Eraser } from '../features/form-builder/components/icons.js';
import { Button } from '../features/form-builder/ui/button.js';
import { cn } from '../features/form-builder/lib/utils.js';

interface SignaturePadProps {
  value: string | undefined;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
  designMode?: boolean;
  className?: string;
}

export function SignaturePad({
  value,
  onChange,
  disabled,
  designMode,
  className,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1e293b';

    if (value && value.length > 100) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
      img.src = value;
    }
  }, [value]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || designMode) return;
    drawing.current = true;
    last.current = pos(e);
    canvasRef.current?.setPointerCapture(e.pointerId);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled || designMode) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !last.current) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  }

  function end(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    canvasRef.current?.releasePointerCapture(e.pointerId);
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL('image/png'));
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    onChange('');
  }

  return (
    <div
      className={cn(
        'relative flex h-full min-h-[7rem] flex-col rounded-md border border-input bg-card',
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        className={cn(
          'h-full min-h-[7rem] w-full touch-none rounded-md',
          disabled || designMode
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-crosshair',
        )}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
      />
      {(designMode || disabled) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-md bg-muted/20">
          <p className="text-xs text-muted-foreground">
            {designMode ? 'Signature pad (preview)' : 'Signature disabled'}
          </p>
        </div>
      )}
      {!disabled && !designMode && (
        <div className="absolute bottom-2 right-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={clear}
          >
            <Eraser className="h-3 w-3" />
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}

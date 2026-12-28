import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn.js';

type Ctx = {
  open: boolean;
  setOpen: (open: boolean) => void;
  triggerRef: RefObject<HTMLSpanElement | null>;
};

const PopoverContext = createContext<Ctx | null>(null);

export function Popover({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (triggerRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-popover-content]')) return;
      onOpenChange(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <PopoverContext.Provider value={{ open, setOpen: onOpenChange, triggerRef }}>
      {children}
    </PopoverContext.Provider>
  );
}

export function PopoverTrigger({ children }: { children: ReactNode }) {
  const ctx = useContext(PopoverContext);
  if (!ctx) return <>{children}</>;
  return (
    <span
      ref={ctx.triggerRef}
      className="inline-flex"
      onClick={() => ctx.setOpen(!ctx.open)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          ctx.setOpen(!ctx.open);
        }
      }}
    >
      {children}
    </span>
  );
}

export function PopoverContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(PopoverContext);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!ctx?.open) return setPos(null);
    const update = () => {
      const rect = ctx.triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPos({
        top: rect.bottom + 6,
        left: Math.min(Math.max(8, rect.left), window.innerWidth - 200),
      });
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [ctx?.open, ctx?.triggerRef]);

  if (!ctx?.open || !pos) return null;
  return createPortal(
    <div
      data-popover-content
      className={cn(
        'fixed z-[200] rounded-md border border-black/10 bg-white p-1 shadow-lg',
        className,
      )}
      style={pos}
    >
      {children}
    </div>,
    document.body,
  );
}

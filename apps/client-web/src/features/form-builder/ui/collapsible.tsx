import {
  createContext,
  useContext,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '../lib/utils.js';

type CollapsibleContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  contentId: string;
};

const CollapsibleContext = createContext<CollapsibleContextValue | null>(null);

function useCollapsible() {
  const ctx = useContext(CollapsibleContext);
  if (!ctx) {
    throw new Error('Collapsible components must be used within <Collapsible>');
  }
  return ctx;
}

export function Collapsible({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
  className,
  style,
}: {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : uncontrolledOpen;
  const contentId = useId();

  function setOpen(next: boolean) {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  return (
    <CollapsibleContext.Provider value={{ open, setOpen, contentId }}>
      <div
        data-state={open ? 'open' : 'closed'}
        className={className}
        style={style}
      >
        {children}
      </div>
    </CollapsibleContext.Provider>
  );
}

export function CollapsibleTrigger({
  asChild,
  children,
  className,
  onClick,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
  const { open, setOpen } = useCollapsible();

  if (asChild) return <>{children}</>;

  return (
    <button
      type={type}
      aria-expanded={open}
      data-state={open ? 'open' : 'closed'}
      className={className}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) setOpen(!open);
      }}
      {...props}
    >
      {children}
    </button>
  );
}

/** Panel body — unmounted when closed so only the trigger ribbon stays visible. */
export function CollapsibleContent({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { open, contentId } = useCollapsible();

  if (!open) return null;

  return (
    <div
      id={contentId}
      role="region"
      data-state="open"
      className={cn('collapsible-content-panel', className)}
      {...props}
    >
      {children}
    </div>
  );
}

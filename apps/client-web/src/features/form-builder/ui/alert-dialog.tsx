import { createContext, useContext, type ReactNode } from 'react';
import { AlertDialog as HeroAlertDialog } from '@heroui/react';
import { Button } from './button.js';
import { cn } from '../lib/utils.js';

const AlertDialogContext = createContext<{
  onOpenChange?: (open: boolean) => void;
}>({});

export function AlertDialog({
  open,
  onOpenChange,
  children,
  dialogClassName,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  /** Extra Tailwind classes merged onto the dialog box (e.g. `max-w-3xl`). */
  dialogClassName?: string;
}) {
  // Mount only while open. Always pass isOpen so HeroUI actually shows the dialog.
  if (!open) return null;
  return (
    <AlertDialogContext.Provider value={{ onOpenChange }}>
      <HeroAlertDialog isOpen onOpenChange={onOpenChange}>
        <HeroAlertDialog.Backdrop
          isDismissable
          onClick={(e) => {
            // Only dismiss when the dimmed backdrop itself is clicked — not dialog actions.
            if (e.target === e.currentTarget) onOpenChange?.(false);
          }}
        >
          <HeroAlertDialog.Container>
            <div className="contents" onClick={(e) => e.stopPropagation()}>
              <HeroAlertDialog.Dialog
                className={cn(
                  'border-brand-border bg-clm-surface max-w-md overflow-hidden rounded-xl border p-0 shadow-xl',
                  dialogClassName,
                )}
              >
                {children}
              </HeroAlertDialog.Dialog>
            </div>
          </HeroAlertDialog.Container>
        </HeroAlertDialog.Backdrop>
      </HeroAlertDialog>
    </AlertDialogContext.Provider>
  );
}

export function AlertDialogContent({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-3 p-4', className)}>{children}</div>
  );
}

export function AlertDialogHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn('space-y-1.5', className)}>{children}</div>;
}

export function AlertDialogTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <HeroAlertDialog.Heading className={className}>
      {children}
    </HeroAlertDialog.Heading>
  );
}

export function AlertDialogDescription({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={cn('text-sm text-brand-muted', className)}>{children}</p>
  );
}

export function AlertDialogFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex justify-end gap-2', className)}>{children}</div>
  );
}

export function AlertDialogCancel({ children }: { children: ReactNode }) {
  const ctx = useContext(AlertDialogContext);
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={(e) => {
        e.stopPropagation();
        ctx.onOpenChange?.(false);
      }}
    >
      {children}
    </Button>
  );
}

export function AlertDialogAction({
  children,
  className,
  onClick,
  disabled,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void | boolean;
  disabled?: boolean;
}) {
  const ctx = useContext(AlertDialogContext);
  return (
    <Button
      type="button"
      variant="default"
      className={className}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (disabled) return;
        const shouldClose = onClick?.();
        if (shouldClose === false) return;
        ctx.onOpenChange?.(false);
      }}
    >
      {children}
    </Button>
  );
}

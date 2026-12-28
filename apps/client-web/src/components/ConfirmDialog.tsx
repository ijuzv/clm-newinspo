import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../features/form-builder/ui/alert-dialog.js';
import { cn } from '../features/form-builder/lib/utils.js';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description: ReactNode;
  warning?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive' | 'success';
  confirmDisabled?: boolean;
  children?: ReactNode;
  onConfirm: () => void | boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title = 'Please confirm',
  description,
  warning,
  confirmLabel = 'Continue',
  cancelLabel = 'Cancel',
  variant = 'default',
  confirmDisabled = false,
  children,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
          {warning ? (
            <div
              className="rounded-lg border border-amber-200 border-l-4 border-l-amber-400 bg-amber-50 px-3 py-2 text-sm leading-snug text-amber-950"
              role="status"
            >
              {warning}
            </div>
          ) : null}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={confirmDisabled}
            className={cn(
              variant === 'destructive' &&
                'bg-red-500 text-white hover:bg-red-700',
              variant === 'success' &&
                'bg-emerald-600 text-white hover:bg-emerald-700',
            )}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

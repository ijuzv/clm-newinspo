import { type ReactNode } from 'react';

export function TooltipProvider({
  children,
}: {
  children: ReactNode;
  delayDuration?: number;
}) {
  return <>{children}</>;
}

export function Tooltip({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function TooltipTrigger({
  asChild,
  children,
}: {
  asChild?: boolean;
  children: ReactNode;
}) {
  return <>{children}</>;
}

export function TooltipContent({
  children,
  side: _side,
  className,
}: {
  children: ReactNode;
  side?: string;
  className?: string;
}) {
  return (
    <span
      className={className}
      title={typeof children === 'string' ? children : undefined}
    >
      {children}
    </span>
  );
}

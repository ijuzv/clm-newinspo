import { createContext, useContext, useState, type ReactNode } from 'react';
import { cn } from '../lib/utils.js';

const TabsContext = createContext<{
  value: string;
  setValue: (v: string) => void;
} | null>(null);

export function Tabs({
  defaultValue,
  children,
  className,
}: {
  defaultValue?: string;
  children: ReactNode;
  className?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? '');
  return (
    <TabsContext.Provider value={{ value, setValue }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabsList({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'inline-flex h-9 items-center rounded-lg bg-brand-hover p-1',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function TabsTrigger({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(TabsContext);
  const active = ctx?.value === value;
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center rounded-md px-3 py-1 text-sm font-medium cursor-pointer',
        active ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 shadow' : 'text-brand-muted',
        className,
      )}
      onClick={() => ctx?.setValue(value)}
    >
      {children}
    </button>
  );
}

export function TabsContent({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(TabsContext);
  if (ctx?.value !== value) return null;
  return <div className={className}>{children}</div>;
}

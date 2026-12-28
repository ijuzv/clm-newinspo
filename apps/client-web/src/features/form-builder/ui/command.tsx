import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { fieldChromeClass } from '../../../lib/field-styles.js';
import { cn } from '../lib/utils.js';

type CommandCtx = {
  query: string;
  setQuery: (query: string) => void;
  matchCount: number;
  setMatchCount: (count: number) => void;
};

const CommandContext = createContext<CommandCtx | null>(null);

export function Command({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [matchCount, setMatchCount] = useState(0);
  const ctx = useMemo(
    () => ({ query, setQuery, matchCount, setMatchCount }),
    [query, matchCount],
  );

  return (
    <CommandContext.Provider value={ctx}>
      <div className={cn('rounded-md border border-brand-border', className)}>
        {children}
      </div>
    </CommandContext.Provider>
  );
}

export function CommandInput({
  placeholder,
  value,
  onValueChange,
  className,
}: {
  placeholder?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}) {
  const ctx = useContext(CommandContext);
  const controlled = value !== undefined;
  const shown = controlled ? value : (ctx?.query ?? '');

  return (
    <input
      type="search"
      className={cn(
        'clm-search-input w-full border-b border-brand-border bg-transparent px-3 py-2 text-base outline-none sm:text-sm',
        fieldChromeClass,
        className,
      )}
      placeholder={placeholder}
      value={shown}
      onChange={(e) => {
        const next = e.target.value;
        if (!controlled) ctx?.setQuery(next);
        onValueChange?.(next);
      }}
    />
  );
}

export function CommandList({ children }: { children: ReactNode }) {
  return <div className="max-h-48 overflow-auto p-1">{children}</div>;
}

export function CommandEmpty({ children }: { children: ReactNode }) {
  const ctx = useContext(CommandContext);
  if (!ctx?.query.trim() || ctx.matchCount > 0) return null;
  return <p className="px-2 py-1.5 text-xs text-brand-muted">{children}</p>;
}

export function CommandGroup({ children }: { children: ReactNode }) {
  const ctx = useContext(CommandContext);
  const query = ctx?.query.trim().toLowerCase() ?? '';

  const filtered = Children.toArray(children).filter((child) => {
    if (!query) return true;
    if (!isValidElement<{ value?: string }>(child)) return true;
    const value = String(child.props.value ?? '').toLowerCase();
    return value.includes(query);
  });

  useLayoutEffect(() => {
    ctx?.setMatchCount(filtered.length);
  }, [ctx, filtered.length]);

  return <div>{filtered}</div>;
}

export function CommandItem({
  value,
  onSelect,
  children,
  className,
}: {
  value: string;
  onSelect?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-value={value}
      className={cn(
        'flex w-full rounded px-2 py-1.5 text-left text-sm hover:bg-brand-hover',
        className,
      )}
      onClick={() => onSelect?.()}
    >
      {children}
    </button>
  );
}

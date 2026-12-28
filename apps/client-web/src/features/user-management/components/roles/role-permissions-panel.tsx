import { useEffect, useMemo, useState } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../../form-builder/ui/collapsible.js';
import { cn } from '../../../form-builder/lib/utils.js';

type AssignedPermission = { name: string; key: string };

export function RolePermissionsPanel({
  modules,
  totalCount,
  resetKey,
}: {
  modules: [string, AssignedPermission[]][];
  totalCount: number;
  /** Changes when switching roles so expand state resets. */
  resetKey: string;
}) {
  const { t } = useTranslation();
  const moduleNames = useMemo(() => modules.map(([name]) => name), [modules]);
  const namesKey = moduleNames.join('\0');

  const [open, setOpen] = useState<Set<string>>(
    () => (moduleNames.length > 0 ? new Set([moduleNames[0]]) : new Set()),
  );

  useEffect(() => {
    const first = namesKey ? namesKey.split('\0')[0] : undefined;
    setOpen(first ? new Set([first]) : new Set());
  }, [resetKey, namesKey]);

  const allExpanded =
    moduleNames.length > 0 && open.size === moduleNames.length;

  if (modules.length === 0) {
    return <p className="text-brand-muted text-sm">—</p>;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">
          {t('userManagement:fields.permissions')}
          <span className="text-brand-muted ms-2 text-sm font-normal">
            ({t('userManagement:permissionCount', { count: totalCount })})
          </span>
        </h2>
        {moduleNames.length > 1 ? (
          <button
            type="button"
            className="text-brand-muted hover:text-foreground cursor-pointer text-xs font-medium"
            onClick={() =>
              setOpen(allExpanded ? new Set() : new Set(moduleNames))
            }
          >
            {allExpanded
              ? t('userManagement:actions.collapseAll')
              : t('userManagement:actions.expandAll')}
          </button>
        ) : null}
      </div>

      <div className="border-brand-border divide-brand-border divide-y overflow-hidden rounded-xl border">
        {modules.map(([mod, perms]) => {
          const isOpen = open.has(mod);
          return (
            <Collapsible
              key={mod}
              open={isOpen}
              onOpenChange={(next) => {
                setOpen((prev) => {
                  const copy = new Set(prev);
                  if (next) copy.add(mod);
                  else copy.delete(mod);
                  return copy;
                });
              }}
            >
              <CollapsibleTrigger className="hover:bg-brand-hover flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-start">
                <ChevronDownIcon
                  className={cn(
                    'text-brand-ink/45 size-4 shrink-0 transition-transform',
                    !isOpen && '-rotate-90',
                  )}
                  aria-hidden
                />
                <span className="text-brand-ink/80 min-w-0 flex-1 text-xs font-medium tracking-wide uppercase">
                  {mod}
                </span>
                <span className="text-brand-ink/45 shrink-0 text-xs tabular-nums">
                  {perms.length}
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent className="border-brand-border border-t px-3 pt-1 pb-3">
                <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {perms.map((p) => (
                    <li
                      key={p.key}
                      className="text-brand-ink/80 flex min-w-0 items-start gap-2 text-sm"
                      title={p.key}
                    >
                      <span className="text-brand-ink/45 shrink-0" aria-hidden>
                        •
                      </span>
                      <span className="truncate">{p.name}</span>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
}

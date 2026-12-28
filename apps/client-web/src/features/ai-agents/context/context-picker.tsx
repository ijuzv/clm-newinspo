import { useEffect, useId, useRef, useState } from 'react';
import { MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Tooltip } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import { useGlobalEntitySearch } from '../../../components/shell/use-global-entity-search.js';
import {
  isAiAgentContextKind,
  type AiAgentContextItem,
} from './context.js';

type AiAgentsContextPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: ReadonlySet<string>;
  onPick: (item: AiAgentContextItem) => void;
};

export function AiAgentsContextPicker({
  open,
  onOpenChange,
  selectedIds,
  onPick,
}: AiAgentsContextPickerProps) {
  const { t } = useTranslation('aiAgents');
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const navigation = useProfileStore((s) => s.navigation);
  const { sections, isFetching } = useGlobalEntitySearch(
    navigation,
    query,
    open,
    { vendorSearchMode: 'ai', askAi: true },
  );

  const entitySections = sections.filter(
    (s) => isAiAgentContextKind(s.kind) && s.hits.length > 0,
  );

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        onOpenChange(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open, onOpenChange]);

  return (
    <div ref={rootRef} className="clm-ai-agents-context-picker">
      <Tooltip delay={200} closeDelay={0} isDisabled={open}>
        <Tooltip.Trigger>
          <button
            type="button"
            className={cn(
              'clm-ai-agents-add',
              open && 'clm-ai-agents-add--open',
            )}
            aria-label={t('addContextHint')}
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => onOpenChange(!open)}
          >
            <PlusIcon className="size-4" aria-hidden />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Content placement="top" showArrow>
          <Tooltip.Arrow />
          <p>{t('addContext')}</p>
        </Tooltip.Content>
      </Tooltip>

      {open ? (
        <div className="clm-ai-agents-context-popover" id={listId}>
          <div className="clm-ai-agents-context-search">
            <MagnifyingGlassIcon
              className="clm-ai-agents-context-search-icon"
              aria-hidden
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('contextSearchPlaceholder')}
              className="clm-ai-agents-context-search-input"
              aria-label={t('contextSearchPlaceholder')}
            />
          </div>

          <div className="clm-ai-agents-context-results">
            {!query.trim() ? (
              <p className="clm-ai-agents-context-empty">{t('contextHint')}</p>
            ) : isFetching && entitySections.length === 0 ? (
              <p className="clm-ai-agents-context-empty">{t('contextLoading')}</p>
            ) : entitySections.length === 0 ? (
              <p className="clm-ai-agents-context-empty">{t('contextEmpty')}</p>
            ) : (
              entitySections.map((section) => {
                const items = section.hits.filter(
                  (item) => !selectedIds.has(item.id),
                );
                if (items.length === 0) return null;
                return (
                  <div key={section.kind} className="clm-ai-agents-context-section">
                    <p className="clm-ai-agents-context-section-title">
                      {section.title}
                    </p>
                    <ul className="clm-ai-agents-context-list">
                      {items.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="clm-ai-agents-context-option"
                            onClick={() => {
                              if (!isAiAgentContextKind(item.kind)) return;
                              onPick({
                                // Use the raw entity UUID if present (vendor hits prefix id with "vendor-")
                                id: item.entityId ?? item.id,
                                kind: item.kind,
                                label: item.label,
                                hint: item.hint,
                              });
                              onOpenChange(false);
                            }}
                          >
                            <span className="clm-ai-agents-context-option-label">
                              {item.label}
                            </span>
                            {item.hint ? (
                              <span className="clm-ai-agents-context-option-hint">
                                {item.hint}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

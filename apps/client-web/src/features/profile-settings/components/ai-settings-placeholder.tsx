import { SparklesIcon } from '@heroicons/react/24/outline';
import { Switch } from '../../form-builder/ui/switch.js';
import { useTranslation } from '@clm/language';

/** Mock AI preferences — UI only until backend wiring lands. */
export function AiSettingsPlaceholder() {
  const { t } = useTranslation();

  return (
    <div className="space-y-4 rounded-xl border border-brand-border bg-clm-surface p-5 shadow-[var(--clm-shadow-sm)]">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <SparklesIcon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="clm-section-title">{t('settings:aiSettings')}</h2>
            <span className="rounded-full border border-brand-border bg-brand-hover px-2 py-0.5 text-[0.6875rem] font-semibold text-brand-ink/55">
              {t('settings:aiSettingsComingSoon')}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('settings:aiSettingsHint')}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <MockAiToggle
          title={t('settings:aiAssistComposer')}
          hint={t('settings:aiAssistComposerHint')}
        />
        <MockAiToggle
          title={t('settings:aiAutoSummaries')}
          hint={t('settings:aiAutoSummariesHint')}
        />
        <MockAiToggle
          title={t('settings:aiShareContext')}
          hint={t('settings:aiShareContextHint')}
        />
      </div>

      <p className="text-xs text-brand-ink/45">{t('settings:aiSettingsFootnote')}</p>
    </div>
  );
}

function MockAiToggle({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-border bg-brand-hover px-3 py-2.5 opacity-80">
      <div className="min-w-0">
        <p className="text-sm font-medium text-brand-ink">{title}</p>
        <p className="text-xs text-brand-ink/55">{hint}</p>
      </div>
      <Switch checked={false} disabled onCheckedChange={() => undefined} />
    </div>
  );
}

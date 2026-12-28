import { useTranslation } from '@clm/language';
import { Page, PageHeader, Panel } from '../../tenant-management/components/ui.js';

const TERMS_SECTIONS = [
  ['agreementTitle', 'agreementBody'],
  ['reviewTitle', 'reviewBody'],
  ['useTitle', 'useBody'],
  ['dutyTitle', 'dutyBody'],
] as const;

const PRIVACY_SECTIONS = [
  ['collectTitle', 'collectBody'],
  ['whyTitle', 'whyBody'],
  ['whoTitle', 'whoBody'],
  ['keepTitle', 'keepBody'],
] as const;

function LegalDocument({
  titleKey,
  group,
  sections,
}: {
  titleKey: 'termsTitle' | 'privacyTitle';
  group: 'terms' | 'privacy';
  sections: readonly (readonly [string, string])[];
}) {
  const { t } = useTranslation();

  return (
    <Page narrow>
      <PageHeader
        eyebrow={t('tenantManagement:legal.eyebrow')}
        title={t(`tenantManagement:legal.${titleKey}`)}
      />
      <Panel>
        <div className="space-y-6">
          {sections.map(([heading, body]) => (
            <section key={heading} className="space-y-1.5">
              <h2 className="text-base font-semibold">
                {t(`tenantManagement:legal.${group}.${heading}`)}
              </h2>
              <p className="text-sm leading-6 text-[var(--admin-muted)]">
                {t(`tenantManagement:legal.${group}.${body}`)}
              </p>
            </section>
          ))}
        </div>
      </Panel>
    </Page>
  );
}

export function TermsPage() {
  return (
    <LegalDocument
      titleKey="termsTitle"
      group="terms"
      sections={TERMS_SECTIONS}
    />
  );
}

export function PrivacyPage() {
  return (
    <LegalDocument
      titleKey="privacyTitle"
      group="privacy"
      sections={PRIVACY_SECTIONS}
    />
  );
}

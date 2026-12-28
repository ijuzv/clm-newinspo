import { useMemo, useState } from 'react';
import { useSearch } from '@tanstack/react-router';
import { Button, Checkbox, Input, Label } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { submitRegistration } from '@clm/onboarding-simulation';

const STEPS = [
  'invite',
  'domain',
  'registration',
  'profile',
  'terms',
  'completion',
] as const;

export type RegistrationStep = (typeof STEPS)[number];

export function OrganizationRegistrationPage() {
  const { t } = useTranslation();
  const search = useSearch({ strict: false }) as Record<string, string | undefined>;
  const hasInvite = Boolean(search.token);

  const prefilled = useMemo(
    () => ({
      token: search.token ?? '',
      slug: search.slug ?? '',
      name: search.name ?? '',
      domain: search.domain ?? '',
      email: search.email ?? '',
      plan: search.plan ?? 'standard',
    }),
    [search],
  );

  const [step, setStep] = useState<RegistrationStep>(
    hasInvite ? 'invite' : 'domain',
  );
  const [domain, setDomain] = useState(prefilled.domain);
  const [domainAvailable, setDomainAvailable] = useState<boolean | null>(
    prefilled.domain ? true : null,
  );
  const [orgName, setOrgName] = useState(prefilled.name);
  const [slug, setSlug] = useState(prefilled.slug);
  const [email, setEmail] = useState(prefilled.email);
  const [plan, setPlan] = useState(prefilled.plan);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [registrationRef, setRegistrationRef] = useState('');

  function checkDomain() {
    const available = domain.length > 3 && !domain.includes('taken');
    setDomainAvailable(available);
  }

  function next() {
    if (step === 'terms') {
      const submission = submitRegistration({
        organizationName: orgName,
        requestedSlug: slug,
        domain,
        contactEmail: email,
        plan,
      });
      setRegistrationRef(submission.id);
    }
    const idx = STEPS.indexOf(step);
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1]!);
  }

  function back() {
    const idx = STEPS.indexOf(step);
    if (idx > 0) setStep(STEPS[idx - 1]!);
  }

  return (
    <div className="org-reg-page">
      <div className="org-reg-card">
        <header className="org-reg-header">
          <p className="org-reg-eyebrow">{t('organizationRegistration:eyebrow')}</p>
          <h1 className="org-reg-title">{t('organizationRegistration:title')}</h1>
          <ol className="org-reg-steps" aria-label={t('organizationRegistration:progress')}>
            {STEPS.filter((s) => s !== 'invite' || hasInvite).map((s) => (
              <li
                key={s}
                className={s === step ? 'is-active' : STEPS.indexOf(s) < STEPS.indexOf(step) ? 'is-done' : ''}
              >
                {t(`organizationRegistration:steps.${s}`)}
              </li>
            ))}
          </ol>
        </header>

        {step === 'invite' ? (
          <section className="org-reg-section">
            <h2>{t('organizationRegistration:invite.title')}</h2>
            <p className="org-reg-hint">{t('organizationRegistration:invite.hint')}</p>
            {prefilled.token ? (
              <div className="org-reg-field">
                <Label>{t('organizationRegistration:invite.tokenLabel')}</Label>
                <p className="admin-mono text-sm">{prefilled.token}</p>
              </div>
            ) : null}
          </section>
        ) : null}

        {step === 'domain' ? (
          <section className="org-reg-section">
            <h2>{t('organizationRegistration:domain.title')}</h2>
            <p className="org-reg-hint">
              Enter your organization prefix. The domain suffix is strictly provisioned by our product infrastructure.
            </p>
            <div className="org-reg-field">
              <Label>{t('organizationRegistration:domain.label')}</Label>
              <div className="flex gap-2 items-center">
                <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700 bg-clm-surface dark:bg-neutral-900 shadow-xs overflow-hidden flex-1">
                  <input
                    className="block w-full min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-sm font-mono placeholder:text-neutral-400 focus:outline-none"
                    value={domain}
                    onChange={(e) => {
                      const clean = e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, '')
                        .replace(/^-+/, '');
                      setDomain(clean);
                      setDomainAvailable(null);
                    }}
                    placeholder="company-name"
                  />
                  <div className="inline-flex items-center border-l border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-3 text-xs font-mono text-neutral-500 select-none">
                    {import.meta.env.VITE_STAGE === 'prod' ? '.clm.sstcloud.app' : import.meta.env.VITE_STAGE === 'qa' ? '-clm.qa.sstcloud.app' : '-clm.dev.sstcloud.app'}
                  </div>
                </div>
                <Button variant="secondary" onPress={checkDomain}>
                  {t('organizationRegistration:domain.check')}
                </Button>
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Full domain: <code className="font-mono text-neutral-700 dark:text-neutral-300">{domain ? `${domain}${import.meta.env.VITE_STAGE === 'prod' ? '.clm.sstcloud.app' : import.meta.env.VITE_STAGE === 'qa' ? '-clm.qa.sstcloud.app' : '-clm.dev.sstcloud.app'}` : `[name]${import.meta.env.VITE_STAGE === 'prod' ? '.clm.sstcloud.app' : import.meta.env.VITE_STAGE === 'qa' ? '-clm.qa.sstcloud.app' : '-clm.dev.sstcloud.app'}`}</code>
              </p>
              {domainAvailable === true ? (
                <p className="org-reg-success">{t('organizationRegistration:domain.available')}</p>
              ) : null}
              {domainAvailable === false ? (
                <p className="org-reg-error">{t('organizationRegistration:domain.unavailable')}</p>
              ) : null}
            </div>
          </section>
        ) : null}

        {step === 'registration' ? (
          <section className="org-reg-section">
            <h2>{t('organizationRegistration:form.title')}</h2>
            <div className="org-reg-field">
              <Label>{t('tenantManagement:fields.tenantName')}</Label>
              <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} />
            </div>
            <div className="org-reg-field">
              <Label>{t('organizationRegistration:form.contactEmail')}</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="org-reg-field">
              <Label>{t('tenantManagement:fields.plan')}</Label>
              <select
                className="org-reg-select"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
              >
                <option value="starter">{t('tenantManagement:plans.starter')}</option>
                <option value="standard">{t('tenantManagement:plans.standard')}</option>
                <option value="enterprise">{t('tenantManagement:plans.enterprise')}</option>
              </select>
            </div>
          </section>
        ) : null}

        {step === 'profile' ? (
          <section className="org-reg-section">
            <h2>{t('organizationRegistration:profile.title')}</h2>
            <p className="org-reg-hint">{t('organizationRegistration:profile.hint')}</p>
            <dl className="org-reg-summary">
              <div>
                <dt>{t('tenantManagement:fields.tenantName')}</dt>
                <dd>{orgName || '—'}</dd>
              </div>
              <div>
                <dt>{t('organizationRegistration:domain.label')}</dt>
                <dd>{domain || '—'}</dd>
              </div>
              <div>
                <dt>{t('tenantManagement:fields.plan')}</dt>
                <dd>{t(`tenantManagement:plans.${plan}`)}</dd>
              </div>
            </dl>
          </section>
        ) : null}

        {step === 'terms' ? (
          <section className="org-reg-section">
            <h2>{t('organizationRegistration:terms.title')}</h2>
            <div className="org-reg-terms-box">
              <p>{t('organizationRegistration:terms.body')}</p>
            </div>
            <Checkbox isSelected={termsAccepted} onChange={setTermsAccepted}>
              {t('organizationRegistration:terms.accept')}
            </Checkbox>
          </section>
        ) : null}

        {step === 'completion' ? (
          <section className="org-reg-section org-reg-complete">
            <h2>{t('organizationRegistration:completion.title')}</h2>
            <p>{t('organizationRegistration:completion.body', { email: email || 'your contact' })}</p>
            <p className="org-reg-ref admin-mono">{registrationRef || '—'}</p>
          </section>
        ) : null}

        <footer className="org-reg-footer">
          {step !== 'invite' && step !== 'domain' && step !== 'completion' ? (
            <Button variant="ghost" onPress={back}>
              {t('tenantManagement:cancel')}
            </Button>
          ) : (
            <span />
          )}
          {step === 'completion' ? null : (
            <Button
              onPress={next}
              isDisabled={
                (step === 'domain' && domainAvailable !== true) ||
                (step === 'registration' && (!orgName || !email)) ||
                (step === 'terms' && !termsAccepted)
              }
            >
              {step === 'terms'
                ? t('organizationRegistration:actions.submit')
                : t('organizationRegistration:actions.continue')}
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}

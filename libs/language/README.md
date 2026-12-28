# @clm/language

Shared internationalisation for CLM web apps. Built on [i18next](https://www.i18next.com/) and [react-i18next](https://react.i18next.com/), with browser language detection and RTL layout support.

## Quick start

```ts
// main.tsx — before React renders
import { initLanguage } from '@clm/language';
initLanguage();

// router root — wrap the app
import {
  DocumentDirection,
  I18nextProvider,
  i18n,
  LanguageProvider,
} from '@clm/language';

<I18nextProvider i18n={i18n}>
  <LanguageProvider>
    <DocumentDirection />
    {children}
  </LanguageProvider>
</I18nextProvider>
```

Use translations:

```tsx
const { t } = useTranslation();
t('auth:signIn');
t('common:save');
```

Use the language API:

```tsx
const { currentLanguage, changeLanguage, direction, isRTL } = useLanguage();
```

Add `<LanguageSwitcher />` anywhere inside `LanguageProvider`.

## How translations are organised

Namespaces live under `src/locales/<language>/`:

| Namespace | Purpose |
|-----------|---------|
| `common` | Shared UI labels (save, cancel, language, …) |
| `auth` | Sign-in, sign-up, password reset, carousel copy |
| `navigation` | App shell nav labels and brand names |
| `dashboard` | Dashboard and table headings |
| `settings` | Settings screens (reserved) |
| `validation` | Form validation messages (reserved) |
| `errors` | User-facing error messages |
| `storybook` | Demo / sample strings |

Reference keys with the namespace prefix: `t('auth:signIn')`, `t('dashboard:heading')`.

## Adding a new language

1. Copy `src/locales/en/` to `src/locales/<code>/` and translate every JSON file.
2. Register the language in `src/lib/languages.ts`:

   ```ts
   export const supportedLanguages = [
     // …
     { code: 'fr', label: 'French', nativeLabel: 'Français' },
   ];
   ```

3. Import the new locale files in `src/lib/i18n.ts` and add them to `resources`.

No component changes are required — `LanguageSwitcher` reads from `supportedLanguages`.

## Language detection and persistence

Priority order:

1. **User preference** — stored in `localStorage` by `i18next-browser-languagedetector`
2. **Browser language** — `navigator.language`
3. **Fallback** — `en`

## RTL best practices

- **HTML direction** — `DocumentDirection` sets `document.documentElement.lang` and `.dir` when the language changes. HeroUI v3 components respect this automatically; no Provider is needed.
- **Tailwind** — prefer logical utilities: `ps-*` / `pe-*`, `ms-*` / `me-*`, `border-s-*` / `border-e-*`, `start-*` / `end-*`, `text-start` / `text-end`, `rounded-s-*` / `rounded-e-*`.
- **Directional icons** — mirror chevrons and arrows with `rtl:scale-x-[-1]`; do not mirror icons whose meaning is not directional.
- **JS-driven layout** — use `useLanguage().direction` or `getLayoutDirection()` for transforms (e.g. carousel `translateX`).
- **Avoid** physical `left` / `right`, `ml` / `mr`, `pl` / `pr` in new code.

Supported RTL language codes: `ar`, `he`, `fa`, `ur` (see `RTL_LANGUAGES` in `languages.ts`).

## Exports

| Export | Description |
|--------|-------------|
| `initLanguage()` | Initialise i18next once at app bootstrap |
| `i18n` | Shared i18next instance |
| `I18nextProvider`, `useTranslation`, `Trans` | react-i18next re-exports |
| `LanguageProvider`, `useLanguage` | Language context API |
| `DocumentDirection` | Syncs `<html lang dir>` |
| `LanguageSwitcher` | HeroUI dropdown language picker |
| `getLayoutDirection`, `supportedLanguages`, `locales` | Utilities and metadata |

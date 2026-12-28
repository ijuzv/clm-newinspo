import type { Key } from 'react';
import { Button, Dropdown, Label } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { supportedLanguages } from './languages.js';
import { useLanguage } from './language-provider.js';

function languageLabel(code: string): string {
  const match = supportedLanguages.find((l) => l.code === code);
  return match?.nativeLabel ?? code;
}

export function LanguageSwitcher() {
  const { t } = useTranslation('common');
  const { currentLanguage, changeLanguage } = useLanguage();
  const selectedKeys = new Set([currentLanguage.split('-')[0]]);

  function onSelectionChange(keys: 'all' | Set<Key>) {
    if (keys === 'all') return;
    const key = [...keys][0];
    if (typeof key === 'string') void changeLanguage(key);
  }

  return (
    <Dropdown>
      <Button
        aria-label={t('language')}
        size="sm"
        variant="ghost"
        className="clm-language-switcher min-w-0 !rounded-md"
      >
        {languageLabel(currentLanguage)}
      </Button>
      <Dropdown.Popover className="clm-language-switcher-menu min-w-[10rem] !rounded-md">
        <Dropdown.Menu
          aria-label={t('language')}
          selectionMode="single"
          selectedKeys={selectedKeys}
          onSelectionChange={onSelectionChange}
        >
          {supportedLanguages.map((lang) => (
            <Dropdown.Item
              key={lang.code}
              id={lang.code}
              textValue={lang.nativeLabel}
              className="!rounded-md"
            >
              <Label>{lang.nativeLabel}</Label>
              <Dropdown.ItemIndicator />
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

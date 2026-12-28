import { useNavigate } from '@tanstack/react-router';
import { Button, Dropdown, Label } from '@heroui/react';
import { useTranslation } from '@clm/language';
import type { Tenant } from '../api/tenants-api.js';

type Props = {
  tenant: Tenant;
  onOpen?: () => void;
};

export function TenantActionsMenu({ tenant, onOpen }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  function openDetails() {
    onOpen?.();
    void navigate({
      to: '/tenants/$slug',
      params: { slug: tenant.slug },
      search: { tab: 'overview' },
    });
  }

  return (
    <Dropdown>
      <Button
        size="sm"
        variant="ghost"
        isIconOnly
        aria-label={t('tenantManagement:actions.menu')}
        className="tenant-card-menu-btn"
      >
        ···
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu
          onAction={(key) => {
            const action = String(key);
            if (action === 'open') {
              openDetails();
              return;
            }
            if (action === 'edit') {
              void navigate({
                to: '/tenants/$slug/edit',
                params: { slug: tenant.slug },
              });
            }
          }}
        >
          <Dropdown.Item
            id="open"
            textValue={t('tenantManagement:actions.open')}
          >
            <Label>{t('tenantManagement:actions.open')}</Label>
          </Dropdown.Item>
          <Dropdown.Item
            id="edit"
            textValue={t('tenantManagement:tabs.details')}
          >
            <Label>{t('tenantManagement:tabs.details')}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

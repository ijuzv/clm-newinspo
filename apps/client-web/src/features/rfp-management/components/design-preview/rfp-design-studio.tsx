import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  RFP_DESIGN_IDS,
  RFP_DESIGN_LIST,
  rfpDesignDetail,
  type RfpDesignId,
} from '../../lib/rfp-design-mock.js';
import { DesignBanner } from './rfp-design-shared.js';
import { RfpDesignCards } from './rfp-design-cards.js';
import { RfpDesignDetail } from './rfp-design-detail.js';
import { RfpDesignPactwatch } from './rfp-design-pactwatch.js';
import { RfpDesignRegister } from './rfp-design-register.js';
import { RfpDesignSplit } from './rfp-design-split.js';

export function RfpDesignStudio({
  design,
  onDesign,
}: {
  design: RfpDesignId;
  onDesign: (design: RfpDesignId) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return RFP_DESIGN_LIST.items;
    return RFP_DESIGN_LIST.items.filter((row) =>
      [
        row.rfpName,
        row.rfpNumber,
        row.department,
        row.status,
        row.requesterName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DesignBanner />
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {RFP_DESIGN_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onDesign(id);
                setOpenId(null);
              }}
              className={`rounded-full px-3 py-1.5 text-sm ${
                design === id
                  ? 'bg-brand text-white'
                  : 'border border-brand-border bg-clm-surface text-brand-ink'
              }`}
            >
              {t(`rfp:designPreview.${id}`)}
            </button>
          ))}
        </div>
        {design !== 'live' ? (
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('rfp:designPreview.search')}
            className="h-9 w-full rounded-md border border-brand-border bg-clm-surface px-3 text-sm lg:w-64"
          />
        ) : null}
      </div>
      {design === 'live' ? null : openId && design !== 'split' ? (
        <RfpDesignDetail
          detail={rfpDesignDetail(openId)}
          onBack={() => setOpenId(null)}
        />
      ) : design === 'cards' ? (
        <RfpDesignCards rows={rows} layout="grid" onOpen={setOpenId} />
      ) : design === 'stack' ? (
        <RfpDesignCards rows={rows} layout="stack" onOpen={setOpenId} />
      ) : design === 'pactwatch' ? (
        <RfpDesignPactwatch rows={rows} onOpen={setOpenId} />
      ) : design === 'register' ? (
        <RfpDesignRegister rows={rows} onOpen={setOpenId} />
      ) : (
        <RfpDesignSplit
          rows={rows}
          selectedId={
            rows.some((row) => row.id === openId)
              ? (openId ?? '')
              : (rows[0]?.id ?? RFP_DESIGN_LIST.items[0]?.id ?? '')
          }
          onOpen={setOpenId}
        />
      )}
    </div>
  );
}

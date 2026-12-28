import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import type {
  ConnectorCategory,
  ConnectorCategoryMeta,
  ConnectorListItem,
  ConnectorType,
  ConnectorTypeMeta,
} from '../../../features/connectors/api/types.js';
import { configuredCountByType } from './marketplace-catalog.js';

function matchesQuery(query: string, parts: string[]) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return parts.some((p) => p.toLowerCase().includes(normalized));
}

export function useConnectorsMarketplace(
  initialCategory: string,
  connectors: ConnectorListItem[],
  categories: ConnectorCategoryMeta[],
  types: ConnectorTypeMeta[],
) {
  const { t } = useTranslation();
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [query, setQuery] = useState('');

  const categoryLabelByCode = useMemo(
    () => new Map(categories.map((c) => [c.code, c.label])),
    [categories],
  );

  const configuredByType = useMemo(
    () => configuredCountByType(connectors),
    [connectors],
  );

  const configuredFiltered = useMemo(() => {
    return connectors.filter((c) => {
      if (categoryFilter && c.category !== categoryFilter) return false;
      return matchesQuery(query, [
        c.name,
        c.description ?? '',
        c.connectorType,
        categoryLabelByCode.get(c.category) ?? c.category,
      ]);
    });
  }, [connectors, categoryFilter, categoryLabelByCode, query]);

  const availableFiltered = useMemo(() => {
    return types.filter((offer) => {
      if (categoryFilter && offer.category !== categoryFilter) return false;
      return matchesQuery(query, [
        offer.label,
        offer.description,
        offer.code,
        t(`connectors:offers.${offer.code}.description`, { defaultValue: '' }),
        t(`connectors:offers.${offer.code}.publisher`, { defaultValue: '' }),
      ]);
    });
  }, [types, categoryFilter, query, t]);

  const typeLabel = (connector: ConnectorListItem) =>
    types.find((x) => x.code === connector.connectorType)?.label ??
    connector.connectorType;

  const createTypeMeta = (
    createType?: ConnectorType,
  ): ConnectorTypeMeta | undefined =>
    createType ? types.find((x) => x.code === createType) : undefined;

  const defaultCategory = (meta?: ConnectorTypeMeta): ConnectorCategory =>
    (meta?.category ?? (categoryFilter || 'notification')) as ConnectorCategory;

  return {
    categories,
    categoryFilter,
    setCategoryFilter,
    query,
    setQuery,
    categoryLabelByCode,
    configuredByType,
    configuredFiltered,
    availableFiltered,
    typeLabel,
    createTypeMeta,
    defaultCategory,
  };
}

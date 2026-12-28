import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { setAppDateTimeFormats } from '../../../lib/datetime/format-app-date.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import {
  configurationsApi,
  type UpdatePlatformBody,
} from './configurations-api.js';
import type { ModulePrefixConfig, RfpCategoryListParams } from './types.js';

const KEY = ['configurations'] as const;

export function usePlatformSettingsQuery() {
  return useQuery({
    queryKey: [...KEY, 'platform'],
    queryFn: async () => {
      const data = await configurationsApi.getPlatform();
      setAppDateTimeFormats(data.dateFormat, data.timeFormat);
      return data;
    },
  });
}

export function useModulePrefixesQuery() {
  return useQuery({
    queryKey: [...KEY, 'module-prefixes'],
    queryFn: () => configurationsApi.listModulePrefixes(),
  });
}

export function useTriggersQuery() {
  return useQuery({
    queryKey: [...KEY, 'triggers'],
    queryFn: () => configurationsApi.listTriggers(),
  });
}

export function useRfpCategoriesQuery(params: RfpCategoryListParams) {
  return useQuery({
    queryKey: [...KEY, 'categories', params],
    queryFn: () => configurationsApi.listCategories(params),
  });
}

export function useCreateRfpCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => configurationsApi.createCategory(name),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: [...KEY, 'categories'] }),
  });
}

export function useConfigurationsMutations() {
  const qc = useQueryClient();

  const savePlatform = useMutation({
    mutationFn: (body: UpdatePlatformBody) =>
      configurationsApi.updatePlatform(body),
    onSuccess: (data) => {
      qc.setQueryData([...KEY, 'platform'], data);
      setAppDateTimeFormats(data.dateFormat, data.timeFormat);
      useProfileStore.getState().setPlatformBrand({
        websiteTitle: data.websiteTitle,
        logoPreviewUrl: data.logoPreviewUrl,
        darkLogoPreviewUrl: data.darkLogoPreviewUrl,
        primaryColor: data.primaryColor,
        secondaryColor: data.secondaryColor,
      });
    },
  });

  const savePrefixes = useMutation({
    mutationFn: (items: ModulePrefixConfig[]) =>
      configurationsApi.updateModulePrefixes(items),
    onSuccess: (data) => {
      qc.setQueryData([...KEY, 'module-prefixes'], data);
    },
  });

  const invalidateTriggers = () =>
    void qc.invalidateQueries({ queryKey: [...KEY, 'triggers'] });

  const updateTrigger = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { offsetDays: number } }) =>
      configurationsApi.updateTrigger(id, body),
    onSuccess: invalidateTriggers,
  });

  return {
    savePlatform,
    savePrefixes,
    updateTrigger,
  };
}

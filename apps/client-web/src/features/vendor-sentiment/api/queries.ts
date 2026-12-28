import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { vendorSentimentApi } from './vendor-sentiment-api.js';

export function useVendorSentimentDashboard() {
  return useQuery({
    queryKey: ['vendor-sentiment', 'dashboard'],
    queryFn: () => vendorSentimentApi.getDashboard(),
    staleTime: 5 * 60_000,
  });
}

export function useAnalyzeVendorSentiment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => vendorSentimentApi.analyze(),
    onSuccess: (data) => {
      queryClient.setQueryData(['vendor-sentiment', 'dashboard'], data);
    },
  });
}

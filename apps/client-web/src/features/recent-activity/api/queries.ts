import { useQuery } from '@tanstack/react-query';
import {
  fetchMyActivity,
  type MyActivityScope,
} from './recent-activity-api.js';

export const myActivityKeys = {
  all: ['my-activity'] as const,
  list: (scope: MyActivityScope) => ['my-activity', scope] as const,
};

export function useMyActivity(scope: MyActivityScope, enabled = true) {
  return useQuery({
    queryKey: myActivityKeys.list(scope),
    queryFn: () => fetchMyActivity(scope),
    enabled,
  });
}

export const primaryRegion = 'ap-southeast-2';
export const supportedRegions = ['ap-southeast-2', 'eu-west-1'] as const;
export type SupportedRegion = (typeof supportedRegions)[number];

// ponytail: pinned AZs per region for synth without AWS creds
export const regionAvailabilityZones: Record<string, string[]> = {
  'ap-southeast-2': ['ap-southeast-2a', 'ap-southeast-2b'],
  'eu-west-1': ['eu-west-1a', 'eu-west-1b'],
};

export const regionToken = (region: string) => region.replace(/-/g, '');

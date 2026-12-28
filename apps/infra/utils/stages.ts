import { regionToken } from '../lib/regions.config.js';

export const stages = ['dev', 'qa', 'prod'] as const;
export type Stage = (typeof stages)[number];

export const stageAccounts: Record<Stage, string> = {
  dev: '324711057136',
  qa: '881004720704',
  prod: '763307544314',
};

export const sharedStackId = (stage: string, region: string) =>
  `${stage}-${regionToken(region)}-shared-clm`;

export const oidcStackId = (stage: string, region: string) =>
  `${stage}-${regionToken(region)}-oidc-clm`;

export const adminStackId = (stage: string, region: string) =>
  `${stage}-${regionToken(region)}-admin-clm`;

export const clientStackId = (stage: string, region: string, client: string) =>
  `${stage}-${regionToken(region)}-${client}-clm`;

export const stageEnv = (stage: Stage, region: string) => ({
  account: stageAccounts[stage],
  region,
});

export const stackExportName = (
  stage: string,
  region: string,
  suffix: string,
) => `clm-${stage}-${regionToken(region)}-${suffix}`;

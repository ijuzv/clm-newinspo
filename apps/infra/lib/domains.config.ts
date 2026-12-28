import type { Construct } from 'constructs';
import { regionToken } from './regions.config.js';
import type { Stage } from '../utils/stages.js';

export interface StageDomains {
  feZoneName: string;
  beZoneName: string;
  feHostedZoneId: string;
  beHostedZoneId: string;
  feCertArnUsEast1: string;
  beCertArns: Record<string, string>;
}

const STAGE_FE_ZONE: Record<Stage, string> = {
  dev: 'dev.sstcloud.app',
  qa: 'trial.trufyre.app',
  prod: 'sstcloud.app',
};

const STAGE_BE_ZONE: Record<Stage, string> = {
  dev: 'dev-api.sstcloud.app',
  qa: 'trial-api.trufyre.app',
  prod: 'clm-api.sstcloud.app',
};

export function clientWebHost(stage: Stage, slug: string): string {
  if (stage === 'qa') {
    return `${slug}.${STAGE_FE_ZONE[stage]}`;
  }
  return `${slug}-clm.${STAGE_FE_ZONE[stage]}`;
}

export function clientApiHost(stage: Stage, slug: string): string {
  if (stage === 'qa') {
    return `${slug}.${STAGE_BE_ZONE[stage]}`;
  }
  return `${slug}-clm.${STAGE_BE_ZONE[stage]}`;
}

export function adminWebHost(stage: Stage, region: string): string {
  return `admin-clm-${regionToken(region)}.${STAGE_FE_ZONE[stage]}`;
}

export function adminApiHost(stage: Stage, region: string): string {
  return `admin-clm-${regionToken(region)}.${STAGE_BE_ZONE[stage]}`;
}

export function getStageDomains(
  scope: Construct,
  stage: Stage,
): StageDomains | undefined {
  const config = scope.node.tryGetContext('domains')?.[stage] as
    | {
        feHostedZoneId: string;
        beHostedZoneId: string;
        feCertArnUsEast1: string;
        beCertArns?: Record<string, string>;
      }
    | undefined;
  if (!config?.feHostedZoneId || !config.beHostedZoneId) {
    return undefined;
  }
  return {
    feZoneName: STAGE_FE_ZONE[stage],
    beZoneName: STAGE_BE_ZONE[stage],
    feHostedZoneId: config.feHostedZoneId,
    beHostedZoneId: config.beHostedZoneId,
    feCertArnUsEast1: config.feCertArnUsEast1,
    beCertArns: config.beCertArns ?? {},
  };
}

export function customDomainEnabled(
  stage: Stage,
  region: string,
  opts?: { client?: string; isAdmin?: boolean },
): boolean {
  if (stage !== 'dev' && stage !== 'qa') {
    return false;
  }
  if (region !== 'ap-southeast-2') {
    return false;
  }
  if (opts?.isAdmin) {
    return true;
  }
  return opts?.client === 'acme' || opts?.client === 'dhofar';
}

export function relativeRecordName(hostname: string, zoneName: string): string {
  if (hostname === zoneName) {
    return '';
  }
  const suffix = `.${zoneName}`;
  if (hostname.endsWith(suffix)) {
    return hostname.slice(0, -suffix.length);
  }
  return hostname;
}

export function apiBaseUrl(hostname: string): string {
  return `https://${hostname}/api`;
}

export function authUrl(hostname: string): string {
  return `https://${hostname}/api/auth`;
}

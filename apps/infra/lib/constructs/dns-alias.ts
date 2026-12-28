import type * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import { Construct } from 'constructs';
import { relativeRecordName } from '../domains.config.js';

export function aliasToCloudFront(
  scope: Construct,
  id: string,
  opts: {
    hostname: string;
    zoneName: string;
    hostedZoneId: string;
    distribution: cloudfront.IDistribution;
  },
): void {
  const zone = route53.HostedZone.fromHostedZoneAttributes(scope, `${id}Zone`, {
    hostedZoneId: opts.hostedZoneId,
    zoneName: opts.zoneName,
  });

  new route53.ARecord(scope, id, {
    zone,
    recordName: relativeRecordName(opts.hostname, opts.zoneName),
    target: route53.RecordTarget.fromAlias(
      new targets.CloudFrontTarget(opts.distribution),
    ),
  });
}

export function aliasToApiGateway(
  scope: Construct,
  id: string,
  opts: {
    hostname: string;
    zoneName: string;
    hostedZoneId: string;
    regionalDomainName: string;
    regionalHostedZoneId: string;
  },
): void {
  const zone = route53.HostedZone.fromHostedZoneAttributes(scope, `${id}Zone`, {
    hostedZoneId: opts.hostedZoneId,
    zoneName: opts.zoneName,
  });

  new route53.ARecord(scope, id, {
    zone,
    recordName: relativeRecordName(opts.hostname, opts.zoneName),
    target: route53.RecordTarget.fromAlias(
      new targets.ApiGatewayv2DomainProperties(
        opts.regionalDomainName,
        opts.regionalHostedZoneId,
      ),
    ),
  });
}

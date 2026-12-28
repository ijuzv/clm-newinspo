import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { join } from 'node:path';
import { aliasToCloudFront } from './dns-alias.js';

export interface WebDomainProps {
  hostname: string;
  feZoneName: string;
  feHostedZoneId: string;
  feCertArnUsEast1: string;
}

export interface WebProps {
  client: string;
  stageName: string;
  webAssetPath: string;
  domain?: WebDomainProps;
}

export class Web extends Construct {
  constructor(scope: Construct, id: string, props: WebProps) {
    super(scope, id);

    const websiteBucket = new s3.Bucket(this, 'WebsiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      domainNames: props.domain ? [props.domain.hostname] : undefined,
      certificate: props.domain
        ? acm.Certificate.fromCertificateArn(
            this,
            'Certificate',
            props.domain.feCertArnUsEast1,
          )
        : undefined,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(websiteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      defaultRootObject: 'index.html',
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
        },
      ],
    });

    if (props.domain) {
      aliasToCloudFront(this, 'AliasRecord', {
        hostname: props.domain.hostname,
        zoneName: props.domain.feZoneName,
        hostedZoneId: props.domain.feHostedZoneId,
        distribution,
      });
    }

    new s3deploy.BucketDeployment(this, 'DeployWebsite', {
      sources: [s3deploy.Source.asset(join(process.cwd(), props.webAssetPath))],
      destinationBucket: websiteBucket,
      distribution,
      distributionPaths: ['/*'],
    });

    const websiteUrl = props.domain
      ? `https://${props.domain.hostname}`
      : `https://${distribution.distributionDomainName}`;

    new CfnOutput(this, 'WebsiteUrl', { value: websiteUrl });
    new CfnOutput(this, 'CloudFrontDistributionId', {
      value: distribution.distributionId,
    });
    if (props.domain) {
      new CfnOutput(this, 'WebsiteHostname', {
        value: props.domain.hostname,
      });
    }
  }
}

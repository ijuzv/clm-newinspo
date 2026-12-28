import * as s3 from 'aws-cdk-lib/aws-s3';
import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';

export interface StorageProps {
  client: string;
  stageName: string;
}

export class Storage extends Construct {
  readonly bucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: StorageProps) {
    super(scope, id);

    const isProd = props.stageName === 'prod';

    this.bucket = new s3.Bucket(this, 'DocumentsBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
      cors: [
        {
          allowedHeaders: ['*'],
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.POST,
            s3.HttpMethods.DELETE,
            s3.HttpMethods.HEAD,
          ],
          allowedOrigins: isProd
            ? ['https://*.sstcloud.app', 'https://sstcloud.app']
            : [
                'http://localhost:*',
                'http://127.0.0.1:*',
                'https://*.sstcloud.app',
                'https://sstcloud.app',
              ],
          exposedHeaders: ['ETag', 'x-amz-request-id', 'x-amz-id-2'],
          maxAge: 3000,
        },
      ],
    });

    this.bucket.node.addMetadata('client', props.client);
    this.bucket.node.addMetadata('stage', props.stageName);
    this.bucket.node.addMetadata('purpose', 'documents');

    new CfnOutput(this, 'DocumentsBucketName', {
      value: this.bucket.bucketName,
    });
    new CfnOutput(this, 'DocumentsBucketArn', {
      value: this.bucket.bucketArn,
    });
  }
}

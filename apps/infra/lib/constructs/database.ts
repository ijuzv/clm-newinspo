import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { CfnOutput, Duration, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';

export interface DatabaseProps {
  client: string;
  stageName: string;
  vpc: ec2.IVpc;
  databaseSecurityGroup: ec2.ISecurityGroup;
  defaultDatabaseName?: string;
}

export class Database extends Construct {
  readonly secret: secretsmanager.ISecret;
  readonly cluster: rds.DatabaseCluster;

  constructor(scope: Construct, id: string, props: DatabaseProps) {
    super(scope, id);

    const dbName = props.defaultDatabaseName ?? 'clm';

    this.secret = new secretsmanager.Secret(this, 'DatabaseSecret', {
      secretName: `${props.client}/${props.stageName}/database`,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: 'clmadmin' }),
        generateStringKey: 'password',
        excludePunctuation: true,
      },
    });

    this.cluster = new rds.DatabaseCluster(this, 'PublicAuroraCluster', {
      engine: rds.DatabaseClusterEngine.auroraPostgres({
        version: rds.AuroraPostgresEngineVersion.of('18.3', '18'),
      }),
      credentials: rds.Credentials.fromSecret(this.secret),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroups: [props.databaseSecurityGroup],
      serverlessV2MinCapacity: 0,
      serverlessV2MaxCapacity: 1,
      writer: rds.ClusterInstance.serverlessV2('writer', { publiclyAccessible: true }),
      defaultDatabaseName: dbName,
      removalPolicy: RemovalPolicy.SNAPSHOT,
      backup: { retention: Duration.days(7) },
    });

    new CfnOutput(this, 'DatabaseEndpoint', {
      value: this.cluster.clusterEndpoint.hostname,
    });
    new CfnOutput(this, 'DatabaseSecretArn', {
      value: this.secret.secretArn,
    });
    new CfnOutput(this, 'DbClusterIdentifier', {
      value: this.cluster.clusterIdentifier,
    });
  }
}

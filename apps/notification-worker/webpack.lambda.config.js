const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');
const webpack = require('webpack');

const libs = join(__dirname, '../../libs');

const lazyImports = [
  '@nestjs/microservices',
  '@nestjs/microservices/microservices-module',
  '@nestjs/websockets',
  '@nestjs/websockets/socket-module',
  '@nestjs/graphql',
  '@opentelemetry/api',
  'class-validator',
  'class-transformer',
  'pg-native',
];

module.exports = {
  resolve: {
    alias: {
      '@clm/admin-database': join(libs, 'admin-database/src/index.ts'),
      '@clm/client-database': join(libs, 'client-database/src/index.ts'),
      '@clm/notification-core': join(libs, 'notification/core/src/index.ts'),
      '@clm/notification-channels': join(libs, 'notification/channels/src/index.ts'),
      '@clm/notification-providers': join(libs, 'notification/providers/src/index.ts'),
      '@clm/notification-templates': join(libs, 'notification/templates/src/index.ts'),
      '@clm/notification-admin': join(libs, 'notification/admin/src/index.ts'),
      '@clm/notification-tenant': join(libs, 'notification/tenant/src/index.ts'),
    },
  },
  output: {
    path: join(__dirname, '../../dist/apps/notification-worker-lambda'),
    clean: true,
    libraryTarget: 'commonjs2',
  },
  plugins: [
    new webpack.optimize.LimitChunkCountPlugin({
      maxChunks: 1,
    }),
    new webpack.IgnorePlugin({
      checkResource(resource) {
        if (!lazyImports.includes(resource)) {
          return false;
        }
        try {
          require.resolve(resource, { paths: [process.cwd()] });
          return false;
        } catch (err) {
          return true;
        }
      },
    }),
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/lambda.ts',
      tsConfig: './tsconfig.app.json',
      optimization: true,
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: false,
      externalDependencies: 'none',
    }),
  ],
};

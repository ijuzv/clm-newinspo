const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');
const webpack = require('webpack');

const libs = join(__dirname, '../../libs');

const docusignSrcDir = join(
  require.resolve('docusign-esign/package.json'),
  '../src',
);

const lazyImports = [
  '@nestjs/microservices',
  '@nestjs/microservices/microservices-module',
  '@nestjs/websockets',
  '@nestjs/websockets/socket-module',
  '@nestjs/graphql',
  '@opentelemetry/api',
  'class-validator',
  'class-transformer',
  'class-transformer/storage',
  'class-transformer/cjs/storage',
  'pg-native',
];

module.exports = {
  optimization: {
    concatenateModules: false,
    minimize: false,
  },
  resolve: {
    modules: [
      join(__dirname, '../../node_modules'),
      'node_modules',
      docusignSrcDir,
    ],
    alias: {
      '@clm/admin-database': join(libs, 'admin-database/src/index.ts'),
      '@clm/auth': join(libs, 'auth/src/index.ts'),
      '@clm/notification-core': join(libs, 'notification/core/src/index.ts'),
      '@clm/notification-templates': join(
        libs,
        'notification/templates/src/index.ts',
      ),
      '@clm/notification-admin': join(libs, 'notification/admin/src/index.ts'),
      '@clm/esign/credentials': join(libs, 'esign/src/credentials.ts'),
    },
  },
  module: {
    rules: [
      {
        test: /docusign-esign/,
        parser: {
          amd: false,
        },
      },
    ],
  },
  output: {
    path: join(__dirname, '../../dist/apps/admin-api-lambda'),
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
      assets: [
        './src/assets',
        {
          glob: '**/*',
          input: 'src/mail/templates',
          output: 'mail/templates',
        },
      ],
      optimization: true,
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: false,
      externalDependencies: 'none',
    }),
  ],
};

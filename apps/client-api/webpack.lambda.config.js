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
  'class-transformer/storage',
  'class-transformer/cjs/storage',
  'pg-native',
];

const docusignSrcDir = join(
  require.resolve('docusign-esign/package.json'),
  '../src',
);

module.exports = {
  optimization: {
    concatenateModules: false,
    minimize: false,
  },
  ignoreWarnings: [
    {
      module: /express[/\\]lib[/\\]view\.js/,
      message: /Critical dependency: the request of a dependency is an expression/,
    },
  ],
  resolve: {
    modules: [
      join(__dirname, '../../node_modules'),
      'node_modules',
      docusignSrcDir,
    ],
    alias: {
      '@clm/client-database': join(libs, 'client-database/src/index.ts'),
      '@clm/admin-database': join(libs, 'admin-database/src/index.ts'),
      '@clm/auth': join(libs, 'auth/src/index.ts'),
      '@clm/notification-core': join(libs, 'notification/core/src/index.ts'),
      '@clm/notification-channels': join(
        libs,
        'notification/channels/src/index.ts',
      ),
      '@clm/notification-providers': join(
        libs,
        'notification/providers/src/index.ts',
      ),
      '@clm/notification-templates': join(
        libs,
        'notification/templates/src/index.ts',
      ),
      '@clm/notification-tenant': join(
        libs,
        'notification/tenant/src/index.ts',
      ),
      '@clm/workflow': join(libs, 'workflow/src/index.ts'),
      '@clm/esign': join(libs, 'esign/src/index.ts'),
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
    path: join(__dirname, '../../dist/apps/client-api-lambda'),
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
          input: './src/app/vendor-sentiment/fixtures',
          output: 'app/vendor-sentiment/fixtures',
          glob: '**/*',
        },
        {
          input: '../../config/google',
          output: 'config/google',
          glob: '**/*',
        },
        {
          input: 'src/mail/templates',
          output: 'mail/templates',
          glob: '**/*',
        },
      ],
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: false,
      externalDependencies: 'none',
      mergeExternals: true,
    }),
  ],
};

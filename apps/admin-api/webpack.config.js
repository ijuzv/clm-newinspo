const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

const libs = join(__dirname, '../../libs');

module.exports = {
  // docusign-esign's AMD define(['model/X']) cannot be webpack-bundled.
  externals: [
    function ({ request }, callback) {
      if (request === 'docusign-esign') {
        return callback(null, `commonjs ${request}`);
      }
      callback();
    },
  ],
  resolve: {
    alias: {
      '@clm/admin-database': join(libs, 'admin-database/src/index.ts'),
      '@clm/auth': join(libs, 'auth/src/index.ts'),
      '@clm/notification-core': join(libs, 'notification/core/src/index.ts'),
      '@clm/notification-templates': join(libs, 'notification/templates/src/index.ts'),
      '@clm/notification-admin': join(libs, 'notification/admin/src/index.ts'),
      '@clm/esign/credentials': join(libs, 'esign/src/credentials.ts'),
    },
  },
  output: {
    path: join(__dirname, 'dist'),
    clean: true,
    ...(process.env.NODE_ENV !== 'production' && {
      devtoolModuleFilenameTemplate: '[absolute-resource-path]',
    }),
  },
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/main.ts',
      tsConfig: './tsconfig.app.json',
      assets: [
        './src/assets',
        {
          glob: '**/*',
          input: 'src/mail/templates',
          output: 'mail/templates',
        },
      ],
      optimization: false,
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: true,
      mergeExternals: true,
    }),
  ],
};

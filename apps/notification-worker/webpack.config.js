const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

const libs = join(__dirname, '../../libs');

module.exports = {
  resolve: {
    alias: {
      '@clm/admin-database': join(libs, 'admin-database/src/index.ts'),
      '@clm/client-database': join(libs, 'client-database/src/index.ts'),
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
      '@clm/notification-admin': join(libs, 'notification/admin/src/index.ts'),
      '@clm/notification-tenant': join(
        libs,
        'notification/tenant/src/index.ts',
      ),
    },
  },
  output: {
    path: join(__dirname, '../../dist/apps/notification-worker'),
    clean: true,
  },
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/main.ts',
      tsConfig: './tsconfig.app.json',
      optimization: false,
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: true,
    }),
  ],
};

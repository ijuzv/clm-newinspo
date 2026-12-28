const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

const libs = join(__dirname, '../../libs');

module.exports = {
  resolve: {
    alias: {
      '@clm/client-database': join(libs, 'client-database/src/index.ts'),
      '@clm/admin-database': join(libs, 'admin-database/src/index.ts'),
      '@clm/auth': join(libs, 'auth/src/index.ts'),
      '@clm/notification-core': join(libs, 'notification/core/src/index.ts'),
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
  // Must be an array + mergeExternals on the plugin — Nx replaces object/function
  // externals. docusign-esign's AMD define(['model/X',...]) cannot be webpack-bundled.
  externals: [
    function ({ request }, callback) {
      if (request === 'docusign-esign') {
        return callback(null, `commonjs ${request}`);
      }
      callback();
    },
  ],
  output: {
    path: join(__dirname, 'dist'),
    clean: true,
    ...(process.env.NODE_ENV !== 'production' && {
      devtoolModuleFilenameTemplate: '[absolute-resource-path]',
    }),
  },
  ignoreWarnings: [
    {
      module: /express[/\\]lib[/\\]view\.js/,
      message: /Critical dependency: the request of a dependency is an expression/,
    },
  ],
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/main.ts',
      tsConfig: './tsconfig.app.json',
      assets: [
        './src/assets',
        {
          input: './src/app/vendor-sentiment/fixtures',
          output: 'app/vendor-sentiment/fixtures',
          glob: '**/*',
        },
        {
          input: 'src/mail/templates',
          output: 'mail/templates',
          glob: '**/*',
        },
      ],
      optimization: false,
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: true,
      mergeExternals: true,
    }),
    {
      apply(compiler) {
        const patchRules = () => {
          const rules = compiler.options.module?.rules ?? [];
          for (const rule of rules) {
            if (
              rule &&
              typeof rule === 'object' &&
              rule.loader &&
              rule.loader.includes('source-map-loader')
            ) {
              rule.exclude = [/node_modules/];
            }
          }
        };
        patchRules();
        compiler.hooks.afterEnvironment.tap(
          'ExcludeNodeModulesSourceMaps',
          patchRules,
        );
      },
    },
  ],
};

import nxPlugin from '@nx/eslint-plugin';

export default [
  {
    ignores: ['**/dist', '.nx'],
  },
  ...nxPlugin.configs['flat/base'],
  ...nxPlugin.configs['flat/typescript'],
  ...nxPlugin.configs['flat/javascript'],
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    plugins: {
      '@nx': nxPlugin,
    },
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: [],
          depConstraints: [
            {
              sourceTag: 'layer:core',
              onlyDependOnLibsWithTags: ['layer:core'],
            },
            {
              sourceTag: 'layer:providers',
              onlyDependOnLibsWithTags: ['layer:core', 'layer:providers'],
            },
            {
              sourceTag: 'layer:delivery',
              onlyDependOnLibsWithTags: [
                'layer:core',
                'layer:providers',
                'layer:delivery',
                'scope:language',
              ],
            },
            {
              sourceTag: 'scope:notification-admin',
              onlyDependOnLibsWithTags: [
                'layer:core',
                'layer:delivery',
                'scope:notification-admin',
                'scope:admin-database',
              ],
              notDependOnLibsWithTags: [
                'scope:notification-channels',
                'scope:notification-providers',
                'scope:notification-tenant',
              ],
            },
            {
              sourceTag: 'scope:notification-tenant',
              onlyDependOnLibsWithTags: [
                'layer:core',
                'layer:delivery',
                'scope:notification-tenant',
                'scope:database',
              ],
              notDependOnLibsWithTags: [
                'scope:notification-channels',
                'scope:notification-providers',
                'scope:notification-admin',
              ],
            },
            {
              sourceTag: 'scope:admin-api',
              onlyDependOnLibsWithTags: [
                'scope:admin-api',
                'scope:auth',
                'scope:admin-database',
                'scope:notification-admin',
                'scope:esign',
                'layer:core',
              ],
            },
            {
              sourceTag: 'scope:api',
              onlyDependOnLibsWithTags: [
                'scope:api',
                'scope:auth',
                'scope:database',
                'scope:admin-database',
                'scope:notification-tenant',
                'scope:workflow',
                'scope:docuseal',
                'layer:core',
              ],
            },
            {
              sourceTag: 'scope:docuseal',
              onlyDependOnLibsWithTags: [
                'scope:docuseal',
                'scope:database',
                'scope:workflow',
                'scope:notification-tenant',
                'scope:notification-core',
                'layer:core',
              ],
            },
            {
              sourceTag: 'scope:web',
              onlyDependOnLibsWithTags: [
                'scope:web',
                'scope:ui',
                'layer:ui',
                'scope:language',
                'scope:workflow',
              ],
            },
            {
              sourceTag: 'scope:admin',
              onlyDependOnLibsWithTags: [
                'scope:admin',
                'scope:ui',
                'layer:ui',
                'scope:language',
              ],
            },
            {
              sourceTag: 'scope:infra',
              onlyDependOnLibsWithTags: [
                'scope:infra',
                'layer:core',
                'layer:providers',
                'layer:delivery',
                'scope:admin-database',
                'scope:database',
                'scope:notification-admin',
                'scope:notification-tenant',
                'scope:notification-channels',
                'scope:notification-providers',
                'scope:notification-templates',
              ],
            },
            {
              sourceTag: 'layer:ui',
              onlyDependOnLibsWithTags: [
                'layer:core',
                'layer:ui',
                'scope:language',
                'scope:notification-ui',
              ],
              notDependOnLibsWithTags: [
                'scope:notification-channels',
                'scope:notification-providers',
              ],
            },
          ],
        },
      ],
    },
  },
];

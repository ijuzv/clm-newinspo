export type AuthVariant = 'admin' | 'client';

export interface AuthFeatureSlide {
  titleKey: string;
  descriptionKey: string;
  icon: 'contracts' | 'workflow' | 'insights';
}

export const authBranding = {
  admin: {
    logoLabel: 'CLM Admin',
    accent: 'text-indigo-300',
    slides: [
      {
        titleKey: 'auth:features.admin.control.title',
        descriptionKey: 'auth:features.admin.control.description',
        icon: 'contracts',
      },
      {
        titleKey: 'auth:features.admin.orchestration.title',
        descriptionKey: 'auth:features.admin.orchestration.description',
        icon: 'workflow',
      },
      {
        titleKey: 'auth:features.admin.visibility.title',
        descriptionKey: 'auth:features.admin.visibility.description',
        icon: 'insights',
      },
    ],
  },
  client: {
    logoLabel: 'CLM',
    accent: 'text-teal-300',
    slides: [
      {
        titleKey: 'auth:features.client.lifecycle.title',
        descriptionKey: 'auth:features.client.lifecycle.description',
        icon: 'contracts',
      },
      {
        titleKey: 'auth:features.client.collaboration.title',
        descriptionKey: 'auth:features.client.collaboration.description',
        icon: 'workflow',
      },
      {
        titleKey: 'auth:features.client.compliance.title',
        descriptionKey: 'auth:features.client.compliance.description',
        icon: 'insights',
      },
    ],
  },
} as const satisfies Record<
  AuthVariant,
  {
    logoLabel: string;
    accent: string;
    slides: AuthFeatureSlide[];
  }
>;

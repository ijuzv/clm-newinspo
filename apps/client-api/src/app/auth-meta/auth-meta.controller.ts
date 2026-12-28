import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Controller, Get } from '@nestjs/common';

@Controller('auth-meta')
export class AuthMetaController {
  @Get()
  @AllowAnonymous()
  meta() {
    const auth0Enabled =
      process.env.AUTH0_ENABLED === 'true' &&
      Boolean(process.env.AUTH0_CLIENT_ID?.trim()) &&
      Boolean(process.env.AUTH0_CLIENT_SECRET?.trim()) &&
      Boolean(process.env.AUTH0_DOMAIN?.trim());

    return {
      provider: 'better-auth',
      basePath: '/api/auth',
      emailPassword: { signUp: true, signIn: true },
      session: '/api/auth/get-session',
      oauth: auth0Enabled ? [{ providerId: 'auth0', label: 'Auth0' }] : [],
    };
  }
}

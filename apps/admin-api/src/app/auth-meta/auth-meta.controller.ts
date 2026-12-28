import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Controller, Get } from '@nestjs/common';

@Controller('auth-meta')
export class AuthMetaController {
  @Get()
  @AllowAnonymous()
  meta() {
    return {
      provider: 'better-auth',
      basePath: '/api/auth',
      emailPassword: { signUp: false, signIn: true },
      session: '/api/auth/get-session',
    };
  }
}

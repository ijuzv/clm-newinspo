import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  AllowAnonymous: () => () => undefined,
}));

describe('AppController', () => {
  let app: TestingModule;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();
  });

  describe('health', () => {
    it('should return ok', () => {
      const controller = app.get<AppController>(AppController);
      expect(controller.health()).toEqual({
        status: 'ok',
        service: 'admin-api',
      });
    });
  });
});

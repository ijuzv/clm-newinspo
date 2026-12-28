import { Test } from '@nestjs/testing';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  Session: () => () => undefined,
}));

const session = {
  user: { id: 'auth_1', email: 'admin@acme.com', name: 'Admin' },
} as never;

describe('ProfileController', () => {
  let controller: ProfileController;
  const service = {
    getProfile: jest.fn(),
    updateProfile: jest.fn(),
    presignUpload: jest.fn(),
    changePassword: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProfileController],
      providers: [{ provide: ProfileService, useValue: service }],
    }).compile();

    controller = module.get(ProfileController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates get', async () => {
    const profile = {
      profile: {
        id: 'profile_1',
        email: 'admin@acme.com',
        primaryManagerName: 'Jane Manager',
        secondaryManagerName: null,
      },
      assignments: [],
      permissions: [],
      navigation: [],
    };
    service.getProfile.mockResolvedValue(profile);
    await expect(controller.get(session)).resolves.toEqual(profile);
    expect(service.getProfile).toHaveBeenCalledWith(session);
  });

  it('delegates update', async () => {
    const body = { firstName: 'Ada', lastName: 'Lovelace', phone: '123' };
    const profile = {
      profile: { id: 'profile_1', firstName: 'Ada', lastName: 'Lovelace' },
      assignments: [],
      permissions: [],
      navigation: [],
    };
    service.updateProfile.mockResolvedValue(profile);
    await expect(controller.update(session, body)).resolves.toEqual(profile);
    expect(service.updateProfile).toHaveBeenCalledWith(session, body);
  });

  it('delegates presignUpload', async () => {
    const body = {
      filename: 'me.png',
      contentType: 'image/png',
      purpose: 'avatar' as const,
    };
    const result = {
      uploadUrl: 'https://s3.example/put',
      fileKey: 'local/avatar/id-me.png',
    };
    service.presignUpload.mockResolvedValue(result);
    await expect(controller.presignUpload(body)).resolves.toEqual(result);
    expect(service.presignUpload).toHaveBeenCalledWith(body);
  });

  it('delegates changePassword', async () => {
    const body = {
      currentPassword: 'vendor123',
      newPassword: 'Vendor1!',
      confirmPassword: 'Vendor1!',
    };
    const profile = {
      profile: { id: 'profile_1', mustChangePassword: false },
      assignments: [],
      permissions: [],
      navigation: [],
    };
    service.changePassword.mockResolvedValue(profile);
    await expect(controller.changePassword(session, body)).resolves.toEqual(
      profile,
    );
    expect(service.changePassword).toHaveBeenCalledWith(session, body);
  });
});

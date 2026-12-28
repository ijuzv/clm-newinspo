import { clientFetch } from '../query.js';
import type { ProfileResponse, UpdateProfileRequest } from './types.js';

export function fetchProfile() {
  return clientFetch<ProfileResponse>('/profile');
}

export function updateProfile(body: UpdateProfileRequest) {
  return clientFetch<ProfileResponse>('/profile', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function changePassword(body: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  return clientFetch<ProfileResponse>('/profile/change-password', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

import { adminFetch } from '../admin-fetch.js';
import type { ProfileResponse, UpdateProfileRequest } from './types.js';

export function fetchProfile() {
  return adminFetch<ProfileResponse>('/profile');
}

export function updateProfile(body: UpdateProfileRequest) {
  return adminFetch<ProfileResponse>('/profile', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

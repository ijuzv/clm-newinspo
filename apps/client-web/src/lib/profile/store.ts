import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { i18n } from '@clm/language';
import { can } from '../permissions/check.js';
import {
  applyTheme,
  readStoredTheme,
  writeStoredTheme,
  type ThemePreference,
} from '../preferences/theme.js';
import {
  applyBrandTheme,
  resolveBrandColors,
} from '../preferences/brand-theme.js';
import {
  isDateFormatId,
  isTimeFormatId,
  setAppDateTimeFormats,
} from '../datetime/format-app-date.js';
import { fetchProfile } from './api.js';
import { shouldSkipProfileFetch } from './profile-load-policy.js';
import type {
  ProfileAssignment,
  ProfileCapacity,
  ProfileNavFeature,
  ProfileResponse,
} from './types.js';

type ProfileStatus = 'idle' | 'loading' | 'ready' | 'error';

export type PlatformBrand = {
  websiteTitle: string | null;
  logoPreviewUrl: string | null;
  darkLogoPreviewUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
};

type ProfileStore = {
  status: ProfileStatus;
  profile: ProfileResponse['profile'] | null;
  assignments: ProfileAssignment[];
  permissions: string[];
  navigation: ProfileNavFeature[];
  /** Plan seats + storage from GET /profile; persisted with profile cache. */
  capacity: ProfileCapacity | null;
  /** Tenant branding for shell / form seeds (from platformDefaults). */
  platformBrand: PlatformBrand | null;
  error: string | null;
  /** User/session UI prefs (theme persists in sessionStorage; language via i18n). */
  theme: ThemePreference;
  language: string;
  avatarPreviewUrl: string | null;
  /** Epoch ms of last successful fetch; memory-only (not persisted). */
  loadedAt: number;
  load: (opts?: { force?: boolean }) => Promise<void>;
  clear: () => void;
  hasPermission: (code: string) => boolean;
  hasRoleCode: (roleCode: string) => boolean;
  setTheme: (theme: ThemePreference) => void;
  setLanguage: (language: string) => void;
  setAvatarPreviewUrl: (url: string | null) => void;
  setPlatformBrand: (brand: PlatformBrand | null) => void;
};

function hasStoredLanguagePreference(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return Boolean(localStorage.getItem('i18nextLng')?.trim());
  } catch {
    return false;
  }
}

export const useProfileStore = create<ProfileStore>()(
  persist(
    (set, get) => ({
      status: 'idle',
      profile: null,
      assignments: [],
      permissions: [],
      navigation: [],
      capacity: null,
      platformBrand: null,
      error: null,
      theme: readStoredTheme(),
      language: 'en',
      avatarPreviewUrl: null,
      loadedAt: 0,

      async load(opts?: { force?: boolean }) {
        const current = get().status;
        if (
          shouldSkipProfileFetch({
            status: current,
            loadedAt: get().loadedAt,
            force: opts?.force,
          })
        ) {
          return;
        }
        if (current !== 'ready') {
          set({ status: 'loading', error: null });
        }
        try {
          const data = await fetchProfile();
          const avatarUrl = data.profile.avatarUrl?.trim() || null;
          const defaults = data.platformDefaults;
          const patch: Partial<ProfileStore> = {
            status: 'ready',
            profile: data.profile,
            assignments: data.assignments,
            permissions: data.permissions,
            navigation: data.navigation,
            capacity: data.capacity ?? null,
            platformBrand: defaults
              ? {
                  websiteTitle: defaults.websiteTitle?.trim() || null,
                  logoPreviewUrl: defaults.logoPreviewUrl?.trim() || null,
                  darkLogoPreviewUrl:
                    defaults.darkLogoPreviewUrl?.trim() || null,
                  ...resolveBrandColors(
                    defaults.primaryColor,
                    defaults.secondaryColor,
                  ),
                }
              : null,
            error: null,
            avatarPreviewUrl: avatarUrl,
            loadedAt: Date.now(),
          };

          if (defaults) {
            // Theme stays light until the user picks one in the appearance control.
            if (!hasStoredLanguagePreference() && defaults.language?.trim()) {
              const code = defaults.language.trim() === 'ar' ? 'ar' : 'en';
              void i18n.changeLanguage(code);
              patch.language = code;
            }
            const dateFormat =
              defaults.dateFormat && isDateFormatId(defaults.dateFormat)
                ? defaults.dateFormat
                : 'DD/MM/YYYY';
            const timeFormat =
              defaults.timeFormat && isTimeFormatId(defaults.timeFormat)
                ? defaults.timeFormat
                : 'HH:mm';
            setAppDateTimeFormats(dateFormat, timeFormat);
          }

          set(patch);
          if (patch.platformBrand) {
            applyBrandTheme({
              primaryColor: patch.platformBrand.primaryColor,
              secondaryColor: patch.platformBrand.secondaryColor,
            });
          }
        } catch (err) {
          if (get().status === 'ready' && get().profile) {
            set({
              error:
                err instanceof Error ? err.message : 'Failed to load profile',
            });
            return;
          }
          set({
            status: 'error',
            error:
              err instanceof Error ? err.message : 'Failed to load profile',
            profile: null,
            assignments: [],
            permissions: [],
            navigation: [],
            capacity: null,
            platformBrand: null,
            loadedAt: 0,
          });
        }
      },

      clear() {
        set({
          status: 'idle',
          profile: null,
          assignments: [],
          permissions: [],
          navigation: [],
          capacity: null,
          platformBrand: null,
          error: null,
          loadedAt: 0,
        });
      },

      hasPermission(code: string) {
        return can(get().permissions, code);
      },

      hasRoleCode(roleCode: string) {
        const { assignments } = get();
        const wanted = roleCode.trim().toLowerCase();
        return assignments.some(
          (assignment) => assignment.roleCode.trim().toLowerCase() === wanted,
        );
      },

      setTheme(theme) {
        writeStoredTheme(theme);
        applyTheme(theme);
        set({ theme });
      },

      setLanguage(language) {
        set({ language });
      },

      setPlatformBrand(platformBrand) {
        set({ platformBrand });
        if (platformBrand) {
          applyBrandTheme({
            primaryColor: platformBrand.primaryColor,
            secondaryColor: platformBrand.secondaryColor,
          });
        }
      },

      setAvatarPreviewUrl(avatarPreviewUrl) {
        set((state) => {
          if (state.avatarPreviewUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(state.avatarPreviewUrl);
          }
          return { avatarPreviewUrl };
        });
      },
    }),
    {
      name: 'clm-profile',
      // Nav and permissions come from GET /profile. Persisting them kept the
      // pre-sync module list until logout cleared this store.
      version: 2,
      migrate: (persisted) => {
        if (!persisted || typeof persisted !== 'object') return persisted;
        const state = persisted as {
          profile?: ProfileStore['profile'];
          capacity?: ProfileStore['capacity'];
          platformBrand?: ProfileStore['platformBrand'] | null;
        };
        const brand = state.platformBrand;
        return {
          profile: state.profile ?? null,
          capacity: state.capacity ?? null,
          platformBrand: brand
            ? {
                websiteTitle: brand.websiteTitle ?? null,
                logoPreviewUrl: brand.logoPreviewUrl ?? null,
                darkLogoPreviewUrl: brand.darkLogoPreviewUrl ?? null,
                ...resolveBrandColors(brand.primaryColor, brand.secondaryColor),
              }
            : null,
        };
      },
      partialize: (state) => ({
        profile: state.profile,
        capacity: state.capacity,
        platformBrand: state.platformBrand,
      }),
    },
  ),
);

/** Apply current theme once (e.g. on app mount). */
export function applyStoredTheme() {
  applyTheme(useProfileStore.getState().theme);
}

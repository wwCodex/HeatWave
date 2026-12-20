/**
 * Static asset paths and non-sensitive UI preference keys only.
 *
 * All mock business records, seed users/passwords, localStorage persistence
 * of business data, and client-side invite-code generators have been removed.
 */

const LEGACY_MOCK_STATE_KEY = 'heatwave_app_state_v1';
export const THEME_STORAGE_KEY = 'heatwave_theme';
export const SNOW_STORAGE_KEY = 'heatwave_hide_snow';

/**
 * One-time cleanup removing legacy mock business state (which previously held
 * demo user records) from localStorage on browser boot.
 */
export function purgeLegacyMockBusinessStorage(): void {
  try {
    localStorage.removeItem(LEGACY_MOCK_STATE_KEY);
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const SUBTLE_SNOW_BG_URL = '/src/assets/images/subtle_snow_bg_1797658136477.jpg';
export const WINTER_SHELTER_HERO_URL = '/src/assets/images/winter_shelter_hero_1797658137122.jpg';
export const WARM_COATS_PACK_URL = '/src/assets/images/warm_coats_pack_1797658137262.jpg';
export const WINTER_BG_LIGHT_URL = '/src/assets/images/winter_bg_light_1797785005577.jpg';
export const WINTER_BG_DARK_URL = '/src/assets/images/winter_bg_dark_1797785005466.jpg';
export const WINTER_LOADER_VISTA_URL = '/src/assets/images/winter_loader_vista_1797785006620.jpg';

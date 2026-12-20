import { useEffect, useState } from 'react';
import { SNOW_STORAGE_KEY, THEME_STORAGE_KEY } from '../data/store';

function readInitialTheme(): boolean {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  } catch {
    return false;
  }
}

function readInitialHideSnow(): boolean {
  try {
    return localStorage.getItem(SNOW_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Manages non-sensitive UI preferences only (theme and snowfall overlay).
 * Business data, passwords, and auth tokens are never stored in localStorage.
 */
export function useUiPreferences() {
  const [isDark, setIsDark] = useState<boolean>(() => readInitialTheme());
  const [hideSnow, setHideSnow] = useState<boolean>(() => readInitialHideSnow());

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error in restricted browsing contexts.
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(SNOW_STORAGE_KEY, hideSnow ? '1' : '0');
    } catch {
      // Ignore storage error in restricted browsing contexts.
    }
  }, [hideSnow]);

  return {
    isDark,
    toggleTheme: () => setIsDark((prev) => !prev),
    hideSnow,
    toggleSnow: () => setHideSnow((prev) => !prev),
  };
}

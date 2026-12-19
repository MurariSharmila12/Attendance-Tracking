import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  density: 'comfortable' | 'compact';
  text_size: 'standard' | 'medium' | 'large';
  sidebar_mode: 'expanded' | 'collapsed' | 'remember';
  reduce_motion: boolean;
  high_contrast: boolean;
  accessible_chart_labels: boolean;
}

export const DEFAULT_USER_PREFS: UserPreferences = {
  theme: 'light',
  density: 'comfortable',
  text_size: 'standard',
  sidebar_mode: 'remember',
  reduce_motion: false,
  high_contrast: false,
  accessible_chart_labels: true,
};

interface PreferencesContextValue {
  preferences: UserPreferences;
  savePreferences: (next: UserPreferences) => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  preferences: DEFAULT_USER_PREFS,
  savePreferences: async () => {},
});

function applyPreferencesToDom(prefs: UserPreferences, isAuthenticated: boolean) {
  const root = document.documentElement;
  root.classList.remove('theme-dark', 'density-compact', 'text-md-scale', 'text-lg-scale', 'reduce-motion', 'high-contrast');
  if (!isAuthenticated) return;

  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  if (prefs.theme === 'dark' || (prefs.theme === 'system' && prefersDark)) {
    root.classList.add('theme-dark');
  }
  if (prefs.density === 'compact') {
    root.classList.add('density-compact');
  }
  if (prefs.text_size === 'medium') {
    root.classList.add('text-md-scale');
  } else if (prefs.text_size === 'large') {
    root.classList.add('text-lg-scale');
  }
  if (prefs.reduce_motion) {
    root.classList.add('reduce-motion');
  }
  if (prefs.high_contrast) {
    root.classList.add('high-contrast');
  }
}

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFS);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setPreferences(DEFAULT_USER_PREFS);
      applyPreferencesToDom(DEFAULT_USER_PREFS, false);
      return;
    }
    let cancelled = false;
    api
      .get<{ preferences: UserPreferences }>('/settings/user-preferences')
      .then((res) => {
        if (!cancelled && res.data?.preferences) {
          setPreferences(res.data.preferences);
          applyPreferencesToDom(res.data.preferences, true);
        }
      })
      .catch(() => {
        if (!cancelled) applyPreferencesToDom(DEFAULT_USER_PREFS, true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  const savePreferences = useCallback(
    async (next: UserPreferences) => {
      const res = await api.put<{ preferences: UserPreferences }>('/settings/user-preferences', next);
      const saved = res.data.preferences;
      setPreferences(saved);
      applyPreferencesToDom(saved, true);
    },
    []
  );

  return (
    <PreferencesContext.Provider value={{ preferences, savePreferences }}>
      {children}
    </PreferencesContext.Provider>
  );
};

export const usePreferences = () => useContext(PreferencesContext);

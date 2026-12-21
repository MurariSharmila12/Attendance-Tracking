import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  api,
  STORAGE_ACCESS_KEY,
  STORAGE_REFRESH_KEY,
  STORAGE_USER_KEY,
} from '../services/api';
import { TokenResponse, UserProfile, UserRole } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string, rememberMe: boolean) => Promise<UserProfile>;
  loginDemo: (role: UserRole) => Promise<UserProfile>;
  loginWithFirebaseGoogle: (idToken: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  roleHomePath: (role?: UserRole) => string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function roleHomePath(role?: UserRole): string {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'trainer') return '/trainer/dashboard';
  if (role === 'learner') return '/learner/dashboard';
  return '/login';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const navigate = useNavigate();

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(STORAGE_ACCESS_KEY);
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const res = await api.get<UserProfile>('/auth/me');
      setUser(res.data);
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(res.data));
    } catch {
      localStorage.removeItem(STORAGE_ACCESS_KEY);
      localStorage.removeItem(STORAGE_REFRESH_KEY);
      localStorage.removeItem(STORAGE_USER_KEY);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(async (identifier: string, password: string, rememberMe: boolean) => {
    const res = await api.post<TokenResponse>('/auth/login', {
      identifier,
      password,
      remember_me: rememberMe,
    });
    const { access_token, refresh_token, user: profile } = res.data;
    localStorage.setItem(STORAGE_ACCESS_KEY, access_token);
    localStorage.setItem(STORAGE_REFRESH_KEY, refresh_token);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
    setUser(profile);
    return profile;
  }, []);

  const loginDemo = useCallback(async (role: UserRole) => {
    const res = await api.post<TokenResponse>('/auth/demo-login', { role });
    const { access_token, refresh_token, user: profile } = res.data;
    localStorage.setItem(STORAGE_ACCESS_KEY, access_token);
    localStorage.setItem(STORAGE_REFRESH_KEY, refresh_token);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
    setUser(profile);
    return profile;
  }, []);

  const loginWithFirebaseGoogle = useCallback(async (idToken: string) => {
    const res = await api.post<TokenResponse>('/auth/firebase/google', {
      id_token: idToken,
    });
    const { access_token, refresh_token, user: profile } = res.data;
    localStorage.setItem(STORAGE_ACCESS_KEY, access_token);
    localStorage.setItem(STORAGE_REFRESH_KEY, refresh_token);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(STORAGE_REFRESH_KEY);
    try {
      await api.post('/auth/logout', { refresh_token: refreshToken });
    } catch {
      // Clear local session regardless
    }
    localStorage.removeItem(STORAGE_ACCESS_KEY);
    localStorage.removeItem(STORAGE_REFRESH_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        loginDemo,
        loginWithFirebaseGoogle,
        logout,
        refreshProfile,
        roleHomePath,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

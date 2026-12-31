import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { IUser, IUserLogin, IUserRegistration, TravelMode } from '@packleader/shared';
import { AUTH_TOKEN_KEY } from '../config/api';
import { fetchCurrentUser, loginUser, loginWithGoogleToken, logoutUser, registerUser } from '../services/auth.api';

export type TravelPersona = 'solo' | 'friends_family' | 'group';
export type AppTheme = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface SavedAccount {
  user: IUser;
  token: string;
}

const TRAVEL_PERSONA_KEY = 'packleader_travel_persona';
const GMAPS_KEY_STORAGE = 'packleader_google_maps_api_key';
const THEME_STORAGE_KEY = 'packleader_theme';
const SAVED_ACCOUNTS_KEY = 'packleader_saved_accounts';

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((a) => a?.user?.id && a?.token) : [];
  } catch {
    return [];
  }
}

function persistSavedAccounts(accounts: SavedAccount[]): void {
  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota
  }
}

function getSystemTheme(): AppTheme {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

interface AuthContextType {
  user: IUser | null;
  token: string | null;
  savedAccounts: SavedAccount[];
  isAuthenticated: boolean;
  isLoading: boolean;
  theme: AppTheme;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
  travelPersona: TravelPersona;
  setTravelPersona: (mode: TravelPersona) => void;
  googleMapsApiKey: string;
  setGoogleMapsApiKey: (key: string) => void;
  signIn: (credentials: IUserLogin) => Promise<void>;
  signUp: (payload: IUserRegistration) => Promise<void>;
  signInWithGoogle: (credential: string) => Promise<void>;
  switchAccount: (userId: string) => Promise<void>;
  removeSavedAccount: (userId: string) => void;
  beginAddAccount: () => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  updateUser: (user: IUser) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function personaToTravelMode(persona: TravelPersona): TravelMode {
  switch (persona) {
    case 'solo':
      return TravelMode.SOLO;
    case 'friends_family':
      return TravelMode.FAMILY;
    case 'group':
    default:
      return TravelMode.MOTORCYCLE;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<IUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => loadSavedAccounts());
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [travelPersona, setTravelPersonaState] = useState<TravelPersona>(() => {
    const saved = localStorage.getItem(TRAVEL_PERSONA_KEY);
    if (saved === 'solo' || saved === 'friends_family' || saved === 'group') return saved;
    return 'group';
  });
  const [googleMapsApiKey, setGoogleMapsApiKeyState] = useState<string>(
    () => localStorage.getItem(GMAPS_KEY_STORAGE) || ''
  );
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return 'system';
  });
  const [systemTheme, setSystemTheme] = useState<AppTheme>(() => getSystemTheme());

  const theme: AppTheme = themePreference === 'system' ? systemTheme : themePreference;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, themePreference);
  }, [theme, themePreference]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(pref);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemePreferenceState((prev) => {
      const resolved = prev === 'system' ? getSystemTheme() : prev;
      return resolved === 'dark' ? 'light' : 'dark';
    });
  }, []);

  const setTravelPersona = useCallback((mode: TravelPersona) => {
    setTravelPersonaState(mode);
    localStorage.setItem(TRAVEL_PERSONA_KEY, mode);
  }, []);

  const setGoogleMapsApiKey = useCallback((key: string) => {
    setGoogleMapsApiKeyState(key);
    localStorage.setItem(GMAPS_KEY_STORAGE, key);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await fetchCurrentUser();
      setUser(currentUser);
      setIsAuthenticated(true);
    } catch (err: any) {
      console.warn('[AuthContext] Failed to verify session:', err);
      const status = err?.response?.status;
      if (status === 401 || !localStorage.getItem(AUTH_TOKEN_KEY)) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setToken(null);
        setUser(null);
        setIsAuthenticated(false);
      } else {
        // Transient network / cold-start failure: keep token so user can retry without losing auth
        setIsAuthenticated(false);
      }
    }
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem(AUTH_TOKEN_KEY);
      if (storedToken) {
        setToken(storedToken);
        await refreshUser();
      }
      setIsLoading(false);
    };

    initAuth();
  }, [refreshUser]);

  const upsertSavedAccount = useCallback((nextUser: IUser, nextToken: string) => {
    setSavedAccounts((prev) => {
      const filtered = prev.filter((a) => a.user.id !== nextUser.id && a.user.email !== nextUser.email);
      const updated = [{ user: nextUser, token: nextToken }, ...filtered].slice(0, 6);
      persistSavedAccounts(updated);
      return updated;
    });
  }, []);

  const signIn = useCallback(async (credentials: IUserLogin) => {
    const res = await loginUser(credentials);
    localStorage.setItem(AUTH_TOKEN_KEY, res.token);
    setToken(res.token);
    setUser(res.user);
    setIsAuthenticated(true);
    upsertSavedAccount(res.user, res.token);
  }, [upsertSavedAccount]);

  const signUp = useCallback(async (payload: IUserRegistration) => {
    const res = await registerUser(payload);
    localStorage.setItem(AUTH_TOKEN_KEY, res.token);
    setToken(res.token);
    setUser(res.user);
    setIsAuthenticated(true);
    upsertSavedAccount(res.user, res.token);
  }, [upsertSavedAccount]);

  const signInWithGoogle = useCallback(async (credential: string) => {
    const res = await loginWithGoogleToken(credential);
    localStorage.setItem(AUTH_TOKEN_KEY, res.token);
    setToken(res.token);
    setUser(res.user);
    setIsAuthenticated(true);
    upsertSavedAccount(res.user, res.token);
  }, [upsertSavedAccount]);

  const switchAccount = useCallback(async (userId: string) => {
    const target = savedAccounts.find((a) => a.user.id === userId);
    if (!target) return;
    localStorage.setItem(AUTH_TOKEN_KEY, target.token);
    setToken(target.token);
    setUser(target.user);
    setIsAuthenticated(true);
    // Clear selected trip so it loads the switched account's own trips immediately
    localStorage.removeItem('packleader_selected_trip_id');
    try {
      const fresh = await fetchCurrentUser();
      setUser(fresh);
      upsertSavedAccount(fresh, target.token);
    } catch {
      // Token may have expired; keep user signed out for re-auth
      localStorage.removeItem(AUTH_TOKEN_KEY);
      setToken(null);
      setUser(null);
      setIsAuthenticated(false);
    }
    window.location.reload();
  }, [savedAccounts, upsertSavedAccount]);

  const removeSavedAccount = useCallback((userId: string) => {
    setSavedAccounts((prev) => {
      const updated = prev.filter((a) => a.user.id !== userId);
      persistSavedAccounts(updated);
      return updated;
    });
  }, []);

  // Show login page to add another account WITHOUT deleting previously saved accounts
  const beginAddAccount = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore
    }
    if (user?.id) {
      setSavedAccounts((prev) => {
        const updated = prev.filter((a) => a.user.id !== user.id);
        persistSavedAccounts(updated);
        return updated;
      });
    }
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem('packleader_selected_trip_id');
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
  }, [user?.id]);

  const logoutAll = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore
    }
    persistSavedAccounts([]);
    setSavedAccounts([]);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem('packleader_selected_trip_id');
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
  }, []);

  const updateUser = useCallback((updated: IUser) => {
    setUser(updated);
    const activeToken = localStorage.getItem(AUTH_TOKEN_KEY);
    if (activeToken) {
      upsertSavedAccount(updated, activeToken);
    }
  }, [upsertSavedAccount]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        savedAccounts,
        isAuthenticated,
        isLoading,
        theme,
        themePreference,
        setThemePreference,
        toggleTheme,
        travelPersona,
        setTravelPersona,
        googleMapsApiKey,
        setGoogleMapsApiKey,
        signIn,
        signUp,
        signInWithGoogle,
        switchAccount,
        removeSavedAccount,
        beginAddAccount,
        logout,
        logoutAll,
        updateUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

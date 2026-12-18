import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, getAccessToken, setAccessToken } from '../services/api';
import { isSupabaseClientConfigured, supabase } from '../services/supabase';
import { DriverProfile, Organisation, Profile } from '../types';

interface AuthContextValue {
  user: Profile | null;
  organisation: Organisation | null;
  driver: DriverProfile | null;
  loading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  login: (email: string, password: string) => Promise<Profile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Profile | null>(null);
  const [organisation, setOrganisation] = useState<Organisation | null>(null);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const clearAuthState = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setOrganisation(null);
    setDriver(null);
    setProfileError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setProfileError(null);

    let token = getAccessToken();
    if (isSupabaseClientConfigured()) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        token = data.session.access_token;
        setAccessToken(token);
      }
    }

    if (!token) {
      if (seq === requestSeqRef.current) {
        clearAuthState();
        setLoading(false);
      }
      return;
    }

    try {
      const res = await api.get('/users/me');
      if (seq !== requestSeqRef.current) return;
      const fetchedUser = res.data.data.user as Profile | null;
      if (!fetchedUser || !fetchedUser.role) {
        setUser(null);
        setProfileError('Authenticated account is missing a valid profile role.');
      } else {
        setUser(fetchedUser);
        setOrganisation(res.data.data.organisation ?? null);
        setDriver(res.data.data.driver ?? null);
      }
    } catch (err: unknown) {
      if (seq !== requestSeqRef.current) return;
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403) {
        if (isSupabaseClientConfigured()) {
          await supabase.auth.signOut().catch(() => {});
        }
        clearAuthState();
      } else {
        // Transient network/server failure: do not assign an arbitrary role or wipe valid session
        setProfileError('Unable to reach server to verify your profile. Please retry.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [clearAuthState]);

  useEffect(() => {
    let mounted = true;
    refreshProfile();

    if (!isSupabaseClientConfigured()) {
      return () => {
        mounted = false;
      };
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session) {
        clearAuthState();
        setLoading(false);
        return;
      }
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        setAccessToken(session.access_token);
        refreshProfile();
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [refreshProfile, clearAuthState]);

  const login = async (email: string, password: string): Promise<Profile> => {
    const res = await api.post('/auth/login', { email, password });
    const { accessToken, refreshToken, user: loggedInUser } = res.data.data;
    setAccessToken(accessToken);

    if (isSupabaseClientConfigured() && accessToken && refreshToken) {
      await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
    }

    await refreshProfile();
    return loggedInUser;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout').catch(() => {});
      if (isSupabaseClientConfigured()) {
        await supabase.auth.signOut().catch(() => {});
      }
    } finally {
      clearAuthState();
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, organisation, driver, loading, profileError, refreshProfile, login, logout }}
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

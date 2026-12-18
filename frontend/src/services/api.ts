import axios from 'axios';
import { isSupabaseClientConfigured, supabase } from './supabase';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let accessTokenMemory: string | null = localStorage.getItem('um_access_token');

export function setAccessToken(token: string | null): void {
  accessTokenMemory = token;
  if (token) localStorage.setItem('um_access_token', token);
  else localStorage.removeItem('um_access_token');
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

api.interceptors.request.use(async (config) => {
  if (isSupabaseClientConfigured()) {
    const { data } = await supabase.auth.getSession();
    const sessionToken = data.session?.access_token;
    if (sessionToken) {
      accessTokenMemory = sessionToken;
      localStorage.setItem('um_access_token', sessionToken);
    }
  }
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as { _retry?: boolean; url?: string; headers: Record<string, string> };
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes('/auth/') &&
      isSupabaseClientConfigured()
    ) {
      original._retry = true;
      const { data, error: refreshErr } = await supabase.auth.refreshSession();
      if (!refreshErr && data.session?.access_token) {
        setAccessToken(data.session.access_token);
        original.headers.Authorization = `Bearer ${data.session.access_token}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  }
);

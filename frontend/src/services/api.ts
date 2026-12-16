import axios from 'axios';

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

api.interceptors.request.use((config) => {
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  return config;
});

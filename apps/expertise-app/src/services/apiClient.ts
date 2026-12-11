import { NativeModules } from 'react-native';

function resolveApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_BASE_URL) return process.env.EXPO_PUBLIC_API_BASE_URL;
  try {
    const scriptUrl: string | undefined = NativeModules?.SourceCode?.scriptURL;
    const match = scriptUrl?.match(/^https?:\/\/([^:/]+)/i);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return `http://${match[1]}:8080`;
    }
  } catch {
    // Fallback below
  }
  return 'http://192.168.1.41:8080';
}

export const API_BASE_URL = resolveApiBaseUrl();

let expertJwt: string | null = null;

export function setExpertJwt(token: string | null) {
  expertJwt = token;
}

export async function loginExpertJwt(payload: { email: string; password?: string; providerId?: string; name?: string }) {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, role: 'PROVIDER' }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  if (data?.accessToken) expertJwt = data.accessToken;
  return data;
}

export async function registerExpertJwt(payload: Record<string, unknown>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, role: 'PROVIDER' }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  if (data?.accessToken) expertJwt = data.accessToken;
  return data;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(expertJwt ? { Authorization: `Bearer ${expertJwt}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

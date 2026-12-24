import { NativeModules } from 'react-native';

function extractHost(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/^https?:\/\//i, '').replace(/^exp:\/\//i, '');
  const host = cleaned.split(':')[0]?.split('/')[0]?.trim();
  if (host && host !== 'localhost' && host !== '127.0.0.1') return host;
  return null;
}

function resolveApiBaseUrl(): string {
  // 1. Always prefer live Expo Go / Metro host IP FIRST so Wi-Fi DHCP IP changes never break sync!
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Constants = require('expo-constants')?.default;
    const hostFromExpo =
      extractHost(Constants?.expoConfig?.hostUri) ||
      extractHost(Constants?.manifest2?.extra?.expoGo?.debuggerHost) ||
      extractHost(Constants?.manifest?.debuggerHost);
    if (hostFromExpo) return `http://${hostFromExpo}:8080`;
  } catch {
    // Ignore if expo-constants unavailable
  }

  try {
    const hostFromScript = extractHost(NativeModules?.SourceCode?.scriptURL);
    if (hostFromScript) return `http://${hostFromScript}:8080`;
  } catch {
    // Ignore
  }

  // 2. Fallback to env var (for standalone APK builds where Metro is not attached)
  if (process.env.EXPO_PUBLIC_API_BASE_URL) return process.env.EXPO_PUBLIC_API_BASE_URL;

  return 'http://192.168.1.40:8080';
}

export const API_BASE_URL = resolveApiBaseUrl();

let expertJwt: string | null = null;

export function getExpertJwt(): string | null {
  return expertJwt;
}

export function setExpertJwt(token: string | null) {
  expertJwt = token;
}

export async function logoutExpertJwt() {
  const token = expertJwt;
  expertJwt = null;
  if (!token) return;
  try {
    await fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Ignore network errors during logout; local token is already cleared
  }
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

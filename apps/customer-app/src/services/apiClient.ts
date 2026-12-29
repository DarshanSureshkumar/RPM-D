/**
 * Shared REST API Client for RPM DScheduling Customer App.
 * Connects to the single shared API (Java Spring Boot / local sync server on :8080)
 * using JWT Bearer authentication.
 */

import { NativeModules } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const SECURE_JWT_KEY = 'rpm_customer_jwt';
const SECURE_USER_KEY = 'rpm_customer_session';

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

  if (process.env.EXPO_PUBLIC_API_BASE_URL) return process.env.EXPO_PUBLIC_API_BASE_URL;

  return 'http://192.168.1.40:8080';
}

const API_BASE_URL = resolveApiBaseUrl();

let customerJwt: string | null = null;

export function getCustomerJwt(): string | null {
  return customerJwt;
}

export function setCustomerJwt(token: string | null) {
  customerJwt = token;
  if (token) {
    SecureStore.setItemAsync(SECURE_JWT_KEY, token).catch(() => {});
  } else {
    SecureStore.deleteItemAsync(SECURE_JWT_KEY).catch(() => {});
  }
}

export async function saveSecureCustomerSession<T>(session: T, token?: string | null): Promise<void> {
  if (token) {
    customerJwt = token;
    await SecureStore.setItemAsync(SECURE_JWT_KEY, token).catch(() => {});
  }
  await SecureStore.setItemAsync(SECURE_USER_KEY, JSON.stringify(session)).catch(() => {});
}

export async function clearSecureCustomerSession(): Promise<void> {
  customerJwt = null;
  await SecureStore.deleteItemAsync(SECURE_JWT_KEY).catch(() => {});
  await SecureStore.deleteItemAsync(SECURE_USER_KEY).catch(() => {});
}

export async function restoreSecureCustomerSession<T>(): Promise<T | null> {
  try {
    const [storedToken, storedUser] = await Promise.all([
      SecureStore.getItemAsync(SECURE_JWT_KEY),
      SecureStore.getItemAsync(SECURE_USER_KEY),
    ]);
    if (!storedToken || !storedUser) return null;

    customerJwt = storedToken;
    // Verify JWT live with backend /api/v1/auth/me
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${storedToken}`,
      },
    });
    if (res.status === 401) {
      await clearSecureCustomerSession();
      return null;
    }
    return JSON.parse(storedUser) as T;
  } catch {
    // If offline at launch, still allow cached session with stored JWT
    try {
      const storedUser = await SecureStore.getItemAsync(SECURE_USER_KEY);
      return storedUser ? (JSON.parse(storedUser) as T) : null;
    } catch {
      return null;
    }
  }
}

export async function loginCustomerJwt(email: string, name: string, password?: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, ...(password !== undefined ? { password } : {}), role: 'CUSTOMER' }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.accessToken) {
      setCustomerJwt(data.accessToken);
      return data.accessToken as string;
    }
    return null;
  } catch {
    return null;
  }
}

export async function requestCustomerOtp(countryCode: string, mobileNumber: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ countryCode, mobileNumber }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as {
    sent: boolean;
    normalizedPhone: string;
    expiresInSeconds: number;
    devMode: boolean;
    message: string;
  };
}

export async function verifyCustomerOtp(payload: {
  countryCode: string;
  mobileNumber: string;
  otp: string;
  name?: string;
  locality?: string;
  city?: string;
  pincode?: string;
}) {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  if (data?.accessToken) {
    setCustomerJwt(data.accessToken);
  }
  return data as {
    verified: boolean;
    isNewCustomer: boolean;
    accessToken: string;
    tokenType: string;
    user: {
      id: string;
      code: string;
      name: string;
      email: string;
      phone: string;
      locality: string;
      city: string;
      pincode: string;
      phoneVerified: boolean;
      phoneVerifiedAt: string;
      role: string;
    };
  };
}

export async function compareExpertsApi(ids: string[]) {
  const qs = encodeURIComponent(ids.join(','));
  const res = await fetch(`${API_BASE_URL}/api/v1/public/providers/compare?ids=${qs}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(customerJwt ? { Authorization: `Bearer ${customerJwt}` } : {}),
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as {
    count: number;
    experts: Array<{
      id: string;
      code: string;
      name: string;
      initials: string;
      title: string;
      profilePhotoUrl: string | null;
      verified: boolean;
      category: string;
      expertiseArea: string;
      services: { id: string; name: string; price: number; durationMins: number }[];
      experienceYears: number | null;
      qualifications: string;
      rating: number | null;
      reviewsCount: number;
      startingPrice: number | null;
      maxPrice: number | null;
      deliveryModes: string[];
      serviceableLocalities: string[];
      nextAvailableSlot: string;
      bookingPolicy: string;
    }>;
  };
}

export async function getExpertSlotsApi(providerId: string, serviceId?: string, durationMins?: number) {
  const params = new URLSearchParams();
  if (serviceId) params.set('serviceId', serviceId);
  if (durationMins) params.set('durationMins', String(durationMins));
  const qs = params.toString();
  const res = await fetch(`${API_BASE_URL}/api/v1/providers/${providerId}/slots${qs ? `?${qs}` : ''}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(customerJwt ? { Authorization: `Bearer ${customerJwt}` } : {}),
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as {
    providerId: string;
    providerName: string;
    workingDays: string;
    hours: string;
    rescheduleCutoffHours: number;
    standardRescheduleFee: number;
    lateRescheduleFee: number;
    dates: Array<{
      date: string;
      blocked: boolean;
      slots: Array<{ time: string; available: boolean; booked: boolean }>;
    }>;
  };
}

export async function rescheduleBookingApi(
  bookingId: string,
  payload: { newDate: string; newTime: string; reschedulingFee?: number; reason?: string; actor?: string; timezone?: string }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${bookingId}/reschedule`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(customerJwt ? { Authorization: `Bearer ${customerJwt}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

export async function cancelBookingApi(
  bookingId: string,
  payload: { reason?: string; actor?: string; role?: string; lateCancellation?: boolean }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${bookingId}/cancel`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(customerJwt ? { Authorization: `Bearer ${customerJwt}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

export const customerApi = {
  baseUrl: API_BASE_URL,
  isLiveBackend: Boolean(API_BASE_URL),
  endpoints: {
    authLogin: '/api/v1/auth/login',
    authRegister: '/api/v1/auth/register',
    otpRequest: '/api/v1/auth/otp/request',
    otpVerify: '/api/v1/auth/otp/verify',
    state: '/api/v1/state',
    cities: '/api/v1/public/service-areas',
    categories: '/api/v1/public/categories',
    experts: '/api/v1/public/providers',
    services: '/api/v1/public/services',
    bookings: '/api/v1/bookings',
    reviews: '/api/v1/reviews',
    tickets: '/api/v1/tickets',
  },
};

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {},
  fallback?: () => T
): Promise<T> {
  if (!API_BASE_URL) {
    if (fallback) return fallback();
    throw new Error('Backend API not configured.');
  }
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(customerJwt ? { Authorization: `Bearer ${customerJwt}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

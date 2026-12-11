/**
 * Shared REST API Client for RPM DScheduling Customer App.
 * Connects to the single shared API (Java Spring Boot / local sync server on :8080)
 * using JWT Bearer authentication.
 */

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

const API_BASE_URL = resolveApiBaseUrl();

let customerJwt: string | null = null;

export function setCustomerJwt(token: string | null) {
  customerJwt = token;
}

export async function loginCustomerJwt(email: string, name: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, role: 'CUSTOMER' }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.accessToken) {
      customerJwt = data.accessToken;
      return customerJwt;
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
    customerJwt = data.accessToken;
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

export async function getExpertSlotsApi(providerId: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/providers/${providerId}/slots`, {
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
  payload: { newDate: string; newTime: string; reschedulingFee?: number; reason?: string; actor?: string }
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
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

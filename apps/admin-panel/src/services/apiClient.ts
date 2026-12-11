/**
 * Shared REST API Client for RPM DScheduling Admin Panel.
 * Connects to the single shared API (Java Spring Boot / local sync server on :8080)
 * using JWT Bearer authentication and Role-Based Access Control.
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080';
const JWT_KEY = 'rpm_admin_jwt';

export const apiConfig = {
  baseUrl: API_BASE_URL,
  isLiveBackend: Boolean(API_BASE_URL),
  endpoints: {
    health: '/api/v1/health',
    state: '/api/v1/state',
    login: '/api/v1/auth/login',
    providers: '/api/v1/providers',
    services: '/api/v1/services',
    bookings: '/api/v1/bookings',
    refunds: '/api/v1/refunds',
    payouts: '/api/v1/payouts',
    tickets: '/api/v1/tickets',
    auditLogs: '/api/v1/audit-logs',
  },
};

export async function loginAdminJwt(role: string, name = 'Kavya Sharma'): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `${role.toLowerCase().replace(/\s+/g, '.')}@rpmdscheduling.in`,
        role,
        name,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.accessToken) {
      localStorage.setItem(JWT_KEY, data.accessToken);
      return data.accessToken as string;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  fallback?: () => T
): Promise<T> {
  if (!API_BASE_URL) {
    if (fallback) return fallback();
    throw new Error('Backend API URL not configured.');
  }

  const token = localStorage.getItem(JWT_KEY);
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    throw new Error(`API Error ${res.status}: ${res.statusText}`);
  }
  return (await res.json()) as T;
}

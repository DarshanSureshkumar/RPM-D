/**
 * Shared REST API Client for RPM DScheduling Admin Panel.
 * Connects to the single shared API (Java Spring Boot / local sync server on :8080)
 * using JWT Bearer authentication and Role-Based Access Control.
 */

const dynamicHost =
  typeof window !== 'undefined' && window.location?.hostname
    ? window.location.hostname
    : 'localhost';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || `http://${dynamicHost}:8080`;
const JWT_KEY = 'rpm_admin_jwt';
const SESSION_KEY = 'rpm_admin_session';

export interface AdminSession {
  id: string;
  adminId: string;
  name: string;
  email: string;
  role: string;
  roleLabel: string;
}

export function getSavedAdminSession(): AdminSession | null {
  try {
    const token = localStorage.getItem(JWT_KEY);
    const raw = localStorage.getItem(SESSION_KEY);
    return token && raw ? (JSON.parse(raw) as AdminSession) : null;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  localStorage.removeItem(JWT_KEY);
  localStorage.removeItem(SESSION_KEY);
}

export async function authenticateAdminById(adminId: string, password: string): Promise<AdminSession> {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adminId: adminId.trim(), password, role: 'ADMIN' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.accessToken || !data?.user) {
    throw new Error(data?.error || 'Invalid Admin User ID or password.');
  }
  const session: AdminSession = {
    id: data.user.id,
    adminId: data.user.adminId,
    name: data.user.name,
    email: data.user.email,
    role: data.user.role,
    roleLabel: data.user.roleLabel || 'Super Admin',
  };
  localStorage.setItem(JWT_KEY, data.accessToken);
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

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

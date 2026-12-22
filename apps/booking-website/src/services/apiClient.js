/**
 * Shared REST API Client for RPM Booking Website.
 * Connects to the exact same shared backend (:8080/api/v1) used by
 * the Customer App, Expertise App, and Admin Panel — zero separate DB.
 */

const dynamicHost =
  typeof window !== 'undefined' && window.location?.hostname
    ? window.location.hostname
    : 'localhost';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${dynamicHost}:8080`;
const JWT_KEY = 'rpm_web_customer_jwt';
const USER_KEY = 'rpm_web_customer_user';

export function getSavedSession() {
  try {
    const token = localStorage.getItem(JWT_KEY);
    const raw = localStorage.getItem(USER_KEY);
    return token && raw ? { token, user: JSON.parse(raw) } : null;
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  localStorage.setItem(JWT_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(JWT_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function verifyStoredSession() {
  const saved = getSavedSession();
  if (!saved?.token) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${saved.token}`,
      },
    });
    if (res.status === 401) {
      clearSession();
      return null;
    }
    const data = await res.json().catch(() => ({}));
    if (data?.user) {
      const merged = { ...saved.user, ...data.user };
      saveSession(saved.token, merged);
      return merged;
    }
    return saved.user;
  } catch {
    return saved.user;
  }
}

export async function api(path, options = {}) {
  const token = localStorage.getItem(JWT_KEY);
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && !path.startsWith('/api/v1/auth/')) {
    clearSession();
  }
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

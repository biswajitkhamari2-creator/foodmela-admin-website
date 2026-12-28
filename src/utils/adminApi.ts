// ─── Admin backend API helper (SECURITY 2026-09-18) ─────────────────────────
// Admin-only endpoints (/api/admin/*, clear-delivered) require the admin
// apiToken minted via POST /api/auth/admin/token with the admin's Firebase
// ID token. The token is cached in sessionStorage for the tab session.
import { auth } from '../firebase';

// Production always calls same-origin /api (vercel.json rewrites it to the backend),
// so a leftover VITE_BACKEND_URL can't send the browser cross-origin into CORS.
const BACKEND_BASE: string = import.meta.env.PROD
  ? ''
  : (import.meta.env.VITE_BACKEND_URL as string | undefined)?.replace(/\/$/, '') ?? '';

let _cached: string | null = null;

async function mintAdminToken(): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    const idToken = await user.getIdToken();
    const res = await fetch(`${BACKEND_BASE}/api/auth/admin/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { apiToken?: string } | null;
    if (!data) return null;
    if (data.apiToken) {
      _cached = data.apiToken;
      try { sessionStorage.setItem('fm_admin_api_token', data.apiToken); } catch { /* ignore */ }
      return data.apiToken;
    }
  } catch { /* ignore */ }
  return null;
}

export function getAdminToken(): string | null {
  if (_cached) return _cached;
  try {
    _cached = sessionStorage.getItem('fm_admin_api_token');
  } catch { /* ignore */ }
  return _cached;
}

/** Direct Firebase ID token fallback — the backend accepts it on admin
 * endpoints via isAdminCaller. Used when the apiToken mint fails (e.g.
 * localStorage-bypass login where auth.currentUser may still exist). */
async function directIdToken(): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch { return null; }
}

/** Fetch with the admin apiToken attached; mints on first use. */
export async function adminFetch(path: string, init?: RequestInit): Promise<Response> {
  let token = getAdminToken();
  if (!token) token = (await mintAdminToken()) ?? (await directIdToken());
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  let res = await fetch(`${BACKEND_BASE}${path}`, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    // Token stale — mint fresh once and retry, else raw Firebase ID token.
    _cached = null;
    try { sessionStorage.removeItem('fm_admin_api_token'); } catch { /* ignore */ }
    token = (await mintAdminToken()) ?? (await directIdToken());
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      res = await fetch(`${BACKEND_BASE}${path}`, { ...init, headers });
    }
  }
  return res;
}

export function clearAdminToken() {
  _cached = null;
  try { sessionStorage.removeItem('fm_admin_api_token'); } catch { /* ignore */ }
}

export { BACKEND_BASE };

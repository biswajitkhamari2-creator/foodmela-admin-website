// The FoodMela backend (Cloudflare Worker). The browser calls same-origin /api;
// vercel.json (and the Vite dev proxy) forward it to the Worker.

const KEY = 'fm_admin_token';
export const SIGNED_OUT = 'fm-signed-out';

export const token = {
  get: () => localStorage.getItem(KEY),
  set: (t: string) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const t = token.get();
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== '/api/admin/login') {
    token.clear();
    window.dispatchEvent(new Event(SIGNED_OUT));
  }
  if (!res.ok || data === null) throw new Error(data?.error || `The server did not answer (${res.status})`);
  return data as T;
}

export interface Admin { email: string; name: string; role: string }

export interface Order {
  id: string;
  at: string;
  status: string;
  note: string;
  data: {
    kind?: string;
    items?: string[];
    amount: number;
    payment?: string;
    customer?: string;
    address?: string;
    instructions?: string;
    partner?: string;
  };
}

export interface Summary {
  ordersToday: number;
  revenueToday: number;
  customers: number;
  attention: {
    outOfStock: number;
    openGrievances: number;
    refundsWaiting: number;
    medicineRequests: number;
    restaurantsClosed: number;
    supportOpen: number;
  };
}

/** The panel that already runs every admin job, for pages not moved here yet. */
export const CURRENT_PANEL = 'https://sabkuch.sabkuch-backend.workers.dev/admin/';

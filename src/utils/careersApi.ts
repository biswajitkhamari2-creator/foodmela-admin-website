// Recruitment admin API client. Calls the FoodMela backend (/api/careers/admin/*).
// Authorization is the admin's Firebase ID token, which the backend verifies with isAdminCaller.
import { auth } from '../firebase';

export const CAREERS_ADMIN_BASE = ((import.meta.env.VITE_CAREERS_API as string | undefined) || 'https://foodmela.online').replace(/\/$/, '');

export const APPLICATION_STATUSES = ['New', 'Under Review', 'Shortlisted', 'Interview Scheduled', 'Accepted', 'Rejected'] as const;

export const EMPLOYMENT_OPTIONS = [
  { value: 'full_time', label: 'Full-time' },
  { value: 'part_time', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
] as const;

export interface JobRow {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  salary: string;
  description: string;
  requirements: string;
  deadline: string;
  isActive: boolean;
  isOpen: boolean;
  applications: number;
  createdAt: string;
}

export interface ApplicationRow {
  id: string;
  applicationId: string;
  jobId: string;
  jobTitle: string;
  fullName: string;
  mobile: string;
  email: string;
  currentLocation: string;
  qualification: string;
  experience: string;
  coverLetter: string;
  resume: { name: string; size: number } | null;
  status: string;
  notes: { text: string; at: string; by: string }[];
  history: { status: string; at: string; by: string }[];
  createdAt: string;
  updatedAt: string;
}

async function authHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in again to continue');
  return { Authorization: `Bearer ${await user.getIdToken()}` };
}

/** JSON request. Throws an Error with the server's message when the request fails. */
export async function careersRequest<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(CAREERS_ADMIN_BASE + path, {
      method: init.method || 'GET',
      headers: { ...(await authHeader()), ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection.');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

/** Opens a CV in a new tab (inline) or downloads it. Uses the admin token, so it cannot be a plain link. */
export async function openResume(applicationId: string, mode: 'open' | 'download', fileName: string): Promise<void> {
  const res = await fetch(`${CAREERS_ADMIN_BASE}/api/careers/admin/applications/${encodeURIComponent(applicationId)}/resume${mode === 'open' ? '?inline=1' : ''}`, {
    headers: await authHeader(),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || 'Could not open the resume');
  }
  const url = URL.createObjectURL(await res.blob());
  if (mode === 'open') {
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'resume';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatSize(n: number): string {
  if (!n) return '';
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog, EmptyState, Toast } from '../components/UI';
import {
  APPLICATION_STATUSES, ApplicationRow, JobRow, careersRequest, formatDate, formatSize, openResume,
} from '../utils/careersApi';

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  'New': { bg: '#EFF6FF', color: '#2563EB' },
  'Under Review': { bg: '#FFFBEB', color: '#B45309' },
  'Shortlisted': { bg: '#F5F3FF', color: '#7C3AED' },
  'Interview Scheduled': { bg: '#ECFEFF', color: '#0E7490' },
  'Accepted': { bg: '#ECFDF5', color: '#059669' },
  'Rejected': { bg: '#FEF2F2', color: '#DC2626' },
};

export default function RecruitmentApplications() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const jobId = params.get('jobId') || '';
  const status = params.get('status') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';

  const [rows, setRows] = useState<ApplicationRow[] | null>(null);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openRow, setOpenRow] = useState<ApplicationRow | null>(null);
  const [deleting, setDeleting] = useState<ApplicationRow | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const notify = (message: string, type: 'success' | 'error' = 'success') => setToast({ message, type });

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const load = () => {
    setError(null);
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (jobId) qs.set('jobId', jobId);
    if (status) qs.set('status', status);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    careersRequest<{ applications: ApplicationRow[] }>(`/api/careers/admin/applications?${qs.toString()}`)
      .then((d) => setRows(d.applications))
      .catch((e: Error) => setError(e.message));
  };

  // Search runs as the admin types, after a short pause.
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, jobId, status, from, to]);

  useEffect(() => {
    careersRequest<{ jobs: JobRow[] }>('/api/careers/admin/jobs').then((d) => setJobs(d.jobs)).catch(() => setJobs([]));
  }, []);

  const jobTitle = useMemo(() => jobs.find((j) => j.id === jobId)?.title, [jobs, jobId]);

  const changeStatus = async (row: ApplicationRow, next: string) => {
    if (next === row.status) return;
    try {
      await careersRequest(`/api/careers/admin/applications/${row.id}`, { method: 'PATCH', body: { status: next } });
      notify(`${row.applicationId}: ${next}`);
      load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await careersRequest(`/api/careers/admin/applications/${deleting.id}`, { method: 'DELETE' });
      notify('Application deleted');
      setDeleting(null);
      load();
    } catch (e) {
      notify((e as Error).message, 'error');
      setDeleting(null);
    }
  };

  const resume = async (row: ApplicationRow, mode: 'open' | 'download') => {
    try {
      await openResume(row.id, mode, row.resume?.name || 'resume');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <div className="page-enter space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Job Applications</h1>
        <p className="text-sm text-slate-500">
          {jobTitle ? `Applications for ${jobTitle}` : 'All applications received from the Careers page.'}
        </p>
      </div>

      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input className="input" placeholder="Search name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={jobId} onChange={(e) => setFilter('jobId', e.target.value)}>
          <option value="">All positions</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
        <select className="input" value={status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input className="input" type="date" aria-label="Applied from" value={from} onChange={(e) => setFilter('from', e.target.value)} />
        <input className="input" type="date" aria-label="Applied to" value={to} onChange={(e) => setFilter('to', e.target.value)} />
      </div>

      {error && <div className="card p-4 text-sm text-red-600">{error} <button className="underline" onClick={load}>Try again</button></div>}
      {!error && rows === null && <div className="card p-6 text-sm text-slate-500">Loading applications…</div>}

      {rows && rows.length === 0 && (
        <EmptyState icon="📄" title="No applications found" subtitle="Applications from the website appear here as soon as they are submitted." />
      )}

      {rows && rows.length > 0 && (
        <div className="table-wrap card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="p-3">Application ID</th>
                <th className="p-3">Applicant</th>
                <th className="p-3">Mobile</th>
                <th className="p-3">Email</th>
                <th className="p-3">Position</th>
                <th className="p-3">Applied on</th>
                <th className="p-3">Resume</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="p-3 font-mono text-xs">{r.applicationId}</td>
                  <td className="p-3 font-semibold">{r.fullName}</td>
                  <td className="p-3">{r.mobile}</td>
                  <td className="p-3">{r.email}</td>
                  <td className="p-3">{r.jobTitle || '—'}</td>
                  <td className="p-3 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                  <td className="p-3 whitespace-nowrap">
                    {r.resume ? (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => resume(r, 'open')}>Open</button>{' '}
                        <button className="btn btn-ghost btn-sm" onClick={() => resume(r, 'download')}>Download</button>
                        <div className="text-xs text-slate-500">{formatSize(r.resume.size)}</div>
                      </>
                    ) : '—'}
                  </td>
                  <td className="p-3">
                    <select
                      className="rounded-lg border px-2 py-1 text-xs font-semibold"
                      value={r.status}
                      onChange={(e) => changeStatus(r, e.target.value)}
                      style={{ background: STATUS_STYLE[r.status]?.bg, color: STATUS_STYLE[r.status]?.color }}
                      aria-label={`Status for ${r.applicationId}`}
                    >
                      {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setOpenRow(r)}>View</button>{' '}
                    <button className="btn btn-danger btn-sm" onClick={() => setDeleting(r)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openRow && (
        <ApplicantModal
          row={openRow}
          onClose={() => setOpenRow(null)}
          onChanged={() => { load(); }}
          onResume={(mode) => resume(openRow, mode)}
          onStatus={(s) => changeStatus(openRow, s)}
          notify={notify}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete this application?"
        message={`${deleting?.fullName} (${deleting?.applicationId}) and the uploaded CV will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete permanently"
        confirmColor="#DC2626"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}

function ApplicantModal({ row, onClose, onChanged, onResume, onStatus, notify }: {
  row: ApplicationRow;
  onClose: () => void;
  onChanged: () => void;
  onResume: (mode: 'open' | 'download') => void;
  onStatus: (status: string) => void;
  notify: (message: string, type?: 'success' | 'error') => void;
}) {
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState(row.notes);
  const [history, setHistory] = useState(row.history);
  const [status, setStatus] = useState(row.status);
  const [saving, setSaving] = useState(false);

  const addNote = async () => {
    if (!note.trim()) return;
    setSaving(true);
    try {
      const res = await careersRequest<{ notes: ApplicationRow['notes'] }>(`/api/careers/admin/applications/${row.id}/notes`, {
        method: 'POST', body: { note: note.trim() },
      });
      setNotes(res.notes);
      setNote('');
      notify('Note saved');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = (next: string) => {
    setStatus(next);
    setHistory((h) => [...h, { status: next, at: new Date().toISOString(), by: 'admin' }]);
    onStatus(next);
  };

  const Field = ({ label, value }: { label: string; value: string }) => (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="whitespace-pre-line text-sm">{value || '—'}</p>
    </div>
  );

  return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className="modal-box max-h-[92vh] w-full max-w-3xl overflow-y-auto">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-slate-500">{row.applicationId}</p>
            <h2 className="text-xl font-bold">{row.fullName}</h2>
            <p className="text-sm text-slate-500">Applied for {row.jobTitle || 'a position'} on {formatDate(row.createdAt)}</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mobile" value={row.mobile} />
          <Field label="Email" value={row.email} />
          <Field label="Current location" value={row.currentLocation} />
          <Field label="Educational qualification" value={row.qualification} />
          <div className="sm:col-span-2"><Field label="Work experience" value={row.experience} /></div>
          <div className="sm:col-span-2"><Field label="Cover letter" value={row.coverLetter} /></div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resume</p>
            <p className="text-sm">{row.resume ? `${row.resume.name} · ${formatSize(row.resume.size)}` : 'No file'}</p>
          </div>
          {row.resume && (
            <div className="ml-auto flex gap-2">
              <button className="btn btn-ghost btn-sm" onClick={() => onResume('open')}>Open in new tab</button>
              <button className="btn btn-primary btn-sm" onClick={() => onResume('download')}>Download CV</button>
            </div>
          )}
        </div>

        <div className="mt-5">
          <label className="text-sm font-semibold">
            Application status
            <select className="input mt-1 w-full sm:w-64" value={status} onChange={(e) => changeStatus(e.target.value)}>
              {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section>
            <h3 className="mb-2 font-bold">Internal notes</h3>
            <p className="mb-2 text-xs text-slate-500">Visible to admins only. Applicants never see these.</p>
            <textarea className="input w-full" rows={3} maxLength={1000} placeholder="Write a note…" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="mt-2 flex justify-end">
              <button className="btn btn-primary btn-sm" onClick={addNote} disabled={saving || !note.trim()}>Add note</button>
            </div>
            <ul className="mt-3 space-y-2">
              {notes.length === 0 && <li className="text-sm text-slate-500">No notes yet.</li>}
              {[...notes].reverse().map((n, i) => (
                <li key={i} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                  <p className="whitespace-pre-line">{n.text}</p>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(n.at)}</p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 font-bold">Status history</h3>
            <ol className="space-y-2">
              {history.length === 0 && <li className="text-sm text-slate-500">No changes yet.</li>}
              {[...history].reverse().map((h, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm">
                  <span className="font-semibold">{h.status}</span>
                  <span className="text-right text-xs text-slate-500">{formatDate(h.at)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

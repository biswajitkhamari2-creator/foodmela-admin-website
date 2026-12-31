import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog, EmptyState, Toast } from '../components/UI';
import { EMPLOYMENT_OPTIONS, JobRow, careersRequest } from '../utils/careersApi';

interface JobForm {
  title: string;
  department: string;
  location: string;
  employment_type: string;
  salary: string;
  deadline: string;
  description: string;
  requirements: string;
  is_active: boolean;
}

const EMPTY_FORM: JobForm = {
  title: '', department: '', location: '', employment_type: 'full_time', salary: '', deadline: '',
  description: '', requirements: '', is_active: true,
};

const SUGGESTED_TITLES = [
  'Delivery Partner', 'Customer Support Executive', 'Store Manager', 'Operations Manager',
  'Sales Executive', 'Marketing Executive', 'Software Developer', 'Warehouse Staff', 'Other Positions',
];

export default function RecruitmentJobs() {
  const [jobs, setJobs] = useState<JobRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<JobRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<JobRow | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const load = () => {
    setError(null);
    careersRequest<{ jobs: JobRow[] }>('/api/careers/admin/jobs')
      .then((d) => setJobs(d.jobs))
      .catch((e: Error) => setError(e.message));
  };
  useEffect(load, []);

  const notify = (message: string, type: 'success' | 'error' = 'success') => setToast({ message, type });

  const toggleActive = async (job: JobRow) => {
    try {
      await careersRequest(`/api/careers/admin/jobs/${job.id}`, { method: 'PATCH', body: { is_active: !job.isActive } });
      notify(job.isActive ? 'Position hidden from the website' : 'Position is live on the website');
      load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await careersRequest(`/api/careers/admin/jobs/${deleting.id}`, { method: 'DELETE' });
      notify('Position deleted');
      setDeleting(null);
      load();
    } catch (e) {
      notify((e as Error).message, 'error');
      setDeleting(null);
    }
  };

  return (
    <div className="page-enter space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Job Positions</h1>
          <p className="text-sm text-slate-500">Vacancies shown on the Careers page. Only active, open positions are visible to visitors.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>+ Add position</button>
      </div>

      {error && <div className="card p-4 text-sm text-red-600">{error} <button className="underline" onClick={load}>Try again</button></div>}

      {!error && jobs === null && <div className="card p-6 text-sm text-slate-500">Loading positions…</div>}

      {jobs && jobs.length === 0 && (
        <EmptyState icon="💼" title="No positions yet" subtitle="Add your first vacancy. It appears on the website once it is active." />
      )}

      {jobs && jobs.length > 0 && (
        <div className="table-wrap card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="p-3">Title</th>
                <th className="p-3">Department</th>
                <th className="p-3">Location</th>
                <th className="p-3">Type</th>
                <th className="p-3">Salary</th>
                <th className="p-3">Deadline</th>
                <th className="p-3">Applications</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="p-3 font-semibold">{j.title}</td>
                  <td className="p-3">{j.department || '—'}</td>
                  <td className="p-3">{j.location || '—'}</td>
                  <td className="p-3">{EMPLOYMENT_OPTIONS.find((o) => o.value === j.employmentType)?.label ?? j.employmentType}</td>
                  <td className="p-3">{j.salary || '—'}</td>
                  <td className="p-3">{j.deadline || 'No deadline'}</td>
                  <td className="p-3">
                    <Link className="font-semibold text-emerald-700 underline" to={`/recruitment/applications?jobId=${j.id}`}>{j.applications}</Link>
                  </td>
                  <td className="p-3">
                    <button className="chip" onClick={() => toggleActive(j)} title="Switch active / inactive">
                      {j.isActive ? (j.isOpen ? 'Active' : 'Active · closed') : 'Inactive'}
                    </button>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(j)}>Edit</button>{' '}
                    <button className="btn btn-danger btn-sm" onClick={() => setDeleting(j)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <JobModal
          job={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => { setEditing(null); notify(msg); load(); }}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete this position?"
        message={`"${deleting?.title}" will be removed. Positions with applications cannot be deleted; deactivate those instead.`}
        confirmLabel="Delete"
        confirmColor="#DC2626"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}

function JobModal({ job, onClose, onSaved, onError }: {
  job: JobRow | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [form, setForm] = useState<JobForm>(job ? {
    title: job.title, department: job.department, location: job.location, employment_type: job.employmentType,
    salary: job.salary, deadline: job.deadline, description: job.description, requirements: job.requirements,
    is_active: job.isActive,
  } : EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof JobForm>(k: K, v: JobForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = 'Enter a job title';
    if (!form.description.trim()) e.description = 'Enter a job description';
    if (form.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(form.deadline)) e.deadline = 'Pick a date';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      if (job) {
        await careersRequest(`/api/careers/admin/jobs/${job.id}`, { method: 'PATCH', body: form });
        onSaved('Position updated');
      } else {
        await careersRequest('/api/careers/admin/jobs', { method: 'POST', body: form });
        onSaved('Position added');
      }
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: keyof JobForm, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm font-semibold">
      {label}
      <input className="input mt-1 w-full" {...props} value={String(form[key])} onChange={(e) => set(key, e.target.value as never)} />
      {errors[key] && <span className="mt-1 block text-xs text-red-600">{errors[key]}</span>}
    </label>
  );

  return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className="modal-box max-h-[92vh] w-full max-w-2xl overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{job ? 'Edit position' : 'Add position'}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            {field('Job title *', 'title', { list: 'job-title-suggestions', maxLength: 120 })}
            <datalist id="job-title-suggestions">{SUGGESTED_TITLES.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          {field('Department', 'department', { maxLength: 80 })}
          {field('Location', 'location', { maxLength: 120 })}
          <label className="block text-sm font-semibold">
            Employment type
            <select className="input mt-1 w-full" value={form.employment_type} onChange={(e) => set('employment_type', e.target.value)}>
              {EMPLOYMENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          {field('Salary (optional)', 'salary', { maxLength: 80, placeholder: 'e.g. ₹15,000 - ₹20,000' })}
          {field('Application deadline', 'deadline', { type: 'date' })}
          <label className="block text-sm font-semibold sm:col-span-2">
            Job description *
            <textarea className="input mt-1 w-full" rows={4} maxLength={4000} value={form.description} onChange={(e) => set('description', e.target.value)} />
            {errors.description && <span className="mt-1 block text-xs text-red-600">{errors.description}</span>}
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Required qualifications (one per line)
            <textarea className="input mt-1 w-full" rows={4} maxLength={4000} value={form.requirements} onChange={(e) => set('requirements', e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
            <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />
            Active (visible on the Careers page)
          </label>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}

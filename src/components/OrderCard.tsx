import { useState } from 'react';
import { api, type Order } from '../api';

export const NEXT: Record<string, [string, string]> = {
  Placed: ['Preparing', 'Accept order'],
  Preparing: ['Out for delivery', 'Send out for delivery'],
  'Out for delivery': ['Delivered', 'Mark delivered'],
};

export const rupees = (n: number) => `₹${(n || 0).toLocaleString('en-IN')}`;
export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });

export default function OrderCard({ order, statuses, isNew, onChanged }: {
  order: Order; statuses: string[]; isNew: boolean; onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const d = order.data;
  const phone = /(\d{10})\s*$/.exec(d.customer || '')?.[1];
  const next = NEXT[order.status];

  const change = async (body: { status?: string; partner?: string; note?: string }) => {
    if (body.status === 'Delivered' && !confirm(`Mark ${order.id} as delivered? This cannot be undone.`)) return;
    if (body.status === 'Cancelled' && !confirm(`Cancel ${order.id}? The customer is told. This cannot be undone.`)) return;
    setBusy(true);
    setError('');
    try {
      await api('PATCH', `/api/admin/records/orders/${order.id}`, body);
    } catch (e) {
      setError((e as Error).message);
    }
    await onChanged();
    setBusy(false);
  };

  return (
    <article className={`pm-order pm-s-${order.status.split(' ')[0].toLowerCase()} ${isNew ? 'pm-order--new' : ''}`}>
      <header>
        <b>{order.id}</b>
        <span className="pm-chip">{order.status}</span>
      </header>
      <p className="pm-items">{(d.items || []).join(', ')}</p>
      <p className="pm-muted">
        {d.customer} {phone && <a href={`tel:${phone}`}>Call</a>}
      </p>
      <header>
        <b>{rupees(d.amount)} <span className="pm-muted">· {d.payment}</span></b>
        <span className="pm-muted">{when(order.at)}</span>
      </header>
      {(d.partner || order.note) && (
        <p className="pm-muted">{[d.partner && `Partner: ${d.partner}`, order.note && `Note: ${order.note}`].filter(Boolean).join(' · ')}</p>
      )}
      {next && <button className="pm-btn pm-btn--go" disabled={busy} onClick={() => change({ status: next[0] })}>{next[1]}</button>}
      <button className="pm-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Address, status, partner, note'}</button>
      {open && (
        <div className="pm-more">
          <p>{[d.address, d.instructions].filter(Boolean).join(' · ')}</p>
          <label>Status
            <select value={order.status} disabled={busy} onChange={(e) => change({ status: e.target.value })}>
              {[...new Set([order.status, ...statuses])].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Delivery partner
            <input defaultValue={d.partner} disabled={busy} maxLength={60}
              onBlur={(e) => e.target.value !== (d.partner || '') && change({ partner: e.target.value })} />
          </label>
          <label>Note for the customer
            <input defaultValue={order.note} disabled={busy} maxLength={1000}
              onBlur={(e) => e.target.value !== order.note && change({ note: e.target.value })} />
          </label>
        </div>
      )}
      {error && <p className="pm-error">{error}</p>}
    </article>
  );
}

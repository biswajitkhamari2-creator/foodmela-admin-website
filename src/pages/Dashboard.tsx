import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, CURRENT_PANEL, type Order, type Summary } from '../api';
import OrderCard, { NEXT, rupees } from '../components/OrderCard';
import { useOrders } from '../hooks/useOrders';

/** Counts from the last shown number to the new one. */
function useCountUp(target: number) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = target; setValue(target); return; }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / 900));
      const v = Math.round(begin + (target - begin) * (1 - (1 - t) ** 3));
      from.current = v;
      setValue(v);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

function Stat({ label, value, money, hint, tone, i }: { label: string; value: number; money?: boolean; hint: string; tone: string; i: number }) {
  const shown = useCountUp(value);
  return (
    <div className={`pm-stat pm-stat--${tone}`} style={{ animationDelay: `${i * 80}ms` }}>
      <span>{label}</span>
      <strong>{money ? rupees(shown) : shown.toLocaleString('en-IN')}</strong>
      <small>{hint}</small>
    </div>
  );
}

const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Sales and order count for each of the last 7 days (India time), from the order list. */
function week(orders: Order[]) {
  return [...Array(7)].map((_, i) => {
    const date = new Date(Date.now() - (6 - i) * 86400000);
    const of = orders.filter((o) => o.status !== 'Cancelled' && day(new Date(o.at)) === day(date));
    return {
      label: date.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' }),
      count: of.length,
      sales: of.reduce((t, o) => t + (o.data.amount || 0), 0),
    };
  });
}

export default function Dashboard() {
  const { orders, statuses, error, fresh, reload } = useOrders();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [problem, setProblem] = useState('');

  // The summary is asked again whenever the order list is.
  useEffect(() => {
    api<Summary>('GET', '/api/admin/summary')
      .then((s) => { setSummary(s); setProblem(''); })
      .catch((e: Error) => setProblem(e.message));
  }, [orders]);

  if (!summary || !orders) return <div className="pm-empty">{problem || error || 'Loading…'}</div>;

  const active = orders.filter((o) => o.status in NEXT);
  const days = week(orders);
  const top = Math.max(1, ...days.map((d) => d.sales));
  const a = summary.attention;
  const attention: [string, number][] = [
    ['Grievances open', a.openGrievances], ['Refunds waiting', a.refundsWaiting], ['Medicine requests', a.medicineRequests],
    ['Items out of stock', a.outOfStock], ['Restaurants closed or busy', a.restaurantsClosed], ['Support chats open', a.supportOpen],
  ];
  const hour = new Date().getHours();

  return (
    <div className="pm">
      <section className="pm-hero">
        <div>
          <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h2>{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}</h2>
        </div>
        <Link to="/orders" className="pm-live">
          <i />
          <b>{active.length}</b> {active.length === 1 ? 'order' : 'orders'} to handle
        </Link>
      </section>

      {(error || problem) && <p className="pm-error">{error || problem}</p>}

      <section className="pm-stats">
        <Stat i={0} tone="orange" label="Sales today" value={summary.revenueToday} money hint="Without cancelled orders" />
        <Stat i={1} tone="violet" label="Orders today" value={summary.ordersToday} hint="Since midnight" />
        <Stat i={2} tone="green" label="To handle now" value={active.length} hint="New, cooking and on the way" />
        <Stat i={3} tone="blue" label="Customers" value={summary.customers} hint="All time" />
      </section>

      <section className="pm-split">
        <div className="pm-card">
          <h3>Sales, last 7 days</h3>
          <div className="pm-bars">
            {days.map((d, i) => (
              <div key={i} title={`${d.label}: ${rupees(d.sales)}, ${d.count} orders`}>
                <small>{d.sales ? rupees(d.sales) : ''}</small>
                <span><i style={{ height: `${Math.max(3, (d.sales / top) * 100)}%`, animationDelay: `${i * 70}ms` }} /></span>
                <b>{d.label}</b>
              </div>
            ))}
          </div>
        </div>
        <div className="pm-card">
          <h3>Needs attention</h3>
          {attention.map(([name, n]) => (
            <a key={name} className="pm-row" href={CURRENT_PANEL} target="_blank" rel="noreferrer">
              <span>{name}</span>
              <b className={n ? 'warn' : 'ok'}>{n}</b>
            </a>
          ))}
        </div>
      </section>

      <section className="pm-card">
        <h3>Orders to handle</h3>
        <div className="pm-orders">
          {active.map((o) => <OrderCard key={o.id} order={o} statuses={statuses} isNew={fresh.has(o.id)} onChanged={reload} />)}
        </div>
        {!active.length && <div className="pm-empty">Nothing waiting. New orders show here by themselves.</div>}
      </section>
    </div>
  );
}

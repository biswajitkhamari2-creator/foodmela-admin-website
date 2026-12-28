import { useState } from 'react';
import OrderCard from '../components/OrderCard';
import { useOrders } from '../hooks/useOrders';

const TABS: [string, string[] | null][] = [
  ['New', ['Placed']], ['Cooking', ['Preparing']], ['On the way', ['Out for delivery']],
  ['Done', ['Delivered', 'Cancelled']], ['All', null],
];

export default function Orders({ globalSearch = '' }: { globalSearch?: string }) {
  const { orders, statuses, error, fresh, reload } = useOrders();
  const [picked, setTab] = useState<number | null>(null);

  if (!orders) return <div className="pm-empty">{error || 'Loading orders…'}</div>;

  // Until a tab is picked, open the first of New, Cooking and On the way that has orders.
  const tab = picked ?? Math.max(0, TABS.slice(0, 3).findIndex(([, of]) => orders.some((o) => of!.includes(o.status))));
  const q = globalSearch.trim().toLowerCase();
  const inTab = (status: string) => !TABS[tab][1] || TABS[tab][1]!.includes(status);
  // A search looks through every order, whatever tab is open.
  const shown = orders.filter((o) => (q ? JSON.stringify(o).toLowerCase().includes(q) : inTab(o.status)));

  return (
    <div className="pm">
      <div className="pm-tabs">
        {TABS.map(([name, of], i) => (
          <button key={name} className={i === tab ? 'on' : ''} aria-pressed={i === tab} onClick={() => setTab(i)}>
            {name}
            {i < 3 && <span>{orders.filter((o) => of!.includes(o.status)).length}</span>}
          </button>
        ))}
      </div>
      {error && <p className="pm-error">{error}</p>}
      <div className="pm-orders">
        {shown.map((o) => <OrderCard key={o.id} order={o} statuses={statuses} isNew={fresh.has(o.id)} onChanged={reload} />)}
      </div>
      {!shown.length && <div className="pm-empty">{q ? 'Nothing matches' : 'No orders here'}</div>}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Order } from '../api';

const EVERY_MS = 15000;

/** The order list, asked again every 15 seconds. [fresh] holds orders that arrived while watching. */
export function useOrders() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: Order[]; statuses: string[] }>('GET', '/api/admin/records/orders');
      const came = known.current ? r.items.filter((o) => !known.current!.has(o.id)) : [];
      known.current = new Set(r.items.map((o) => o.id));
      if (came.length) setFresh((f) => new Set([...f, ...came.map((o) => o.id)]));
      setOrders(r.items);
      setStatuses(r.statuses);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, EVERY_MS);
    return () => clearInterval(t);
  }, [load]);

  return { orders, statuses, error, fresh, reload: load };
}

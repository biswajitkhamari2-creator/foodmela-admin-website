'use strict';
// Orders as cards with one button for the next step, also shown on the dashboard.
// Loaded after app.js and uses its helpers.

const NEXT_STEP = {
  Placed: ['Preparing', 'Accept order'],
  Preparing: ['Out for delivery', 'Send out for delivery'],
  'Out for delivery': ['Delivered', 'Mark delivered'],
};
const ORDER_FLOW = Object.keys(NEXT_STEP).concat('Delivered');
const ORDER_TABS = [['New', ['Placed']], ['Cooking', ['Preparing']], ['On way', ['Out for delivery']], ['Done', ['Delivered', 'Cancelled']], ['All', null]];
const ORDERS_EVERY_MS = 15000;

let orderTab = null; // The tab picked by hand, kept across pages.
const openOrders = new Set();

/** One order: everything the old table showed, plus one button for the next step. */
function orderCard(r, statuses, change, redraw) {
  const d = r.data || {};
  const phone = /(\d{10})\s*$/.exec(d.customer || '')?.[1];
  const next = NEXT_STEP[r.status];
  const open = openOrders.has(r.id);
  const card = h('div', { class: 'ocard' },
    h('div', { class: 'line' }, h('b', {}, r.id), statusBadge(r.status)),
    h('div', {}, (d.items || []).join(', ')),
    d.photos?.length ? h('div', { class: 'chips' }, d.photos.map((id) => picture(id, 'width:56px;height:56px;object-fit:cover'))) : null,
    h('div', { class: 'line muted' }, h('span', {}, [...new Set(String(d.customer || '').split(' '))].join(' ')), phone ? h('a', { href: 'tel:' + phone }, 'Call') : null),
    h('div', { class: 'line' }, h('b', {}, `${rupees(d.amount)} \u00b7 ${d.payment || ''}`), h('span', { class: 'muted' }, when(r.at))),
    h('div', { class: 'muted' }, [d.kind, d.partner && 'Partner: ' + d.partner, r.note && 'Note: ' + r.note].filter(Boolean).join(' \u00b7 ')),
    next && h('button', { class: 'btn p', type: 'button', onclick: (e) => change(r, { status: next[0] }, e.target) }, next[1]),
    h('button', { class: 'btn sm', type: 'button', 'aria-expanded': String(open), onclick: () => { if (open) openOrders.delete(r.id); else openOrders.add(r.id); redraw(); } }, open ? 'Hide' : 'Change status, partner, note'));
  if (!open) return card;

  const riders = [...new Set((SETTINGS.partners || []).filter((p) => p.name && p.on !== false).map((p) => p.name).concat(d.partner || []))].filter(Boolean);
  card.append(
    h('div', { class: 'muted' }, [d.address, d.instructions].filter(Boolean).join(' \u00b7 ')),
    h('select', { 'aria-label': 'Change status', onchange: (e) => change(r, { status: e.target.value }, e.target) }, statuses.map((s) => h('option', { value: s, selected: s === r.status }, s))),
    h('select', { 'aria-label': 'Delivery partner', onchange: (e) => change(r, { partner: e.target.value }, e.target) },
      h('option', { value: '' }, 'Not assigned'), riders.map((n) => h('option', { value: n, selected: n === d.partner }, n))),
    h('input', { type: 'text', value: r.note, placeholder: 'Note for the customer', 'aria-label': 'Note for the customer', onchange: (e) => change(r, { note: e.target.value }, e.target) }));
  return card;
}

/** The live list. [compact] is the dashboard's: only orders still to be finished. */
async function ordersView(compact) {
  let { items, statuses } = await api('GET', '/api/admin/records/orders');
  let filter = '';
  let status = '';
  const tabs = h('div', { class: 'tabs' });
  const list = h('div', { class: 'orders' });
  const heading = h('h2', {});
  const total = h('p', { class: 'sub' });
  const active = (r) => r.status in NEXT_STEP;

  const change = async (r, body, control) => {
    const sure = body.status === 'Delivered' ? `Mark ${r.id} as delivered? This cannot be undone.`
      : body.status === 'Cancelled' ? `Cancel ${r.id}? The customer is told. This cannot be undone.` : '';
    if (sure && !confirm(sure)) return draw();
    control.disabled = true;
    control.blur();
    try {
      await api('PATCH', '/api/admin/records/orders/' + r.id, body);
      toast(body.status ? `${r.id}: ${body.status}. The customer's app is updated` : 'partner' in body ? 'Delivery partner saved' : 'Note saved');
    } catch (e) { toast(e.message); }
    await load(true);
  };

  const draw = () => {
    const count = (of) => items.filter((r) => !of || of.includes(r.status)).length;
    if (compact) heading.textContent = `Orders to handle (${items.filter(active).length})`;
    const tab = orderTab ?? Math.max(0, ORDER_TABS.slice(0, 3).findIndex(([, s]) => count(s)));
    if (!compact) {
      total.textContent = `${items.length} in total. The app sends these in, and changing a status here shows in the customer's app.`;
      tabs.replaceChildren(...ORDER_TABS.map(([name, of], i) => h('button', { class: 'btn' + (i === tab ? ' on' : ''), type: 'button', 'aria-pressed': String(i === tab), onclick: () => { orderTab = i; draw(); } },
        i > 2 ? name : `${name} ${count(of)}`)));
    }
    // A search or a chosen status looks through every order, whatever tab is open.
    const inTab = (r) => !ORDER_TABS[tab][1] || ORDER_TABS[tab][1].includes(r.status);
    const shown = items.filter((r) => (compact ? active(r)
      : filter || status ? (!status || r.status === status) && (!filter || JSON.stringify(r).toLowerCase().includes(filter))
        : inTab(r)));
    list.replaceChildren(...shown.map((r) => orderCard(r, statuses, change, draw)));
    if (!shown.length) list.append(h('div', { class: 'empty' }, compact ? 'Nothing waiting. New orders show here by themselves.' : items.length ? 'Nothing matches' : 'Nothing has come in from the app yet'));
  };

  // [redraw] puts the list back even when nothing changed, after a save that failed.
  const load = async (redraw) => {
    try {
      const fresh = (await api('GET', '/api/admin/records/orders')).items;
      if (!redraw && JSON.stringify(fresh) === JSON.stringify(items)) return;
      const known = new Set(items.map((r) => r.id));
      const came = fresh.filter((r) => r.status === 'Placed' && !known.has(r.id));
      items = fresh;
      if (came.length) toast('New order ' + came.map((r) => r.id).join(', '));
    } catch (e) { toast(e.message); }
    draw();
  };

  draw();
  const box = compact
    ? h('div', { class: 'card' }, heading, list)
    : h('div', {}, total, tabs,
      h('div', { class: 'bar' },
        h('input', { type: 'text', class: 'grow', placeholder: 'Search order, name or phone', oninput: (e) => { filter = e.target.value.trim().toLowerCase(); draw(); } }),
        h('select', { 'aria-label': 'Filter by status', onchange: (e) => { status = e.target.value; draw(); } }, h('option', { value: '' }, 'All statuses'), statuses.map((s) => h('option', { value: s }, s))),
        h('button', { class: 'btn', type: 'button', onclick: () => route() }, 'Refresh')),
      list);
  // New orders appear without a reload. Not while someone is typing or choosing in the list.
  const timer = setInterval(() => {
    if (!box.isConnected) return clearInterval(timer);
    if (!document.hidden && !box.querySelector('input:focus, select:focus')) load();
  }, ORDERS_EVERY_MS);
  return box;
}

PAGES.orders.render = () => ordersView(false);

// The dashboard keeps all it had, with the orders still to be finished on top.
const dashboardBelow = PAGES.dashboard.render;
PAGES.dashboard.render = async () => {
  const page = await dashboardBelow();
  if (allowed('orders')) page.querySelector('.stats').after(await ordersView(true));
  return page;
};

'use strict';
// Rider sign-ups and withdrawals (Approvals), and rider controls.
// Loaded after app.js and uses its helpers.

const RIDER_STATUS = { 'Pending approval': ['Pending approval', 'a'], Approved: ['Approved', 'g'], Blocked: ['Blocked', 'r'] };
const WITHDRAW_STATUS = { 'Waiting for approval': ['Waiting for approval', 'a'], Approved: ['Approved', 'g'], Rejected: ['Rejected', 'r'] };

/** Photos need the sign-in header, so they are fetched and shown as a picture. */
async function riderPhoto(uploadId, alt) {
  const res = await fetch('/api/admin/uploads/' + encodeURIComponent(uploadId), { headers: { Authorization: 'Bearer ' + token.get() } });
  if (!res.ok) return h('div', { class: 'note-box' }, 'Picture not available');
  const url = URL.createObjectURL(await res.blob());
  return h('img', { src: url, alt, style: 'max-width:220px;border-radius:var(--radius);border:1px solid var(--line)' });
}

async function riderDetail(id, back) {
  const r = await api('GET', '/api/admin/riders/' + id);
  const act = async (body, msg) => {
    try { await api('POST', '/api/admin/riders/' + id, body); toast(msg); route(); } catch (e) { toast(e.message); }
  };
  const block = () => {
    const reason = prompt('Why is this rider blocked? The rider will read this.');
    if (reason) act({ action: 'block', reason }, 'Rider blocked');
  };
  const rates = () => {
    const pay = prompt('Pay per trip for services and rides (₹). Deliveries pay from the delivery fee (Fees and charges).', r.payPerTrip);
    if (pay === null) return;
    const inc = prompt('Incentive per trip (₹)', r.incentive);
    if (inc === null) return;
    act({ perTripRupees: Number(pay), incentiveRupees: Number(inc) }, 'Pay saved');
  };
  const pins = () => {
    const v = prompt('PIN codes this rider may take orders from (6 digits, separated by commas). Leave empty to use only the PIN the rider signed up with.', r.servicePincodes || '');
    if (v === null) return;
    act({ servicePincodes: v }, 'PIN codes saved');
  };
  const actions = h('div', { class: 'bar' },
    r.status !== 'Approved' && h('button', { class: 'btn', onclick: () => act({ action: 'approve' }, 'Rider approved') }, 'Approve'),
    r.status !== 'Blocked' && h('button', { class: 'btn danger', onclick: block }, 'Block'),
    r.status === 'Blocked' && h('button', { class: 'btn', onclick: () => act({ action: 'unblock' }, 'Rider unblocked') }, 'Unblock'),
    h('button', { class: 'btn', onclick: rates }, 'Set pay and incentive'),
    h('button', { class: 'btn', onclick: pins }, 'Set PIN codes'),
    h('button', { class: 'btn', onclick: back }, 'Back'));
  const docs = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'Document'), h('th', {}, 'Number (masked)'), h('th', {}, 'Uploaded'))),
    h('tbody', {}, r.documents.length ? r.documents.map((d) => h('tr', {}, h('td', {}, d.kind), h('td', {}, d.number), h('td', {}, when(d.at)))) : h('tr', {}, h('td', { colspan: 3, class: 'empty' }, 'No documents yet'))));
  const trips = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'Order'), h('th', {}, 'Restaurant'), h('th', {}, 'Status'), h('th', {}, 'Earned'), h('th', {}, 'Cash'), h('th', {}, 'When'))),
    h('tbody', {}, r.trips.length ? r.trips.map((t) => h('tr', {}, h('td', {}, t.id), h('td', {}, t.restaurant), h('td', {}, t.status), h('td', {}, rupees(t.earned)), h('td', {}, rupees(t.cash)), h('td', {}, when(t.at)))) : h('tr', {}, h('td', { colspan: 6, class: 'empty' }, 'No trips yet'))));
  // The full numbers are only on these pictures: the admin checks them and pays from them.
  const docPics = [];
  for (const d of r.documents) if (d.uploadId) docPics.push(h('div', {}, h('div', {}, `${d.kind} · ${when(d.at)}`), await riderPhoto(d.uploadId, d.kind)));
  const photos = h('div', { class: 'bar' },
    r.photoUpload ? h('div', {}, h('div', {}, 'Profile photo'), await riderPhoto(r.photoUpload, 'Profile photo')) : '',
    r.selfieUpload ? h('div', {}, h('div', {}, 'Last selfie check ' + when(r.selfieAt)), await riderPhoto(r.selfieUpload, 'Selfie')) : h('div', { class: 'note-box' }, 'No selfie check yet'));
  return h('div', {},
    card(`${r.name || 'Rider'} · ${r.id}`, `${r.phone} · ${r.vehicle} ${r.vehicleNumber} · signup pincode ${r.pincode} · allowed ${r.servicePincodes || 'signup PIN only'}`,
      h('div', { class: 'stats' }, statCard('Status', RIDER_STATUS[r.status]?.[0] || r.status), statCard('Accepted', r.accepted), statCard('Delivered', r.trips), statCard('Rejected', r.rejected), statCard('Earned', rupees(r.earned)), statCard('Available to withdraw', r.available)),
      r.blockReason && h('div', { class: 'note-box' }, 'Reason: ' + r.blockReason),
      actions),
    card('Documents', 'Numbers are masked. Only the last digits are kept.', docs),
    card('Document photos', 'Check these against the masked number. The bank passbook or cheque shows the full account number to pay from.', h('div', { class: 'bar' }, docPics.length ? docPics : h('div', { class: 'note-box' }, 'No document photos'))),
    card('Photos', null, photos),
    card('Trips', `${r.accepted} accepted, ${r.trips} delivered${r.acceptedCancelled ? `, ${r.acceptedCancelled} cancelled` : ''}`, h('div', { class: 'scroll' }, trips)),
    card('Rejected orders', 'Orders this rider turned down, and the reason given.', h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Order'), h('th', {}, 'Restaurant'), h('th', {}, 'Drop'), h('th', {}, 'Reason'), h('th', {}, 'When'))),
      h('tbody', {}, r.rejections.length ? r.rejections.map((x) => h('tr', {}, h('td', {}, x.orderId), h('td', {}, x.restaurant), h('td', {}, x.drop), h('td', {}, x.reason), h('td', {}, when(x.at)))) : h('tr', {}, h('td', { colspan: 5, class: 'empty' }, 'No rejected orders')))))),
    card('Withdrawals', null, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'Amount'), h('th', {}, 'Bank'), h('th', {}, 'Status'), h('th', {}, 'Note'), h('th', {}, 'When'))),
      h('tbody', {}, r.withdrawals.map((w) => h('tr', {}, h('td', {}, rupees(w.amount)), h('td', {}, w.bank), h('td', {}, w.status), h('td', {}, w.note), h('td', {}, when(w.at))))))));
}

async function ridersPage() {
  const { items, pending } = await api('GET', '/api/admin/riders');
  const open = (id) => {
    location.hash = 'riders';
    riderDetailOpen = id;
    route();
  };
  const tbody = h('tbody');
  const draw = (filter) => {
    tbody.textContent = '';
    const list = items.filter((r) => !filter || r.status === filter);
    for (const r of list) {
      const st = RIDER_STATUS[r.status] || [r.status, ''];
      tbody.append(h('tr', {}, h('td', {}, r.name || '—'), h('td', {}, r.phone), h('td', {}, `${r.vehicle} ${r.vehicleNumber}`), h('td', {}, r.pincode),
        h('td', {}, statusBadge(st[0])), h('td', {}, r.online ? 'Online' : 'Offline'), h('td', {}, r.trips), h('td', {}, rupees(r.earned)),
        h('td', {}, h('button', { class: 'btn', onclick: () => open(r.id) }, 'Open'))));
    }
    if (!list.length) tbody.append(h('tr', {}, h('td', { colspan: 9, class: 'empty' }, 'No riders here yet')));
  };
  const filter = h('select', { onchange: (e) => draw(e.target.value) }, h('option', { value: '' }, 'All riders'),
    Object.keys(RIDER_STATUS).map((s) => h('option', { value: s }, s)));
  draw('');
  return card('Delivery partners', `${pending} waiting for approval. A rider can go online only after you approve them.`,
    h('div', { class: 'bar' }, filter, h('span', { class: 'grow' }), h('button', { class: 'btn', onclick: () => route() }, 'Refresh')),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Name', 'Phone', 'Vehicle', 'Pincode', 'Status', 'Now', 'Trips', 'Earned', ''].map((t) => h('th', {}, t)))), tbody)));
}

let riderDetailOpen = null;

async function ridersPageOrDetail() {
  if (riderDetailOpen) {
    const id = riderDetailOpen;
    riderDetailOpen = null;
    return riderDetail(id, () => route());
  }
  return ridersPage();
}

async function riderWithdrawalsPage() {
  const { items, waiting } = await api('GET', '/api/admin/rider-withdrawals');
  const decide = async (w, action) => {
    let note = '';
    if (action === 'reject') {
      note = prompt('Why is this withdrawal rejected? The rider will read this.') || '';
      if (!note) return;
    } else if (!confirm(`Approve ${rupees(w.amount)} for ${w.rider}? Send it to the bank account shown, then this is done.`)) return;
    try {
      await api('POST', '/api/admin/rider-withdrawals/' + w.id, { action, note });
      toast(action === 'approve' ? 'Withdrawal approved' : 'Withdrawal rejected');
      route();
    } catch (e) { toast(e.message); }
  };
  const tbody = h('tbody');
  for (const w of items) {
    const st = WITHDRAW_STATUS[w.status] || [w.status, ''];
    const waitingNow = w.status === 'Waiting for approval';
    tbody.append(h('tr', {}, h('td', {}, w.rider || '—'), h('td', {}, w.phone), h('td', {}, rupees(w.amount)), h('td', {}, w.bank),
      h('td', {}, statusBadge(st[0])), h('td', {}, w.note), h('td', {}, when(w.at)),
      h('td', {}, waitingNow ? [h('button', { class: 'btn', onclick: () => decide(w, 'approve') }, 'Approve'), ' ', h('button', { class: 'btn danger', onclick: () => decide(w, 'reject') }, 'Reject')] : '')));
  }
  if (!items.length) tbody.append(h('tr', {}, h('td', { colspan: 8, class: 'empty' }, 'No withdrawal requests yet')));
  return card('Withdrawal requests', `${waiting} waiting. Money is paid to the rider only after you approve.`,
    h('div', { class: 'bar' }, h('span', { class: 'grow' }), h('button', { class: 'btn', onclick: () => route() }, 'Refresh')),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Rider', 'Phone', 'Amount', 'Bank', 'Status', 'Note', 'When', ''].map((t) => h('th', {}, t)))), tbody)));
}

/** Every rider's accepted and rejected orders, with the reason for each rejection. */
async function riderOrdersPage() {
  const { riders, rejections, accepted } = await api('GET', '/api/admin/rider-orders');
  const open = (id) => {
    location.hash = 'riders';
    riderDetailOpen = id;
    route();
  };
  const totalRejected = rejections.length;
  const summary = h('tbody');
  for (const r of riders) {
    summary.append(h('tr', {}, h('td', {}, r.name || '—'), h('td', {}, r.phone), h('td', {}, statusBadge((RIDER_STATUS[r.status] || [r.status])[0])),
      h('td', {}, r.accepted), h('td', {}, r.delivered), h('td', {}, r.cancelled), h('td', {}, r.rejected),
      h('td', {}, h('button', { class: 'btn', onclick: () => open(r.id) }, 'Open'))));
  }
  if (!riders.length) summary.append(h('tr', {}, h('td', { colspan: 8, class: 'empty' }, 'No riders yet')));

  const rejBody = h('tbody');
  for (const x of rejections) {
    rejBody.append(h('tr', {}, h('td', {}, x.orderId), h('td', {}, x.rider || '—'), h('td', {}, x.restaurant), h('td', {}, x.drop), h('td', {}, x.reason), h('td', {}, when(x.at))));
  }
  if (!rejections.length) rejBody.append(h('tr', {}, h('td', { colspan: 6, class: 'empty' }, 'No rejected orders')));

  const accBody = h('tbody');
  for (const x of accepted) {
    accBody.append(h('tr', {}, h('td', {}, x.orderId), h('td', {}, x.rider || '—'), h('td', {}, x.restaurant), h('td', {}, x.drop), h('td', {}, x.status), h('td', {}, when(x.at))));
  }
  if (!accepted.length) accBody.append(h('tr', {}, h('td', { colspan: 6, class: 'empty' }, 'No accepted orders yet')));

  return h('div', {},
    card('Rider orders', `${riders.length} riders. ${totalRejected} rejected offers so far.`,
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, ['Rider', 'Phone', 'Status', 'Accepted', 'Delivered', 'Cancelled', 'Rejected', ''].map((t) => h('th', {}, t)))), summary))),
    card('Rejected orders', 'Orders a rider turned down, and the reason given.',
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, ['Order', 'Rider', 'Restaurant', 'Drop', 'Reason', 'When'].map((t) => h('th', {}, t)))), rejBody))),
    card('Accepted orders', 'Latest orders taken by riders.',
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, ['Order', 'Rider', 'Restaurant', 'Drop', 'Status', 'When'].map((t) => h('th', {}, t)))), accBody))));
}

Object.assign(PAGES, {
  riders: { title: 'Delivery partners', group: 'Approvals', render: ridersPageOrDetail },
  riderOrders: { title: 'Rider orders', group: 'Approvals', area: 'riders', render: riderOrdersPage },
  riderWithdrawals: { title: 'Rider withdrawals', group: 'Approvals', render: riderWithdrawalsPage },
});

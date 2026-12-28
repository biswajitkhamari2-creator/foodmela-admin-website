'use strict';
// Refund requests (A106), Reject with a reason (A109) and Refund rules (A108).
// Loaded after app.js and uses its helpers.

const REFUND_STATUS = {
  requested: ['Requested', 'a'], under_review: ['Under review', 'v'], approved: ['Approved', 'g'],
  credited: ['Credited', 'g'], rejected: ['Rejected', 'r'],
};
const REFUND_TO = { wallet: 'FoodMela wallet', original: 'Original payment', bank: 'Bank account' };

const statCard = (label, value) => h('div', { class: 'stat' }, h('div', { class: 'l' }, label), h('div', { class: 'n' }, value));
const refundStats = (s) => h('div', { class: 'stats' },
  statCard('Waiting for approval', s.waiting), statCard('Auto approved', s.autoApproved),
  statCard('Customers stopped this month', s.stopped), statCard('Average review time', s.reviewMinutes + ' min'));

/** A109: a rejection always carries a reason the customer will read. */
function rejectDialog(r, reasons, template) {
  const d = h('dialog', {});
  const other = h('textarea', { rows: 2, placeholder: 'Write the reason', hidden: true, maxlength: 200 });
  const preview = h('div', { class: 'note-box' });
  const go = h('button', { class: 'btn danger', disabled: true }, 'Reject refund');
  let picked = '';
  const reason = () => (/^Other/.test(picked) ? other.value.trim() : picked);
  const update = () => {
    other.hidden = !/^Other/.test(picked);
    go.disabled = !reason();
    preview.textContent = reason()
      ? template.replace('{ref}', r.ref).replace('{reason}', reason().replace(/[.\s]+$/, ''))
      : 'Pick a reason to see the message.';
  };
  other.addEventListener('input', update);
  go.addEventListener('click', async () => {
    go.disabled = true;
    try {
      await api('POST', '/api/admin/refund-requests/' + r.id, { action: 'reject', reason: reason() });
      d.remove();
      toast('Rejected');
      route();
    } catch (e) { toast(e.message); update(); }
  });
  d.append(
    h('h2', {}, `Reject refund ${r.ref}?`),
    h('p', { class: 'sub' }, `${r.customer} • ${rupees(r.amount)} • ${r.problem} • Order ${r.orderId}`),
    h('b', {}, 'Reason (required)'),
    h('p', { class: 'sub' }, 'The customer sees this reason in the help chat.'),
    ...reasons.map((x) => h('label', { class: 'choice' },
      h('input', { type: 'radio', name: 'reason', onchange: () => { picked = x; update(); } }), x)),
    other,
    h('p', { class: 'sub' }, 'What they will see'),
    preview,
    h('div', { class: 'bar end' }, h('button', { class: 'btn', onclick: () => d.remove() }, 'Cancel'), go),
  );
  d.addEventListener('cancel', () => d.remove());
  document.body.append(d);
  update();
  d.showModal();
}

async function refundRequestsPage() {
  const data = await api('GET', '/api/admin/refund-requests');
  const late = (r) => !r.decidedAt && Date.now() - Date.parse(r.at) > data.remindAfterMinutes * 60000;
  const approve = async (r, btn) => {
    if (!confirm(`Approve ${rupees(r.amount)} for ${r.customer}? It is paid to the ${REFUND_TO[r.to]}.`)) return;
    btn.disabled = true;
    try {
      await api('POST', '/api/admin/refund-requests/' + r.id, { action: 'approve' });
      toast('Approved');
      route();
    } catch (e) { toast(e.message); btn.disabled = false; }
  };
  const rows = data.items.map((r) => {
    const open = r.status === 'requested' || r.status === 'under_review';
    return h('tr', {},
      h('td', {}, h('b', {}, r.ref), h('div', { class: 'sub' }, when(r.at)), late(r) && h('div', {}, h('span', { class: 'badge r' }, 'Waiting too long'))),
      h('td', {}, r.customer, h('div', { class: 'sub' }, 'Order ' + r.orderId)),
      h('td', { class: 'wrap' }, r.problem, h('div', { class: 'sub' }, r.items.join(', ')), r.photos > 0 && h('div', { class: 'sub' }, `${r.photos} photos`)),
      h('td', {}, h('b', {}, rupees(r.amount)), h('div', { class: 'sub' }, REFUND_TO[r.to])),
      h('td', { class: 'wrap' }, h('span', { class: 'badge ' + REFUND_STATUS[r.status][1] }, REFUND_STATUS[r.status][0]),
        r.auto && h('div', { class: 'sub' }, 'Approved automatically'),
        r.status === 'rejected' && h('div', { class: 'sub' }, r.note)),
      h('td', {}, open && h('div', { class: 'bar' },
        h('button', { class: 'btn sm', onclick: () => rejectDialog(r, data.rejectReasons, SETTINGS.refundRules.aiReplies.rejected) }, 'Reject'),
        h('button', { class: 'btn sm p', onclick: (e) => approve(r, e.target) }, 'Approve'))));
  });
  return h('div', {}, refundStats(data.stats),
    card('Refund requests', 'Nothing is paid until you approve it.',
      rows.length
        ? h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, ['Request', 'Customer', 'Problem', 'Amount', 'Status', ''].map((x) => h('th', {}, x)))),
          h('tbody', {}, rows)))
        : h('div', { class: 'empty' }, 'No refund requests yet')));
}

async function refundRulesPage() {
  const data = await api('GET', '/api/admin/refund-requests');
  return settingsPage(['refundRules'], (w, m) => {
    const R = w.refundRules;
    const changed = m('refundRules');
    const line = (title, note, ...controls) => h('div', { class: 'row' },
      h('div', {}, h('div', { class: 'k' }, title), note && h('div', { class: 'h' }, note)), h('div', { class: 'bar' }, ...controls));
    const input = (obj, key, type = 'number') => h('input', { type, min: 0, class: 'short', value: obj[key],
      oninput: (e) => { obj[key] = type === 'number' ? Number(e.target.value) : e.target.value; changed(); } });
    const flag = (obj, key) => tog(obj[key], (v) => { obj[key] = v; changed(); });
    // A limit that is switched off is saved as 0.
    const limitLine = (title, note, key) => {
      const box = input(R.limits, key);
      box.disabled = !R.limits[key];
      return line(title, note, box, tog(R.limits[key] > 0, (v) => {
        R.limits[key] = v ? data.defaults.limits[key] : 0;
        box.value = R.limits[key];
        box.disabled = !v;
        changed();
      }));
    };
    const reply = (title, key) => h('div', { class: 'reply' }, h('div', { class: 'k' }, title),
      h('textarea', { rows: 3, value: R.aiReplies[key], oninput: (e) => { R.aiReplies[key] = e.target.value; changed(); } }));
    const P = R.photoProof;
    const reasonToggle = (name) => line(name, null, tog(P.alwaysFor.includes(name), (v) => {
      P.alwaysFor = v ? [...P.alwaysFor, name] : P.alwaysFor.filter((x) => x !== name);
      changed();
    }));
    const auto = R.approval.autoApprove;
    return h('div', {},
      h('div', { class: 'bar end' }, h('button', { class: 'btn', onclick: async () => {
        if (!confirm('Put every refund rule back to its default and publish it now?')) return;
        try {
          await api('PUT', '/api/admin/settings/refundRules', { value: data.defaults, summary: 'Reset refund rules' });
          dirty = false;
          toast('Back to the default rules');
          route();
        } catch (e) { toast(e.message); }
      } }, 'Reset to default')),
      refundStats(data.stats),
      h('div', { class: 'grid2 refund-rules' },
        h('div', {},
          card('Limits for every customer', 'When a limit is reached, the assistant says so and offers an agent.',
            limitLine('Requests a day', 'Most refund requests in one day', 'requestsPerDay'),
            limitLine('Requests a week', null, 'requestsPerWeek'),
            limitLine('Requests a month', null, 'requestsPerMonth'),
            limitLine('Most per order (₹)', 'Over this, the chat goes to an agent', 'maxAmountPerOrder'),
            limitLine('Most a month (₹)', 'Money one customer can get back', 'maxTotalPerMonth'),
            limitLine('Delivered orders needed', 'New accounts go to an agent', 'minDeliveredOrders'),
            limitLine('Report within (hours)', 'Counted from delivery', 'reportWithinHours')),
          card('Approval', 'Who can say yes to a refund.',
            line('Every refund needs admin approval', 'Requests wait in Refund requests', flag(R.approval, 'everyRefundNeedsAdmin')),
            line('Auto-approve small refunds', 'Only when all the conditions below pass. Under (₹)', input(auto, 'onlyUnderAmount'), flag(auto, 'enabled')),
            line('Auto-approve wallet refunds only', null, flag(auto, 'onlyWalletRefunds')),
            line('Auto-approve only if past refunds are under', null, input(auto, 'onlyIfPastRefundsUnder')),
            line('Auto-approve Low risk customers only', 'No rejected refund before', flag(auto, 'onlyLowRiskCustomers')),
            line('Bank or card refunds need a Super admin', null, flag(R.approval, 'bankOrCardNeedsManager')),
            line('Reject needs a reason', 'The customer sees it', flag(R.approval, 'rejectNeedsReason'))),
          card('Timing', 'What the assistant tells the customer.',
            line('Admin reviews within', null, input(R.timing, 'adminReviewWithin', 'text')),
            line('Wallet credit time', null, input(R.timing, 'walletCreditTime', 'text')),
            line('Original payment time', null, input(R.timing, 'originalPaymentTime', 'text')),
            line('Remind admin after (minutes)', null, input(R.timing, 'remindAdminAfterMinutes')),
            line('Refund to original payment', 'Wallet is always offered', flag(R.payout, 'allowOriginalPayment')))),
        h('div', {},
          card('What the assistant says', 'Words in {brackets} are filled in for each customer.',
            reply('Request sent', 'requestReceived'), reply('Under review', 'underReview'), reply('Approved', 'approved'),
            reply('Rejected', 'rejected'), reply('Limit reached', 'limitReached'), reply('Over the amount', 'overAmount'),
            reply('Photo needed', 'needsPhoto'), reply('Too late', 'tooLate'), reply('Hand to an agent', 'talkToAgent')),
          card('Photo proof needed for', null,
            data.defaults.photoProof.alwaysFor.map(reasonToggle),
            line('Items missing over (₹)', null, input(P, 'itemsMissingOverAmount')),
            line('Every claim', null, flag(P, 'everyClaim'))))));
  });
}

Object.assign(PAGES, {
  refundRequests: { title: 'Refund requests', group: 'Support', render: refundRequestsPage },
  refundRules: { title: 'Refund rules', group: 'Support', render: refundRulesPage },
});

/** Returns and refunds, with a box to add a refund by hand. */
async function returnsPage() {
  const list = await recordsPage('returns');
  const order = h('input', { type: 'text', placeholder: 'Order number, e.g. FM4821' });
  const amount = h('input', { type: 'number', min: 1, step: 'any', placeholder: 'Amount in ₹' });
  const reason = h('input', { type: 'text', maxlength: 200, placeholder: 'Why this refund, e.g. Missing item' });
  const go = h('button', { class: 'btn' }, 'Add refund to wallet');
  go.addEventListener('click', async () => {
    go.disabled = true;
    try {
      const r = await api('POST', '/api/admin/refunds', { orderId: order.value.trim(), amount: Number(amount.value), reason: reason.value.trim() });
      toast(`Added ${rupees(r.amount)} to the wallet. Transaction ${r.walletTx}`);
      route();
    } catch (e) {
      toast(e.message);
      go.disabled = false;
    }
  });
  const add = card('Add a refund', 'The money goes straight to the wallet of the customer who paid for this order. The reason and the wallet transaction are kept with it.',
    h('div', { class: 'bar' }, order, amount, reason, go));
  return h('div', {}, add, list);
}

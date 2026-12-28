'use strict';
// FoodMela admin website. Plain JavaScript, no build step.
// Every value shown here comes from the server, and every Save goes back to it.

// ---------------------------------------------------------------- helpers
const $root = document.getElementById('root');
const token = { get: () => localStorage.getItem('sk_token'), set: (t) => localStorage.setItem('sk_token', t), clear: () => localStorage.removeItem('sk_token') };
let ME = null;
let SETTINGS = null;
let dirty = false;

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(9)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token.get() ? { Authorization: 'Bearer ' + token.get() } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && url !== '/api/admin/login') {
    token.clear();
    showLogin();
    throw new Error('Please sign in again');
  }
  if (!res.ok) throw new Error((data && data.error) || 'Something went wrong');
  return data;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  // A popover sits above an open dialog; a plain element would be hidden behind it.
  if (t.showPopover) {
    t.popover = 'manual';
    if (t.matches(':popover-open')) t.hidePopover();
    t.showPopover();
  }
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2600);
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const words = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const rupees = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

function tog(on, onChange) {
  const b = h('button', { class: 'tog' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(!!on) });
  b.addEventListener('click', () => {
    const now = !b.classList.contains('on');
    b.classList.toggle('on', now);
    b.setAttribute('aria-pressed', String(now));
    onChange(now);
  });
  return b;
}

// Friendly names and notes for setting keys.
const LABELS = {
  maintenanceAll: ['Whole app under maintenance', 'Shows the maintenance screen to everyone'],
  maintenanceFoodmela: ['Foodmela under maintenance', 'Only the Foodmela part is closed'],
  maintenanceTitle: ['Maintenance title'],
  maintenanceMessage: ['Maintenance message'],
  maintenanceBackBy: ['Back by', 'For example "Back by 11:00 AM today". Leave empty to hide'],
  acceptingOrders: ['Accepting orders', 'Turn off to stop new orders everywhere'],
  comeBackAt: ['Closed message', 'Shown while orders are off'],
  scheduledWhenClosed: ['Allow scheduled orders when closed'],
  restaurantClosedScreen: ['Show the restaurant closed screen'],
  latestVersion: ['Latest app version', 'Looks like 1.2.3'],
  minVersion: ['Lowest allowed version', 'Older versions must update when force update is on'],
  forceUpdate: ['Force update', 'Blocks versions older than the lowest allowed version'],
  updatePrompt: ['Show the update prompt', 'A soft reminder when a newer version exists'],
  updateUrl: ['Update link', 'Where the Update button sends people'],
  noInternetTitle: ['No internet title'],
  noInternetMessage: ['No internet message'],
  cancelWindowMin: ['Free cancel window (minutes)'],
  codLimit: ['Cash on delivery limit (₹)'],
  codOn: ['Cash on delivery', 'Turn off to hide cash on delivery in the app'],
  upi: ['UPI', 'Turn off to hide UPI in the app'],
  card: ['Debit and credit cards', 'Turn off to hide cards in the app'],
  netbanking: ['Net banking', 'Turn off to hide net banking in the app'],
  cod: ['Cash on delivery (payment method)', 'Also needs the cash on delivery switch and limit in App controls'],
  wallet: ['FoodMela wallet', 'Turn off to hide the wallet in the app'],
  upiTimeoutSec: ['UPI approval time (seconds)', 'How long the customer has to approve a UPI payment'],
  walletMinAdd: ['Smallest amount to add to wallet (₹)'],
  walletMaxAdd: ['Largest amount to add at a time (₹)'],
  walletMaxBalance: ['Most a wallet can hold (₹)'],
  addMoneyNeedsApproval: ['Admin approves wallet top-ups', 'Turn off to add money at once'],
  maintenanceFoodmelaMessage: ['Foodmela maintenance message'],
  updateTitle: ['Force update title'],
  updateMessage: ['Force update message'],
  configRefreshSeconds: ['How often the app checks for changes (seconds)', 'The app also checks each time it opens'],
  deliveryFee: ['Delivery fee (₹)', 'Used only when there are no distance steps below'],
  deliveryFreeKm: ['Delivery fee covers up to (km)', 'Used only when there are no distance steps below'],
  deliveryPerKm: ['Extra per full km (₹)', 'Added for each full km past the last distance step, for example past 5 km'],
  platformFee: ['Platform fee (₹)'],
  gstPercent: ['GST and restaurant charges (%)'],
  minOrder: ['Smallest order (₹)', '0 means no limit'],
  riderMinPay: ['Rider: smallest pay per delivery (₹)'],
  riderCuts: ['Rider: FoodMela cut by delivery fee', 'Rider gets the delivery fee less this cut. The last step is used for bigger fees'],
  upToFee: ['Delivery fee up to (₹)'],
  keep: ['FoodMela keeps (₹)'],
  deliverySlabs: ['Delivery fee by distance', 'When set, replaces the flat delivery fee. Longer distances add the per km charge to the last step'],
  upToKm: ['Up to (km)'],
  fee: ['Fee (₹)'],
  freeDeliveryAbove: ['Free delivery above (₹)', '0 means off'],
  smallOrderBelow: ['Small order fee below (₹)', '0 means off'],
  smallOrderFee: ['Small order fee (₹)'],
  smallOrderFoodOnly: ['Small order fee on Food only'],
  packagingFee: ['Packaging charge (₹)', 'For Food orders. A restaurant can have its own in Restaurants'],
  serviceGstPercent: ['GST on small order fee (%)'],
  extraCharges: ['Extra charges', 'Shown as their own line on every bill and in the charges sheet'],
  desc: ['Description'],
  walletOn: ['Wallet', 'Show the FoodMela wallet in the app'],
  chatOn: ['Chat with us', 'Turn off to close support chat in the app'],
  photoUpload: ['Customers can send photos', 'Shows the attach button in chat'],
  photoCamera: ['Take photo with camera'],
  photoGallery: ['Pick from gallery'],
  maxPhotos: ['Max photos per message'],
  maxPhotoMB: ['Max size per photo (MB)'],
  keepPhotosDays: ['Keep photos for (days)'],
  replyTimeText: ['Reply time text', 'Shown on Chat with us'],
  callHours: ['Call us hours', 'Shown on Call us, for example 9 AM to 11 PM'],
  emailReplyText: ['Email reply text', 'Shown on Email us, for example Within 24 hours'],
  surge: ['Surge', '1 means normal fares, 1.5 means 50% more'],
  minFare: ['Lowest fare (₹)'],
  sectionSearch: ['Search inside each section'],
  vegSwitch: ['Veg only switch'],
  vegDefault: ['Veg only is on by default'],
  outOfStockSuggestions: ['Suggest items when one is out of stock'],
  notifyMe: ['"Notify me" for out of stock items'],
  voiceNote: ['Voice notes in orders'],
  chat: ['Support chat'],
  wallet: ['FoodMela wallet'],
  darkMode: ['Dark mode'],
  cook: ['FM Cook (AI helper that fills the cart)', 'Needs the AI key set on the server. Off hides FM Cook from customers'],
  supportAi: ['AI in the support chat', 'Answers customers first and hands over to your team when it cannot help. Needs the AI key. Off: the chat works as before'],
  consultCard: ['Doctor consult card on Home'],
  greeting: ['Home greeting'],
  searchHint: ['Search box hint'],
  autoSlide: ['Banners slide by themselves'],
  foodmelaSpecial: ['Foodmela Special section'],
  foodTime: ['Food delivery time', 'For example 30-40 min. Empty shows no time'],
  groceryTime: ['Grocery delivery time', 'For example 20 min. Empty shows no time'],
  pharmacyTime: ['Medicine delivery time', 'For example 45 min. Empty shows no time'],
  servicesTime: ['Home service arrival time', 'For example 60 min. Empty shows no time'],
  doctorTime: ['Doctor wait time', 'For example 15 min. Empty shows no time'],
  festivalOn: ['Festival theme'],
  festivalName: ['Festival name'],
  festivalLottie: ['Festival animation'],
  surge: ['Surge multiplier', '1 means no surge'],
  freeWaitMin: ['Free waiting (minutes)'],
  waitPerMin: ['Waiting charge per minute (₹)'],
  cancelFee: ['Ride cancel fee (₹)'],
  callAndChat: ['Call and chat with the driver'],
  fee: ['Consult fee (₹)'],
  prescriptionDownload: ['Prescription download'],
  radiusKm: ['Delivery radius (km)', 'Drops farther than this from the centre are refused. Needs a centre to work'],
  centerName: ['Centre name', 'Where deliveries start'],
  lat: ['Centre latitude'],
  lng: ['Centre longitude'],
  pincodes: ['Pin codes served', 'One per line. Empty means the radius decides'],
  notAvailableTitle: ['Not available title'],
  notAvailableMessage: ['Not available message'],
  freeCancelInWindow: ['Free cancel inside the window'],
  cancelFeeText: ['Cancel fee text'],
  autoApproveUnder: ['Approve refunds by itself under (₹)'],
  refundTo: ['Refund goes to'],
  returnWindowHours: ['Return window (hours)'],
  photoForDamaged: ['Ask for a photo for damaged items'],
  askAfterDelivery: ['Ask for a rating after delivery'],
  rateRestaurant: ['Rate the restaurant'],
  rateChat: ['Rate the support chat'],
  showReviews: ['Show reviews in the app'],
  askChatRating: ['Ask for a rating when a chat ends'],
  micInChat: ['Voice in chat'],
  quickReplies: ['Quick replies', 'One per line'],
  orderPlaced: ['Order placed'],
  outForDelivery: ['Out for delivery'],
  delivered: ['Delivered'],
  backInStock: ['Back in stock'],
  rideArriving: ['Ride arriving'],
  doctorReady: ['Doctor ready'],
  cartReminder: ['Cart reminder'],
  quietHours: ['Quiet hours (10 PM to 8 AM)'],
  pincode: ['PIN code', 'Customers see this restaurant only at this PIN code. Empty: hidden everywhere.'],
};
const label = (k) => (LABELS[k] ? LABELS[k][0] : words(k));
const hint = (k) => (LABELS[k] ? LABELS[k][1] : '');

// New-row templates for lists that can start empty.
const TEMPLATES = {
  banners: () => ({ id: 'b' + Date.now().toString(36), title: 'New banner', sub: '', target: '/food', on: false }),
  promoCodes: () => ({ code: 'NEWCODE', title: '', detail: '', condition: '', minOrder: 0, percent: 0, flat: 0, cap: 0, biryaniOnly: false, upiOnly: false, perUser: 1, endsAt: '', on: true }),
  partners: () => ({ id: 'p' + Date.now().toString(36), name: '', phone: '', vehicle: 'Bike', area: '', on: true }),
  announcements: () => ({ id: 'a' + Date.now().toString(36), title: '', message: '', on: false }),
  doctors: () => ({ name: '', speciality: 'General physician', on: true }),
  tiles: () => ({ id: 'New', on: false, tag: '' }),
  vehicles: () => ({ id: 'New', on: false, baseFare: 0, perKm: 0, minFare: 0 }),
  servicePrices: () => ({ service: 'Plumber', price: 199 }),
  restaurants: () => ({ name: 'New restaurant', pincode: '', on: false, accepting: true, closedToday: false, closedMessage: '', busy: false, pureVeg: false, packagingFee: '', lat: 0, lng: 0, deliveryKm: 0 }),
  deliverySlabs: () => ({ upToKm: 2, fee: 15 }),
  riderCuts: () => ({ upToFee: 22, keep: 2 }),
  extraCharges: () => ({ name: 'Rain fee', amount: 0, desc: '', on: false }),
  offers: () => ({ id: 'offer-' + Date.now().toString(36), title: 'New offer', tag: '', section: 'Food', place: '', target: { type: 'restaurant', value: '' }, media: { type: 'image', image: '', lottie: '' }, minOrder: 0, flat: 0, percent: 0, cap: 0, perDay: 0, endsAt: '', pincodes: [], terms: [], on: false }),
  inbox: () => ({ id: 'n-' + Date.now().toString(36), title: '', body: '', kind: 'update', icon: '', time: new Date().toISOString(), route: '', arg: '', image: '', badge: '', pincodes: [] }),
};

// ---------------------------------------------------------------- editors
// Renders an object of settings as rows of toggles and fields.
function objectEditor(obj, onChange, skip = []) {
  const box = h('div');
  for (const [k, v] of Object.entries(obj)) {
    if (skip.includes(k)) continue;
    const set = (nv) => { obj[k] = nv; onChange(); };
    let control;
    if (typeof v === 'boolean') control = tog(v, set);
    else if (typeof v === 'number') control = h('input', { type: 'number', value: v, step: 'any', oninput: (e) => set(Number(e.target.value)) });
    else if (typeof v === 'string') {
      control = v.length > 60 || /Message$/.test(k)
        ? h('textarea', { value: v, oninput: (e) => set(e.target.value) })
        : h('input', { type: 'text', value: v, oninput: (e) => set(e.target.value) });
    } else if (Array.isArray(v) && !TEMPLATES[k] && v.every((x) => typeof x !== 'object')) {
      control = h('textarea', { value: v.join('\n'), oninput: (e) => set(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean)) });
    } else if (Array.isArray(v)) {
      box.append(h('div', { class: 'sec' }, label(k)), listEditor(v, onChange, { template: TEMPLATES[k] }));
      continue;
    } else continue;
    box.append(h('div', { class: 'row' }, h('div', {}, h('div', { class: 'k' }, label(k)), hint(k) && h('div', { class: 'h' }, hint(k))), control));
  }
  return box;
}

// Renders a list of objects as an editable table.
/** The offers one item can have. */
const ITEM_OFFERS = [['', 'No offer'], ['10', '10% off'], ['20', '20% off'], ['30', '30% off'], ['bogo', 'Buy 1 Get 1']];

function listEditor(list, onChange, opts = {}) {
  const wrap = h('div');
  const keys = opts.columns || [...new Set(list.flatMap((r) => Object.keys(r)).concat(opts.template ? Object.keys(opts.template()) : []))];
  const ro = opts.readOnly || [];
  let filter = '';
  let pick = opts.filter ? Object.keys(opts.filter)[0] : '';
  const draw = () => {
    wrap.textContent = '';
    if (opts.search !== false && list.length > 8) {
      wrap.append(h('div', { class: 'bar' }, h('input', { type: 'text', placeholder: 'Search', value: filter, oninput: (e) => { filter = e.target.value.toLowerCase(); body(); } }),
        opts.filter && h('select', { onchange: (e) => { pick = e.target.value; body(); } }, Object.keys(opts.filter).map((c) => h('option', { value: c, selected: c === pick }, c)))));
    }
    const tbody = h('tbody');
    const body = () => {
      tbody.textContent = '';
      list.forEach((row, i) => {
        if (filter && !JSON.stringify(row).toLowerCase().includes(filter)) return;
        if (opts.filter && !opts.filter[pick](row)) return;
        const tr = h('tr');
        for (const k of keys) {
          const v = row[k];
          const set = (nv) => { row[k] = nv; onChange(); };
          let cell;
          if (ro.includes(k)) cell = String(v ?? '');
          else if (k === 'image' && opts.photo) cell = photoCell(row, opts.photo, onChange);
          else if (opts.yesNo && opts.yesNo[k]) cell = h('select', { onchange: (e) => set(e.target.value === 'yes') }, ['yes', 'no'].map((c, n) => h('option', { value: c, selected: (c === 'yes') === !!v }, opts.yesNo[k][n])));
          else if (k === 'inStock' && opts.stock) cell = tog(v, (nv) => { row[k] = nv; opts.stock(row, nv, onChange); });
          else if (typeof v === 'boolean') cell = tog(v, set);
          else if (typeof v === 'number') cell = h('input', { type: 'number', step: 'any', value: v, oninput: (e) => set(Number(e.target.value)) });
          else if (Array.isArray(v)) cell = h('button', { class: 'btn sm', type: 'button', onclick: () => openList(row, k, onChange) }, `${v.length} items`);
          else if (opts.labelled && opts.labelled[k]) cell = h('select', { onchange: (e) => set(e.target.value) }, opts.labelled[k].map(([value, title]) => h('option', { value, selected: value === (v ?? '') }, title)));
          else if (opts.choices && opts.choices[k]) cell = h('select', { onchange: (e) => set(e.target.value) }, opts.choices[k].map((c) => h('option', { value: c, selected: c === v }, c)));
          else cell = h('input', { type: 'text', value: v ?? '', oninput: (e) => set(e.target.value) });
          tr.append(h('td', {}, cell));
        }
        if (opts.template || opts.remove) tr.append(h('td', {}, h('button', { class: 'btn sm d', type: 'button', onclick: () => { list.splice(i, 1); onChange(); draw(); } }, 'Delete')));
        tbody.append(tr);
      });
      if (!list.length) tbody.append(h('tr', {}, h('td', { colspan: keys.length + 1, class: 'empty' }, 'Nothing here yet')));
    };
    body();
    wrap.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, keys.map((k) => h('th', {}, label(k))), (opts.template || opts.remove) && h('th'))), tbody)));
    if (opts.template) wrap.append(h('div', { class: 'bar', style: 'margin-top:10px' }, h('button', { class: 'btn', type: 'button', onclick: () => { list.push(opts.template()); onChange(); draw(); } }, '+ Add')));
  };
  draw();
  return wrap;
}

// A plain list of names, such as the services inside a service group.
// Each name can be edited, deleted, or added with + Add service.
function nameListEditor(list, onChange) {
  const wrap = h('div');
  const draw = () => {
    wrap.textContent = '';
    list.forEach((name, i) => {
      wrap.append(h('div', { class: 'row' },
        h('input', { type: 'text', value: name, oninput: (e) => { list[i] = e.target.value; onChange(); } }),
        h('button', { class: 'btn sm d', type: 'button', onclick: () => { list.splice(i, 1); onChange(); draw(); } }, 'Delete')));
    });
    if (!list.length) wrap.append(h('div', { class: 'empty' }, 'Nothing here yet'));
    wrap.append(h('div', { class: 'bar', style: 'margin-top:10px' }, h('button', { class: 'btn', type: 'button', onclick: () => { list.push(''); onChange(); draw(); } }, '+ Add service')));
  };
  draw();
  return wrap;
}

// Adds one service: its name, and the type (service group) it belongs to.
function addServiceDialog(groups, onChange, done) {
  const d = h('dialog');
  const name = h('input', { type: 'text', placeholder: 'For example: Water purifier repair' });
  const type = h('select', {}, groups.map((g) => h('option', { value: g.name }, g.name)));
  const err = h('div', { class: 'err' });
  const close = () => { d.close(); d.remove(); };
  const save = () => {
    const n = name.value.trim();
    const g = groups.find((x) => x.name === type.value);
    if (!n) { err.textContent = 'Type the service name.'; return; }
    if (!g) { err.textContent = 'Pick a type. Add a service group first.'; return; }
    if (groups.some((x) => (x.services || []).some((s) => String(s).trim().toLowerCase() === n.toLowerCase()))) { err.textContent = 'This service is already in the list.'; return; }
    g.services ??= [];
    g.services.push(n);
    onChange();
    done();
    close();
  };
  d.append(h('h2', {}, 'Add service'),
    h('div', { class: 'row' }, h('div', {}, h('div', { class: 'k' }, 'Service name')), name),
    h('div', { class: 'row' }, h('div', {}, h('div', { class: 'k' }, 'Type'), h('div', { class: 'h' }, 'The service group it appears under in the app.')), type),
    err,
    h('div', { class: 'bar', style: 'justify-content:flex-end;margin-top:12px' },
      h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancel'),
      h('button', { class: 'btn p', type: 'button', onclick: save }, 'Add')));
  document.body.append(d);
  d.showModal();
}

// A nested list, such as the services inside a service group.
function openList(row, key, onChange) {
  const d = h('dialog');
  const items = row[key];
  const sample = items[0];
  const body = typeof sample === 'string' || !sample
    ? nameListEditor(items, onChange)
    : listEditor(items, onChange, { template: () => Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, typeof v === 'boolean' ? true : typeof v === 'number' ? 0 : ''])) });
  d.append(h('h2', {}, `${row.name || row.id || ''}: ${label(key)}`), body, h('div', { class: 'bar', style: 'justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn p', onclick: () => { d.close(); d.remove(); } }, 'Done')));
  document.body.append(d);
  d.showModal();
}

// Edits settings of any depth: toggles, numbers, text, lines of text, nested groups
// and lists of groups. Used for the pages whose settings have groups inside groups.
function deepEditor(obj, onChange, opts = {}) {
  const box = h('div');
  for (const [k, v] of Object.entries(obj)) {
    if ((opts.skip || []).includes(k)) continue;
    const set = (nv) => { obj[k] = nv; onChange(); };
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!Object.keys(v).length) continue;
      box.append(h('div', { class: 'sec' }, label(k)),
        h('div', { class: 'nested' }, deepEditor(v, onChange)));
      continue;
    }
    if (Array.isArray(v) && v.some((x) => x && typeof x === 'object')) {
      box.append(h('div', { class: 'sec' }, label(k)), objectList(v, onChange, opts.templates?.[k]));
      continue;
    }
    let control;
    if (typeof v === 'boolean') control = tog(v, set);
    else if (typeof v === 'number') control = h('input', { type: 'number', value: v, step: 'any', oninput: (e) => set(Number(e.target.value)) });
    else if (typeof v === 'string') {
      control = v.length > 60 || /Message$|^(body|terms|lines)$/.test(k)
        ? h('textarea', { value: v, oninput: (e) => set(e.target.value) })
        : h('input', { type: 'text', value: v, oninput: (e) => set(e.target.value) });
    } else if (Array.isArray(v)) {
      control = h('textarea', { value: v.join('\n'), placeholder: 'One per line', oninput: (e) => set(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean)) });
    } else continue;
    box.append(h('div', { class: 'row' }, h('div', {}, h('div', { class: 'k' }, label(k)), hint(k) && h('div', { class: 'h' }, hint(k))), control));
  }
  return box;
}

// A list of groups (offers, help problems, notifications): each one is its own block
// with all its settings, a Delete button, and + Add at the end.
function objectList(list, onChange, template) {
  const wrap = h('div');
  const draw = () => {
    wrap.textContent = '';
    list.forEach((item, i) => {
      const name = item.title || item.name || item.id || item.code || 'Item ' + (i + 1);
      wrap.append(h('div', { class: 'group-box' },
        h('div', { class: 'bar', style: 'justify-content:space-between' }, h('strong', {}, name),
          h('button', { class: 'btn sm d', type: 'button', onclick: () => { if (!confirm(`Delete ${name}?`)) return; list.splice(i, 1); onChange(); draw(); } }, 'Delete')),
        deepEditor(item, onChange)));
    });
    if (!list.length) wrap.append(h('div', { class: 'empty' }, 'Nothing here yet'));
    const make = template || (list[0] ? () => blank(list[0]) : null);
    if (make) wrap.append(h('div', { class: 'bar' }, h('button', { class: 'btn', type: 'button', onclick: () => { list.push(make()); onChange(); draw(); } }, '+ Add')));
  };
  draw();
  return wrap;
}

// The same shape as [x], with every value emptied.
function blank(x) {
  if (Array.isArray(x)) return [];
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, blank(v)]));
  return typeof x === 'boolean' ? false : typeof x === 'number' ? 0 : '';
}

// Opening hours: one block per restaurant. A restaurant with none set is open all day.
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
const slotsText = (slots) => (slots || []).map((s) => s[0] + '-' + s[1]).join(', ');
// "11:00-15:30, 19:00-23:00" becomes [["11:00","15:30"],["19:00","23:00"]]. Empty means closed. null: not readable.
function parseSlots(text) {
  const out = [];
  for (const p of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(p);
    if (!m) return null;
    out.push([m[1].padStart(5, '0'), m[2].padStart(5, '0')]);
  }
  return out;
}
function hoursEditor(hours, names, onChange) {
  const box = h('div');
  const slotInput = (value, apply) => h('input', { type: 'text', value: slotsText(value), placeholder: 'Closed', oninput: (e) => {
    const slots = parseSlots(e.target.value);
    e.target.style.borderColor = slots ? '' : 'var(--red)';
    if (slots) { apply(slots); onChange(); }
  } });
  const draw = () => {
    box.textContent = '';
    for (const name of [...new Set([...names, ...Object.keys(hours)])]) {
      const e = hours[name];
      box.append(h('div', { class: 'sec' }, name));
      if (!e) {
        box.append(h('div', { class: 'row' }, h('div', { class: 'k' }, 'Open all day, every day'),
          h('button', { class: 'btn sm', type: 'button', onclick: () => { hours[name] = { weekly: Object.fromEntries(DAYS.map(([d]) => [d, [['11:00', '22:00']]])) }; onChange(); draw(); } }, 'Set hours')));
        continue;
      }
      e.weekly ??= {};
      for (const [d, dn] of DAYS) {
        box.append(h('div', { class: 'row' }, h('div', { class: 'k' }, dn), slotInput(e.weekly[d], (s) => { e.weekly[d] = s; })));
      }
      box.append(
        h('div', { class: 'row' }, h('div', {}, h('div', { class: 'k' }, 'Closed for now'), h('div', { class: 'h' }, 'Shows "Temporarily closed" in the app, with the time it is back.')), tog(!!e.tempClosed, (v) => { e.tempClosed = v; onChange(); })),
        h('div', { class: 'row' }, h('div', { class: 'k' }, 'Back at (24 hour, like 20:15)'), h('input', { type: 'text', value: e.backAt || '', oninput: (ev) => { e.backAt = ev.target.value.trim(); onChange(); } })));
      box.append(h('div', { class: 'k', style: 'margin:8px 0' }, 'Holidays and special days'));
      (e.specialDates ||= []).forEach((sp, i) => {
        box.append(h('div', { class: 'bar' },
          h('input', { type: 'date', value: sp.date || '', oninput: (ev) => { sp.date = ev.target.value; onChange(); } }),
          slotInput(sp.closed ? [] : sp.slots, (s) => { if (s.length) { sp.closed = false; sp.slots = s; } else { sp.closed = true; delete sp.slots; } }),
          h('input', { type: 'text', value: sp.note || '', placeholder: 'Note, like Christmas', oninput: (ev) => { sp.note = ev.target.value; onChange(); } }),
          h('button', { class: 'btn sm d', type: 'button', onclick: () => { e.specialDates.splice(i, 1); onChange(); draw(); } }, 'Delete')));
      });
      box.append(h('div', { class: 'bar' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => { e.specialDates.push({ date: '', closed: true, note: '' }); onChange(); draw(); } }, '+ Add a special day'),
        h('button', { class: 'btn sm d', type: 'button', onclick: () => { if (!confirm(`Remove all hours of ${name}? It will be open all day.`)) return; delete hours[name]; onChange(); draw(); } }, 'Open all day (remove hours)')));
    }
  };
  draw();
  return box;
}

// A settings page: edit a copy, then Save sends the whole section.
function settingsPage(sections, render, checks = {}) {
  const work = Object.fromEntries(sections.map((s) => [s, clone(SETTINGS[s])]));
  const changed = new Set();
  const page = h('div');
  const bar = h('div', { class: 'savebar', hidden: true });
  const mark = (s) => () => { changed.add(s); dirty = true; bar.hidden = false; };
  bar.append(
    h('span', {}, 'You have changes that are not saved'),
    h('button', { class: 'btn', onclick: () => { dirty = false; route(); } }, 'Discard'),
    h('button', { class: 'btn p', onclick: async (e) => {
      e.target.disabled = true;
      try {
        for (const s of changed) {
          const problem = checks[s]?.(work[s]);
          if (problem) throw new Error(problem);
          await api('PUT', '/api/admin/settings/' + s, { value: work[s], summary: 'Updated ' + words(s).toLowerCase() });
          SETTINGS[s] = clone(work[s]);
        }
        changed.clear();
        dirty = false;
        bar.hidden = true;
        toast('Saved. Phones get it the next time the app opens or comes back.');
      } catch (err) { toast(err.message); }
      e.target.disabled = false;
    } }, 'Save changes'),
  );
  page.append(render(work, mark), bar);
  return page;
}

/** Leaflet map with OpenStreetMap tiles. Free, no key, loaded once. */
/** Google Maps JavaScript API, loaded once with the web key saved in the card. */
let googleLoading = null;
function loadGoogleMaps(key) {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!googleLoading) {
    googleLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?libraries=places&key=' + encodeURIComponent(key);
      s.onload = () => resolve(window.google.maps);
      s.onerror = () => { googleLoading = null; s.remove(); reject(new Error('Google Maps did not load')); };
      document.head.append(s);
    });
  }
  return googleLoading;
}

/**
 * Where each restaurant is. One line per restaurant: its own name is searched on Google, the admin clicks the
 * right place, and the coordinates (and Google place id and address) are saved with the restaurant.
 * The delivery fee is worked out by road from this point to the customer's saved address.
 */
function restaurantLocationFinder(list, onChange, redraw) {
  const wrap = h('div');
  const key = SETTINGS.areas?.mapsKey || '';
  if (!key) { wrap.append(h('div', { class: 'bar' }, 'Add the Google Maps key under Delivery areas first. Locations come only from Google.')); return wrap; }
  const area = SETTINGS.areas || {};
  const rad = (x) => x * Math.PI / 180;
  const km = (a1, b1, a2, b2) => { const x = Math.sin(rad(a2 - a1) / 2) ** 2 + Math.cos(rad(a1)) * Math.cos(rad(a2)) * Math.sin(rad(b2 - b1) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const centre = () => {
    if (Number(area.lat) || Number(area.lng)) return { lat: Number(area.lat), lng: Number(area.lng) };
    const l = (area.locations || []).find((x) => Number.isFinite(Number(x.lat)) && Number.isFinite(Number(x.lng)));
    return l ? { lat: Number(l.lat), lng: Number(l.lng) } : null;
  };
  // "Maharaja High School, Biramitra Road, Sonepur, Odisha 767017, India" gives "Sonepur".
  const guessTown = () => { const parts = String(area.centerName || '').split(',').map((x) => x.trim()).filter(Boolean); return parts.length >= 4 ? parts[parts.length - 3] : ''; };
  const town = h('input', { type: 'text', value: guessTown(), placeholder: 'Town, added to each search', style: 'width:220px' });
  const rows = h('div');
  const isSet = (r) => Number(r.lat) !== 0 || Number(r.lng) !== 0;
  const finders = [];

  const draw = () => {
    finders.length = 0;
    rows.replaceChildren(...list.map((r) => {
      const q = h('input', { type: 'text', value: r.name.trim(), style: 'flex:1;min-width:160px' });
      const out = h('div', { style: 'margin:6px 0 0 0' });
      const status = isSet(r)
        ? h('span', { class: 'badge g' }, 'Location set · ' + r.lat + ', ' + r.lng)
        : h('span', { class: 'badge a' }, 'No location yet');
      const use = (name, lat, lng, placeId, address) => {
        r.lat = Number(lat.toFixed(6));
        r.lng = Number(lng.toFixed(6));
        if (placeId) r.placeId = placeId;
        if (address) r.address = address;
        onChange();
        redraw();
        draw();
        toast(`${r.name} is at ${r.lat}, ${r.lng}. Press Save changes.`);
      };
      const find = async () => {
        out.replaceChildren(h('div', { class: 'sub' }, 'Searching Google…'));
        try {
          const g = await loadGoogleMaps(key);
          const c = centre();
          const text = [q.value.trim(), town.value.trim()].filter(Boolean).join(', ');
          const request = { textQuery: text, fields: ['displayName', 'location', 'id', 'formattedAddress'], maxResultCount: 5, language: 'en', region: 'in' };
          if (c) request.locationBias = { center: c, radius: 50000 };
          const places = ((await g.places.Place.searchByText(request)).places || []).filter((pl) => pl.location);
          if (!places.length) { out.replaceChildren(h('div', { class: 'sub' }, 'Google found nothing. Change the name or the town and try again.')); return; }
          out.replaceChildren(...places.map((pl) => {
            const lat = pl.location.lat(), lng = pl.location.lng();
            const away = c ? ' · ' + km(c.lat, c.lng, lat, lng).toFixed(1) + ' km from your area centre' : '';
            return h('div', { class: 'bar', style: 'width:100%' },
              h('button', { class: 'btn', type: 'button', style: 'text-align:left;flex:1', onclick: () => use(r.name, lat, lng, pl.id, pl.formattedAddress || '') },
                h('strong', {}, pl.displayName || ''), h('br'), h('span', { class: 'sub' }, (pl.formattedAddress || '') + away)));
          }));
        } catch (e) { out.replaceChildren(h('div', { class: 'sub' }, 'Google search failed. Check the key and that Places API (New) is allowed for it.')); }
      };
      // For a place Google does not know: click on the map where the restaurant is.
      const dropPin = async () => {
        try {
          const g = await loadGoogleMaps(key);
          const c = isSet(r) ? { lat: Number(r.lat), lng: Number(r.lng) } : (centre() || { lat: 20.84, lng: 83.91 });
          const box = h('div', { style: 'height:300px;border-radius:12px;overflow:hidden;margin-top:6px' });
          const note = h('div', { class: 'sub', style: 'margin:6px 0' }, 'Click the map where the restaurant is, then press Use this spot.');
          let spot = null, marker = null;
          const use2 = h('button', { class: 'btn p', type: 'button', onclick: () => { if (!spot) { toast('Click the map first.'); return; } use(r.name, spot.lat, spot.lng, '', 'Pin set on the map'); } }, 'Use this spot');
          const close = h('button', { class: 'btn', type: 'button', onclick: () => out.replaceChildren() }, 'Cancel');
          out.replaceChildren(note, box, h('div', { class: 'bar' }, use2, close));
          const gm = new g.Map(box, { center: c, zoom: isSet(r) ? 17 : 15, mapTypeControl: false, streetViewControl: false, gestureHandling: 'greedy' });
          if (isSet(r)) { spot = c; marker = new g.Marker({ map: gm, position: c }); }
          gm.addListener('click', (e) => {
            spot = { lat: e.latLng.lat(), lng: e.latLng.lng() };
            if (marker) marker.setPosition(spot); else marker = new g.Marker({ map: gm, position: spot });
            note.textContent = 'Pin at ' + spot.lat.toFixed(6) + ', ' + spot.lng.toFixed(6) + (centre() ? ' · ' + km(centre().lat, centre().lng, spot.lat, spot.lng).toFixed(1) + ' km from your area centre' : '');
          });
        } catch (e) { out.replaceChildren(h('div', { class: 'sub' }, 'The Google map could not load. Check the key.')); }
      };
      q.onkeydown = (e) => { if (e.key === 'Enter') find(); };
      finders.push({ r, find });
      return h('div', { style: 'padding:12px 0;border-top:1px solid var(--line)' },
        h('div', { class: 'bar', style: 'justify-content:space-between' }, h('strong', {}, r.name), status),
        r.address ? h('div', { class: 'sub', style: 'margin:2px 0 6px' }, r.address) : null,
        h('div', { class: 'bar' }, q, h('button', { class: 'btn' + (isSet(r) ? '' : ' p'), type: 'button', onclick: find }, isSet(r) ? 'Search again' : 'Find on Google'), h('button', { class: 'btn', type: 'button', onclick: dropPin }, 'Drop a pin on the map')),
        out);
    }));
  };
  draw();
  wrap.append(
    h('div', { class: 'bar' }, h('span', { class: 'sub', style: 'margin:0' }, 'Town:'), town,
      h('button', { class: 'btn', type: 'button', onclick: () => finders.filter((f) => !isSet(f.r)).forEach((f) => f.find()) }, 'Search all that have no location')),
    rows);
  return wrap;
}

let leafletLoading = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletLoading) {
    leafletLoading = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.append(css);
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      s.onload = () => resolve(window.L);
      s.onerror = () => { leafletLoading = null; s.remove(); reject(new Error('Map did not load')); };
      document.head.append(s);
    });
  }
  return leafletLoading;
}

/** Finds a place or 6-digit PIN code (free OpenStreetMap search), sets the delivery centre, and shows the radius and villages on the map. */
function placeFinder(area, changed, redraw) {
  area.villages = Array.isArray(area.villages) ? area.villages : [];
  // Serviceable places: a delivery address is serviceable only inside one of these places' radius,
  // or with an added PIN code, or when it names an added village. Everything else is not serviceable.
  area.locations = Array.isArray(area.locations) ? area.locations : [];
  const locBox = h('div', { class: 'bar', style: 'flex-wrap:wrap' });
  const locRadius = h('input', { type: 'number', min: '0.5', max: '200', step: '0.5', style: 'width:90px' });
  locRadius.value = 3;
  const drawLocs = () => locBox.replaceChildren(...area.locations.map((l, i) => h('span', { class: 'badge' }, l.name + ' · ' + l.radiusKm + ' km ',
    h('button', { class: 'btn', onclick: () => {
      const [gone] = area.locations.splice(i, 1);
      // A village added by name goes with its place on the map.
      if (gone.village) { area.villages = area.villages.filter((x) => x !== gone.village); drawExtra(); }
      changed();
      drawLocs();
      showMap();
    } }, '×'))));
  const addLocation = (name, lat, lng, placeId) => {
    const radiusKm = Math.max(0.5, Number(locRadius.value) || 3);
    area.locations.push({ name, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), radiusKm, placeId });
    changed();
    drawLocs();
    toast('Added as serviceable: ' + name);
  };
  drawLocs();
  const note = (t) => h('span', { class: 'sub', style: 'padding:14px;display:block' }, t);
  const q = h('input', { type: 'text', placeholder: 'Place, office or PIN, e.g. "office Subarnapur" or 767017' });
  // With a Google key, suggestions appear as you type (after a short pause).
  let typing = null;
  q.addEventListener('input', () => {
    clearTimeout(typing);
    if (!area.mapsKey) return;
    typing = setTimeout(() => { if (q.value.trim().length >= 3) go(); }, 400);
  });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const out = h('div', { class: 'bar' });
  const radius = h('input', { type: 'number', min: '0', max: '500', step: '0.5', style: 'width:110px' });
  radius.value = area.radiusKm ?? 8;
  const mapBox = h('div', { class: 'map-box' });
  // Paste the Google web key here to show Google Map. Empty: the free OpenStreetMap is used.
  const keyBox = h('input', { type: 'text', placeholder: 'Google Maps key (empty = free map)', style: 'width:100%' });
  keyBox.value = area.mapsKey || '';
  keyBox.onchange = () => { area.mapsKey = keyBox.value.trim(); changed(); showMap(); };
  const centreLine = h('div', { class: 'sub', style: 'padding:6px 0' });
  const villageBox = h('div', { class: 'bar', style: 'margin-top:10px;flex-wrap:wrap' });
  const extraBox = h('div', { class: 'bar', style: 'flex-wrap:wrap' });
  const addBox = h('input', { type: 'text', placeholder: 'Village name' });
  addBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') addVillage(); });
  const villageHits = h('div', { class: 'bar', style: 'flex-wrap:wrap' });
  // A pending village can be approved only while the map is showing it.
  let focus = null;
  let onMap = null;

  const centre = () => (Number(area.lat) || Number(area.lng) ? { lat: Number(area.lat), lng: Number(area.lng) } : null);
  const setCentre = (lat, lng, name, placeId) => {
    area.lat = Number(lat.toFixed(6));
    area.lng = Number(lng.toFixed(6));
    if (name) area.centerName = name;
    if (placeId) area.centerPlaceId = placeId;
    changed();
    redraw();
    showCentre();
    showMap();
  };
  const showCentre = () => { const c = centre(); centreLine.textContent = c ? 'Centre (from Google): ' + (area.centerName || '') + ' · ' + c.lat + ', ' + c.lng : 'No centre yet. Search a place and pick it. It saves only when Google finds it.'; };
  showCentre();
  const drawExtra = () => extraBox.replaceChildren(...area.villages.map((v, i) => h('span', { class: 'badge' }, v + ' ',
    h('button', { class: 'btn', onclick: () => {
      area.villages.splice(i, 1);
      area.locations = area.locations.filter((l) => l.village !== v);
      changed();
      drawExtra();
      drawLocs();
      showMap();
    } }, '×'))));
  // Pending: villages found on Google, waiting for the admin's Approve. Approve needs it shown on the map.
  area.pendingVillages = Array.isArray(area.pendingVillages) ? area.pendingVillages : [];
  const pendBox = h('div', { style: 'flex-wrap:wrap' });
  const radiusOf = (v) => Math.max(0.5, Number(v.radiusKm) || 3);
  const drawPending = () => pendBox.replaceChildren(...(area.pendingVillages.length ? area.pendingVillages : [null]).map((v, i) => v
    ? h('div', { class: 'bar', style: 'width:100%;align-items:center;flex-wrap:wrap' },
        h('span', {}, v.name + ' · ' + Number(v.km).toFixed(1) + ' km from centre · delivery radius (km) '),
        h('input', { type: 'number', min: '0.5', max: '200', step: '0.5', style: 'width:80px', value: radiusOf(v), onchange: (e) => { v.radiusKm = Number(e.target.value) || 3; changed(); preview(v); } }),
        h('button', { class: 'btn', onclick: () => preview(v) }, 'Show on map'),
        h('button', { class: 'btn p', disabled: onMap !== v, title: onMap === v ? '' : 'Show it on the map first', onclick: () => approvePending(v) }, 'Approve'),
        h('button', { class: 'btn', onclick: () => { area.pendingVillages.splice(i, 1); if (focus === v) { focus = null; onMap = null; showMap(); } changed(); drawPending(); } }, 'Remove'))
    : h('span', { class: 'sub', style: 'padding:6px 0;display:block' }, 'Nothing pending.')));
  const preview = async (v) => {
    focus = v;
    onMap = null;
    drawPending();
    const shown = await showMap();
    if (focus !== v) return;
    if (!shown) { toast('The map did not load, so this village cannot be approved yet'); return; }
    onMap = v;
    drawPending();
    mapBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const addPending = (v) => {
    if (!v.placeId) { toast('Pick it from Google first'); return; }
    if (area.locations.some((l) => l.placeId === v.placeId)) { toast('Already added'); return; }
    let entry = area.pendingVillages.find((p) => p.placeId === v.placeId);
    if (!entry) {
      const c = centre();
      const km = c ? Math.round(hav(c.lat, c.lng, v.lat, v.lng) * 10) / 10 : 0;
      entry = { name: v.name, lat: v.lat, lng: v.lng, placeId: v.placeId, km, radiusKm: Math.max(0.5, Number(locRadius.value) || 3) };
      if (v.typed) entry.typed = v.typed;
      area.pendingVillages.push(entry);
      changed();
    }
    preview(entry);
  };
  const approvePending = (v) => {
    if (onMap !== v) { toast('Show it on the map first'); return; }
    area.pendingVillages = area.pendingVillages.filter((p) => p !== v);
    const place = { name: v.name, lat: Number(v.lat.toFixed(6)), lng: Number(v.lng.toFixed(6)), radiusKm: radiusOf(v), placeId: v.placeId };
    // A village added by name is also matched when an address names it.
    if (v.typed) {
      place.village = v.typed;
      if (!area.villages.includes(v.typed)) area.villages.push(v.typed);
    }
    area.locations.push(place);
    focus = null;
    onMap = null;
    changed();
    drawLocs();
    drawExtra();
    drawPending();
    showMap();
    toast('Approved: ' + v.name + '. Press Save to make it live.');
  };

  /** A typed village is only taken from Google, so that it can be shown on the map before approval. */
  const addVillage = async () => {
    const name = addBox.value.trim();
    if (!name) return;
    if (!area.mapsKey) { toast('Add the Google Maps key first. A village is added only from the map.'); return; }
    villageHits.replaceChildren(note('Finding ' + name + ' on the map…'));
    let found;
    try {
      const g = await loadGoogleMaps(area.mapsKey);
      const c = centre();
      const request = { textQuery: name + ' village', fields: ['displayName', 'formattedAddress', 'location', 'id'], maxResultCount: 5, language: 'en', region: 'in' };
      if (c) request.locationBias = { center: c, radius: 50000 };
      found = ((await g.places.Place.searchByText(request)).places || []).filter((pl) => pl.location);
    } catch (e) { villageHits.replaceChildren(note('Google search failed. Check the key and that Places API (New) is allowed for it.')); return; }
    if (!found.length) { villageHits.replaceChildren(note('"' + name + '" is not on the map, so it was not added. Check the spelling or add the town name.')); return; }
    const c = centre();
    villageHits.replaceChildren(h('div', { class: 'sub', style: 'width:100%' }, 'Pick the right place to see it on the map:'), ...found.map((pl) => {
      const lat = pl.location.lat(), lng = pl.location.lng();
      return h('button', { class: 'btn', style: 'text-align:left;width:100%', onclick: () => {
        villageHits.replaceChildren();
        addBox.value = '';
        addPending({ name: pl.displayName || name, typed: name, lat, lng, placeId: pl.id });
      } }, h('strong', {}, pl.displayName || name), h('br'),
        h('span', { class: 'sub' }, (pl.formattedAddress || '') + (c ? ' · ' + hav(c.lat, c.lng, lat, lng).toFixed(1) + ' km from centre' : '')));
    }));
  };

  let map = null;
  let villagePlaces = [];
  let pending = null;
  const stepBox = h('div', { style: 'padding:6px 0' });
  const showMap = async () => {
    if (area.mapsKey) {
      // A Google key is saved: the map is Google Map.
      let g;
      try { g = await loadGoogleMaps(area.mapsKey); } catch (e) { mapBox.replaceChildren(note('Google Map could not load. Check the key in the card above.')); return; }
      mapBox.replaceChildren();
      const c = centre();
      const gm = new g.Map(mapBox, { center: c || { lat: 20.5937, lng: 78.9629 }, zoom: c ? 11 : 5, streetViewControl: false, mapTypeControl: false });
      if (c) {
        const meters = Math.max(0, Number(area.radiusKm) || 0) * 1000;
        new g.Marker({ map: gm, position: c, title: area.centerName || 'Delivery centre' });
        const circle = new g.Circle({ map: gm, center: c, radius: meters, strokeColor: '#B8246F', strokeWeight: 2, fillColor: '#B8246F', fillOpacity: 0.12 });
        if (meters) gm.fitBounds(circle.getBounds());
      }
      for (const v of villagePlaces) new g.Marker({ map: gm, position: { lat: v.lat, lng: v.lng }, title: v.name, icon: { path: g.SymbolPath.CIRCLE, scale: 5, fillColor: '#14606E', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 1 } });
      for (const l of area.locations) {
        const at = { lat: Number(l.lat), lng: Number(l.lng) };
        new g.Marker({ map: gm, position: at, title: l.name });
        new g.Circle({ map: gm, center: at, radius: radiusOf(l) * 1000, strokeColor: '#14606E', strokeWeight: 2, fillColor: '#14606E', fillOpacity: 0.12, clickable: false });
      }
      if (focus) {
        const at = { lat: Number(focus.lat), lng: Number(focus.lng) };
        new g.Marker({ map: gm, position: at, title: focus.name, label: { text: focus.name, fontWeight: '700' }, animation: g.Animation.DROP });
        const ring = new g.Circle({ map: gm, center: at, radius: radiusOf(focus) * 1000, strokeColor: '#E08A00', strokeWeight: 3, fillColor: '#E08A00', fillOpacity: 0.18, clickable: false });
        gm.fitBounds(ring.getBounds());
      }
      gm.addListener('click', async (e) => {
        try {
          const { results } = await new g.Geocoder().geocode({ location: e.latLng });
          if (!results?.length) throw new Error('none');
          setCentre(e.latLng.lat(), e.latLng.lng(), results[0].formatted_address, results[0].place_id);
          toast('Centre set from Google: ' + results[0].formatted_address);
        } catch (err) { toast('Google could not fetch this place. Centre not changed.'); }
      });
      return true;
    }
    mapBox.replaceChildren(note('Paste the Google Maps key to see the map and set the centre. Places are saved only when Google finds them.'));
    return;
    let L;
    try { L = await loadLeaflet(); } catch (e) { return; }
    if (map) map.remove();
    mapBox.replaceChildren();
    const c = centre();
    map = L.map(mapBox).setView(c ? [c.lat, c.lng] : [20.5937, 78.9629], c ? 11 : 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    if (c) {
      const meters = Math.max(0, Number(area.radiusKm) || 0) * 1000;
      L.marker([c.lat, c.lng]).addTo(map).bindTooltip(area.centerName || 'Delivery centre');
      const circle = L.circle([c.lat, c.lng], { radius: meters, color: '#B8246F', weight: 2, fillOpacity: 0.12 }).addTo(map);
      if (meters) map.fitBounds(circle.getBounds(), { padding: [40, 40] });
    }
    map.on('click', (e) => setCentre(e.latlng.lat, e.latlng.lng, ''));
  };

  /** Google Places suggestions for the typed text: pick one for the exact location. */
  const googleSearch = async (text) => {
    const g = await loadGoogleMaps(area.mapsKey);
    const { suggestions } = await g.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: text, includedRegionCodes: ['in'], language: 'en' });
    const preds = suggestions.map((s) => s.placePrediction).filter(Boolean).slice(0, 8);
    if (!preds.length) { out.append(note('No place found. Try the office or village name with the town.')); return; }
    out.append(h('div', { class: 'sub', style: 'width:100%' }, preds.length + ' suggestions. Click the place, or + Serviceable to add it.'));
    for (const p of preds) {
      const title = p.mainText?.text || p.text?.text || '';
      const where = p.secondaryText?.text || '';
      const exact = async () => {
        try {
          const place = p.toPlace();
          await place.fetchFields({ fields: ['location'] });
          if (!place.location) throw new Error('no location');
          return place.location;
        } catch (e) { toast('Google could not fetch this place. Not saved.'); return null; }
      };
      out.append(h('div', { class: 'bar', style: 'width:100%;align-items:center' },
        h('button', { class: 'btn', style: 'text-align:left;flex:1', onclick: async () => { const loc = await exact(); if (!loc) return; pickArea(title + ', ' + where, loc.lat(), loc.lng(), p.placeId); } },
          h('strong', {}, title), h('br'), h('span', { class: 'sub' }, where))));
    }
  };

  const go = async () => {
    out.textContent = '';
    const text = q.value.trim();
    if (!text) return;
    if (!area.mapsKey) { out.append(note('Add the Google Maps key above first. Places come only from Google.')); return; }
    if (area.mapsKey) {
      try { await googleSearch(text); } catch (e) { out.append(note('Google search failed. Check the key and that Places API (New) is allowed for it.')); }
      return;
    }
    try {
      // Up to 20 matches: offices, landmarks and villages as well as areas. "office, Subarnapur" lists the offices there.
      const res = await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q: text, format: 'jsonv2', limit: '20', countrycodes: 'in', 'accept-language': 'en' }));
      const results = await res.json();
      if (!results.length) throw new Error('none');
      out.append(h('div', { class: 'sub', style: 'width:100%' }, results.length + ' places found. Click one to make it the delivery centre.'));
      for (const r of results) {
        const parts = r.display_name.split(',').map((x) => x.trim());
        const title = r.name || parts[0];
        const where = parts.filter((x) => x !== title).slice(0, 3).join(', ');
        out.append(h('div', { class: 'bar', style: 'width:100%;align-items:center' },
          h('button', { class: 'btn', style: 'text-align:left;flex:1', onclick: () => { setCentre(Number(r.lat), Number(r.lon), title + ', ' + where); toast('Centre set to ' + title); } },
            h('strong', {}, title), h('br'), h('span', { class: 'sub' }, where)),
          h('button', { class: 'btn', title: 'Add as a serviceable place', onclick: () => addLocation(title, Number(r.lat), Number(r.lon)) }, '+ Serviceable')));
      }
    } catch (e) { out.append(note('No place found. Check the name or PIN code.')); }
  };

  radius.onchange = () => {
    area.radiusKm = Number(radius.value) || 0;
    changed();
    showMap();
  };

  const hav = (a, b, c, d) => { const r = (x) => x * Math.PI / 180; const x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  /** Villages and localities inside the reach, from Google: one search at the centre plus six around it (each call returns at most 20). */
  const loadVillages = async (c, km) => {
    villageBox.replaceChildren(note('Searching Google for villages inside ' + km + ' km…'));
    try {
      const g = await loadGoogleMaps(area.mapsKey);
      // Nearby search only understands "locality" and finds few villages, so text searches add the rest.
      // Panchayat offices are named after their village: "Gram Panchayat Office, Janmura" gives Janmura.
      const spots = [{ ...c }];
      if (km > 8) for (let k = 0; k < 4; k++) {
        const ang = k * Math.PI / 2 + Math.PI / 4, d = km * 0.6 / 111;
        spots.push({ lat: c.lat + d * Math.cos(ang), lng: c.lng + d * Math.sin(ang) / Math.cos(c.lat * Math.PI / 180) });
      }
      const seen = new Map();
      const add = (name, loc, placeId) => {
        if (!name || !loc) return;
        const clean = name.replace(/\b(village|gram panchayat( office)?|gp office|panchayat office)\b/gi, '').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
        if (clean.length < 3 || /river|mahanadi|nadi\b|school|college|temple|office|bank|hospital|store|shop/i.test(clean)) return;
        const lat = loc.lat(), lng = loc.lng();
        if (hav(c.lat, c.lng, lat, lng) <= km) seen.set(clean.toLowerCase(), { name: clean, lat, lng, placeId: placeId || '' });
      };
      const text = async (q, sp) => {
        try {
          const { places } = await g.places.Place.searchByText({ textQuery: q, fields: ['displayName', 'location', 'id'], locationBias: { center: { lat: sp.lat, lng: sp.lng }, radius: Math.min(50000, km * 1000) }, maxResultCount: 20, language: 'en', region: 'in' });
          return places || [];
        } catch (e) { return []; }
      };
      const nearby = async (sp) => {
        try {
          const { places } = await g.places.Place.searchNearby({ fields: ['displayName', 'location', 'id'], locationRestriction: { center: { lat: sp.lat, lng: sp.lng }, radius: Math.min(50000, km * 1000) }, includedPrimaryTypes: ['locality'], maxResultCount: 20, language: 'en', region: 'in' });
          return places || [];
        } catch (e) { return []; }
      };
      for (const sp of spots) {
        for (const pl of await text('village', sp)) add(pl.displayName, pl.location, pl.id);
        if (sp === spots[0]) {
          for (const pl of await text('gram panchayat office', sp)) add((pl.displayName || '').includes(',') ? pl.displayName.split(',').pop() : pl.displayName, pl.location, pl.id);
          for (const pl of await nearby(sp)) add(pl.displayName, pl.location, pl.id);
        }
      }
      villagePlaces = [...seen.values()].sort((x, y) => x.name.localeCompare(y.name));
      await showMap();
      villageBox.replaceChildren(
        h('strong', {}, villagePlaces.length + ' villages and places inside ' + km + ' km (shown on the map) '),
        ...villagePlaces.map((v) => h('span', { class: 'badge' }, v.name + ' · ' + hav(c.lat, c.lng, v.lat, v.lng).toFixed(1) + ' km ',
          h('button', { class: 'btn', title: 'Send to Pending. Approve it there.', onclick: () => addPending(v) }, '+ Pending'))));
    } catch (e) { villageBox.replaceChildren(note('Google search failed. Check the key and that Places API (New) is allowed for it.')); }
  };
  const findVillages = () => { const c = centre(); if (!c) { toast('Set a centre first'); return; } loadVillages(c, Math.max(1, Number(area.radiusKm) || 1)); };
  /** Step 2 and 3 of adding an area: the picked place is the centre; ask how far deliveries go. */
  const pickArea = (name, lat, lng, placeId) => {
    pending = { name, lat, lng, placeId };
    // Instant: the picked place becomes the centre now, the map moves there, and the suggestion list closes.
    out.textContent = '';
    setCentre(lat, lng, name, placeId);
    toast('Centre set from Google: ' + name);
    stepBox.replaceChildren(
      h('div', {}, h('strong', {}, '1. Area and centre: '), name),
      h('div', { class: 'bar' }, h('strong', {}, '2. How far will we deliver from here (km)?'), locRadius),
      h('div', { class: 'bar' }, h('button', { class: 'btn', onclick: confirmArea }, 'Add this area and show villages'),
        h('button', { class: 'btn', onclick: () => { pending = null; stepBox.replaceChildren(); } }, 'Cancel')));
    stepBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const confirmArea = async () => {
    if (!pending) return;
    const km = Math.max(0.5, Number(locRadius.value) || 0);
    const p = pending;
    pending = null;
    stepBox.replaceChildren();
    area.radiusKm = km;
    radius.value = km;
    addLocation(p.name, p.lat, p.lng, p.placeId);
    setCentre(p.lat, p.lng, p.name, p.placeId);
    await loadVillages({ lat: p.lat, lng: p.lng }, km);
  };

  drawExtra();
  drawPending();
  // The card is added to the page after this returns, so wait until the map box is on screen.
  const showWhenReady = (n = 0) => (mapBox.isConnected ? showMap() : n < 50 && setTimeout(() => showWhenReady(n + 1), 100));
  showWhenReady();

  // Controls on the left, the full map beside them. On a narrow screen the map drops below.
  return h('div', { style: 'display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start' },
    h('div', { style: 'flex:1 1 320px;min-width:280px' },
      area.mapsKey ? h('div', { class: 'sub', style: 'padding:6px 0' }, 'Google Maps: connected') : h('div', { class: 'bar' }, keyBox),
      centreLine,
      h('div', { class: 'bar' }, q, h('button', { class: 'btn', onclick: go }, 'Find place')),
      out,
      stepBox,
      h('div', { class: 'bar' }, h('span', { class: 'sub' }, 'Radius (km)'), radius, h('button', { class: 'btn', onclick: findVillages }, 'Show villages in radius')),
      h('div', { class: 'bar', style: 'margin-top:10px' }, h('strong', {}, 'Accepted areas')),
      h('div', { class: 'sub' }, 'Search a place above and click it. Then enter how far we deliver. Only these areas, their PIN codes and their villages are served.'),
      locBox,
      h('div', { class: 'bar', style: 'margin-top:10px' }, h('strong', {}, 'Pending: see it on the map, then Approve')),
      pendBox,
      villageBox,
      h('div', { class: 'bar' }, addBox, h('button', { class: 'btn', onclick: addVillage }, 'Add village')),
      villageHits,
      extraBox),
    h('div', { style: 'flex:2 1 460px;min-width:320px' }, mapBox));
}

const card = (title, sub, ...kids) => h('div', { class: 'card' }, h('h2', {}, title), sub && h('p', { class: 'sub' }, sub), ...kids);

// ---------------------------------------------------------------- pages
const RECORD_PAGES = {
  orders: { title: 'Orders', cols: [['Order', (d) => d.id], ['What', (d) => d.kind], ['Items', (d) => (d.items || []).join(', ')], ['Amount', (d) => rupees(d.amount)], ['Pay', (d) => d.payment], ['Customer', (d) => d.customer]] },
  walletRequests: { title: 'Add money requests', cols: [['Request', (d) => d.id], ['Customer', (d) => d.customer], ['Amount', (d) => rupees(d.amount)], ['Paid by', (d) => d.paidBy], ['Payment ref', (d) => d.payRef]] },
  grievances: { title: 'Grievances', cols: [['Ticket', (d) => d.id], ['Topic', (d) => d.topic], ['Order', (d) => d.orderId], ['Message', (d) => d.message]] },
  returns: { title: 'Returns and refunds', cols: [['Order', (d) => d.orderId], ['Customer', (d) => [d.customer, d.phone].filter(Boolean).join(' ')], ['Reason', (d) => d.reason], ['Items', (d) => (d.items || []).join(', ')], ['Amount', (d) => rupees(d.amount)], ['Wallet transaction', (d) => d.walletTx || '—'], ['Refund ID', (d) => d.refundId || ''], ['Refunded at', (d) => (d.doneAt ? when(d.doneAt) : '')]] },
  reviews: { title: 'Ratings and reviews', cols: [['For', (d) => d.target], ['Stars', (d) => '★'.repeat(Number(d.stars) || 0)], ['Review', (d) => d.text], ['Order', (d) => d.orderId]] },
  medicineRequests: { title: 'Medicine requests', cols: [['Medicine', (d) => d.name], ['Note', (d) => d.note], ['Phone', (d) => d.phone]] },
  consults: { title: 'Doctor consults', cols: [['Patient', (d) => d.patient], ['Problem', (d) => d.problem]] },
  supportChats: { title: 'Support chats', cols: [['Topic', (d) => d.topic], ['Last message', (d) => d.last], ['Order', (d) => d.orderId], ['Rating', (d) => (d.rating ? '★'.repeat(d.rating) + (d.comment ? ' ' + d.comment : '') : '—')]] },
};

/** A chat bubble: the customer on one side, support on the other. */
/** A support-chat photo, loaded with the admin login (the image itself needs the token). */
async function supportPhoto(id) {
  const res = await fetch('/api/admin/uploads/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token.get() } });
  if (!res.ok) throw new Error('Could not load the photo');
  return URL.createObjectURL(await res.blob());
}

function chatBubble(m) {
  const img = m.photo ? h('img', { alt: 'Photo' }) : null;
  if (img) supportPhoto(m.photo).then((url) => { img.src = url; }).catch(() => { img.alt = 'Photo could not be loaded'; });
  const showText = m.text && !(m.photo && m.text === 'Photo');
  // m.me is the customer's own message.
  return h('div', { class: 'msg' + (m.me ? ' theirs' : '') },
    h('div', { class: 'bubble' + (img && !showText ? ' photo-only' : '') }, img, showText ? m.text : null),
    h('div', { class: 'meta' }, (m.me ? 'Customer · ' : 'Support · ') + m.time));
}

/** Reply to a support chat. Type a reply, or a number to send a quick reply. It joins the chat on the customer's phone. */
function replyBox(r, onSent) {
  const quick = SETTINGS.support?.quickReplies || [];
  const box = h('input', { type: 'text', placeholder: quick.length ? 'Type a reply, or a number 1 to ' + quick.length : 'Type a reply' });
  const send = async () => {
    let t = box.value.trim();
    if (/^\d+$/.test(t) && quick[Number(t) - 1]) t = quick[Number(t) - 1];
    if (!t) return;
    try {
      const res = await api('POST', '/api/admin/records/supportChats/' + r.id + '/reply', { text: t });
      r.data.log = [...(r.data.log || []), { me: false, admin: true, text: t, time: res.time }];
      box.value = '';
      onSent();
    } catch (e) { toast(e.message); }
  };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return toast('Photos must be 2 MB or less');
    try {
      const res = await fetch('/api/admin/records/supportChats/' + r.id + '/photo', {
        method: 'POST', headers: { 'Content-Type': f.type, Authorization: 'Bearer ' + token.get() }, body: f });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send the photo');
      r.data.log = [...(r.data.log || []), { me: false, admin: true, text: 'Photo', photo: data.photo, time: data.time }];
      onSent();
    } catch (e) { toast(e.message); }
  } });
  return h('div', { class: 'chat-foot' },
    quick.length ? h('div', { class: 'sub' }, 'Quick replies: tap one, or type its number') : null,
    quick.length ? h('div', { class: 'quick' }, quick.map((q, i) => h('button', { class: 'btn sm', type: 'button', onclick: () => { box.value = String(i + 1); send(); } }, h('b', {}, String(i + 1)), q))) : null,
    h('div', { class: 'chat-send' }, file,
      h('button', { class: 'btn', type: 'button', title: 'Send a photo to the customer', onclick: () => file.click() }, 'Attach photo'),
      box, h('button', { class: 'btn p', type: 'button', onclick: send }, 'Send')));
}

/** The support chat as a live conversation, with the reply box. */
function openSupportChat(r) {
  const d = h('dialog', { class: 'chat' });
  const log = r.data.log || [];
  const thread = h('div', { class: 'chat-thread' }, log.length ? log.map(chatBubble) : h('div', { class: 'empty' }, 'No messages saved for this chat'));
  const header = h('div', { class: 'chat-head' },
    h('div', { class: 'who-is' }, h('h2', {}, r.data.topic || 'Support chat'), h('div', { class: 'note' }, 'Support chat with customer')),
    h('span', { class: 'badge g' }, 'Live'),
    h('button', { class: 'btn', onclick: () => d.remove() }, 'Close'));
  d.append(
    header,
    thread,
    replyBox(r, () => { d.remove(); openSupportChat(r); }));
  d.addEventListener('cancel', () => d.remove());
  document.body.append(d);
  d.showModal();
  thread.scrollTop = thread.scrollHeight;
}


function statusBadge(s) {
  // Green done, red failed or blocked, blue on the way, purple review,
  // amber for everything still waiting.
  const tone = /Cancelled|Rejected|Declined|Failed|Blocked|Hidden|Not available/.test(s) ? 'r'
    : /Delivered|Resolved|Refunded|Done|Shown|Approved|Paid|Sent|Completed|Available$|Active|Closed/.test(s) ? 'g'
    : /On the way|Out for delivery|Assigned|Picked up|Scheduled/.test(s) ? 'b'
    : /[Rr]eview|Checking/.test(s) ? 'v' : 'a';
  return h('span', { class: 'badge ' + tone }, s);
}

async function recordsPage(kind) {
  const def = RECORD_PAGES[kind];
  const { items, statuses } = await api('GET', '/api/admin/records/' + kind);
  const riders = kind === 'orders' ? (SETTINGS.partners || []).filter((p) => p.name && p.on !== false).map((p) => p.name) : [];
  const riderCell = (r) => h('td', {}, h('select', { onchange: async (e) => {
    try { Object.assign(r, await api('PATCH', `/api/admin/records/orders/${r.id}`, { partner: e.target.value })); toast('Delivery partner saved'); } catch (err) { toast(err.message); }
  } }, h('option', { value: '' }, 'Not assigned'), [...new Set(riders.concat((r.data || {}).partner || []))].filter(Boolean).map((n) => h('option', { value: n, selected: n === (r.data || {}).partner }, n))));
  const consultCell = (r, key, hint) => h('td', {}, h(key === 'prescription' ? 'textarea' : 'input', { placeholder: hint, style: 'min-width:150px', ...(key === 'prescription' ? { rows: 2 } : { type: 'text', value: r.data[key] || '' }), onchange: async (e) => {
    try { Object.assign(r, await api('PATCH', `/api/admin/records/consults/${r.id}`, { [key]: e.target.value })); toast('Saved. The customer is told'); } catch (err) { toast(err.message); }
  } }, key === 'prescription' ? r.data[key] || '' : null));
  const consultCells = (r) => (kind === 'consults' ? [consultCell(r, 'slot', 'e.g. Today 5:30 PM'), consultCell(r, 'link', 'https:// video link'), consultCell(r, 'prescription', 'Medicines and advice')] : null);
  const chatCell = (r) => (kind === 'supportChats' ? h('td', {}, h('button', { class: 'btn sm', onclick: () => openSupportChat(r) }, 'View chat')) : null);
  let filter = '';
  let status = '';
  const tbody = h('tbody');
  const draw = () => {
    tbody.textContent = '';
    const list = items.filter((r) => (!status || r.status === status) && (!filter || JSON.stringify(r).toLowerCase().includes(filter)));
    for (const r of list) {
      const sel = h('select', { onchange: async (e) => {
        try { Object.assign(r, await api('PATCH', `/api/admin/records/${kind}/${r.id}`, { status: e.target.value })); toast('Status changed'); draw(); } catch (err) { toast(err.message); }
      } }, statuses.map((s) => h('option', { value: s, selected: s === r.status }, s)));
      const note = h('input', { type: 'text', value: r.note, placeholder: 'Note for the customer', onchange: async (e) => {
        try { await api('PATCH', `/api/admin/records/${kind}/${r.id}`, { note: e.target.value }); toast('Note saved'); } catch (err) { toast(err.message); }
      } });
      tbody.append(h('tr', {}, def.cols.map(([, f], i) => h('td', {}, String(f(r.data || {}) ?? ''),
        i === 0 && (r.data || {}).photos?.length ? h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin-top:6px' }, r.data.photos.map((id) => picture(id, 'width:56px;height:56px;object-fit:cover'))) : null)), h('td', {}, when(r.at)), h('td', {}, statusBadge(r.status)), h('td', {}, sel), kind === 'orders' ? riderCell(r) : null, consultCells(r), chatCell(r), h('td', {}, note)));
    }
    if (!list.length) tbody.append(h('tr', {}, h('td', { colspan: def.cols.length + 4, class: 'empty' }, items.length ? 'Nothing matches' : 'Nothing has come in from the app yet')));
  };
  draw();
  return card(def.title, `${items.length} in total. The app sends these in, and changing a status here shows in the customer's app.`,
    h('div', { class: 'bar' },
      h('input', { type: 'text', placeholder: 'Search', oninput: (e) => { filter = e.target.value.toLowerCase(); draw(); } }),
      h('select', { onchange: (e) => { status = e.target.value; draw(); } }, h('option', { value: '' }, 'All statuses'), statuses.map((s) => h('option', { value: s }, s))),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn', onclick: () => route() }, 'Refresh')),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, def.cols.map(([t]) => h('th', {}, t)), h('th', {}, 'When'), h('th', {}, 'Status'), h('th', {}, 'Change status'), kind === 'orders' ? h('th', {}, 'Delivery partner') : null, kind === 'consults' ? ['Time slot', 'Video link', 'Prescription'].map((t) => h('th', {}, t)) : null, kind === 'supportChats' ? h('th', {}, 'Conversation') : null, h('th', {}, 'Note'))), tbody)));
}

// In or out of stock is saved the moment it is switched. Only that one value
// is sent on top of what is already saved, so other edits wait for Save.
let stockQueue = Promise.resolve();
function instantStock(section) {
  return (row, value, onChange) => {
    stockQueue = stockQueue.then(async () => {
      const saved = clone(SETTINGS[section]);
      const item = saved.find((x) => x.id === row.id);
      if (!item) return onChange(); // Not saved yet: it goes with Save.
      item.inStock = value;
      try {
        await api('PUT', '/api/admin/settings/' + section, { value: saved, summary: (value ? 'In stock: ' : 'Out of stock: ') + row.name });
        SETTINGS[section] = saved;
        toast(row.name + (value ? ' is in stock' : ' is out of stock'));
      } catch (e) { toast(e.message); onChange(); }
    });
  };
}

/** A new dish: it is saved and shown in the app at once. */
function addDishDialog(fm) {
  if (dirty) return toast('Save or discard your other changes first');
  const menu = SETTINGS.menu;
  const unique = (k) => [...new Set(menu.map((x) => x[k]).concat(k === 'restaurant' ? (SETTINGS.restaurants || []).map((r) => r.name) : []).filter(Boolean))];
  const name = h('input', { type: 'text', maxlength: 60 });
  const restaurant = h('select', {}, unique('restaurant').map((x) => h('option', { value: x }, x)));
  const price = h('input', { type: 'number', min: 1 });
  const category = h('input', { type: 'text', list: 'categories', maxlength: 30 });
  const veg = h('select', {}, h('option', { value: 'yes' }, 'Veg'), h('option', { value: 'no' }, 'Non-veg'));
  const desc = h('textarea', { rows: 2, maxlength: 200 });
  const fmSpecial = h('select', {}, h('option', { value: 'yes' }, 'Yes'), h('option', { value: 'no' }, 'No'));
  // How many of this item one order may have. Min is the least a customer can order, Max the most.
  const minQty = h('input', { type: 'number', min: 1, max: 50, step: 1, value: 1 });
  const maxQty = h('input', { type: 'number', min: 1, max: 50, step: 1, value: 10 });
  const d = h('dialog', {});
  const field = (title, control) => h('div', { class: 'row' }, h('div', { class: 'k' }, title), control);
  // A FoodMela item (opened from the FoodMela page) has a PIN code and may have an offer.
  const pin = h('input', { type: 'text', inputmode: 'numeric', maxlength: 6, placeholder: '6 digits' });
  const offer = h('select', {}, ITEM_OFFERS.map(([value, title]) => h('option', { value }, title)));
  if (fm) { category.value = 'Foodmela'; fmSpecial.value = 'yes'; }
  const pictureInput = () => h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  // The item photo is always asked for. The hotel logo is asked for only when that hotel has none yet.
  const dishPhoto = pictureInput();
  const logo = pictureInput();
  const logoRow = field('Restaurant photo (required, this restaurant has none yet)', logo);
  const hasLogo = (name) => !!(SETTINGS.restaurants || []).find((r) => r.name === name)?.image;
  const showLogo = () => { logoRow.hidden = !!fm || hasLogo(restaurant.value); };
  restaurant.onchange = showLogo;
  showLogo();
  const add = h('button', { class: 'btn p', type: 'button', onclick: async () => {
    const title = name.value.trim();
    const cost = Math.round(Number(price.value));
    if (!title || !category.value.trim() || !(cost > 0)) return toast('Enter the name, category and price');
    const min = Math.round(Number(minQty.value));
    const max = Math.round(Number(maxQty.value));
    if (!(min >= 1 && min <= 50 && max >= 1 && max <= 50)) return toast('Min and max quantity must be from 1 to 50');
    if (min > max) return toast('Min quantity cannot be more than max quantity');
    if (fm && !/^\d{6}$/.test(pin.value.trim())) return toast('Enter the 6 digit PIN code this item is sold in');
    if (!dishPhoto.files[0]) return toast('Add a photo of the item');
    if (!logoRow.hidden && !logo.files[0]) return toast('Add the restaurant photo');
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'item';
    let id = slug;
    for (let n = 2; menu.some((x) => x.id === id); n++) id = slug + '_' + n;
    const dish = { ...(fm ? { pincode: pin.value.trim(), offer: offer.value } : {}), id, restaurant: fm ? fm.restaurant : restaurant.value, name: title, price: cost, category: category.value.trim(), veg: veg.value === 'yes',
      desc: desc.value.trim(), inStock: true, backBy: '', foodmelaSpecial: fmSpecial.value === 'yes', added: true, minQty: min, maxQty: max };
    add.disabled = true;
    try {
      await api('PUT', '/api/admin/settings/menu', { value: [...menu, dish], summary: 'Added ' + title });
    } catch (e) { toast(e.message); add.disabled = false; return; }
    // The dish is saved. Now its pictures; if one fails, say so and leave the dialog open to retry it.
    try {
      await uploadPhoto('menu', id, dishPhoto.files[0]);
      if (!logoRow.hidden) await uploadPhoto('restaurants', restaurant.value, logo.files[0]);
    } catch (e) {
      d.remove();
      route();
      alert(title + ' added, but its picture was not saved: ' + e.message + '. Add it from the Menu list.');
      return;
    }
    d.remove();
    toast(title + ' added');
    route();
  } }, 'Add item');
  d.append(h('h2', {}, fm ? 'Add FoodMela item' : 'Add new item'), ...(fm ? [field('PIN code', pin), field('Offer', offer)] : []), field('Name', name), ...(fm ? [] : [field('Restaurant', restaurant)]), field('Price (₹)', price),
    field('Category', category), h('datalist', { id: 'categories' }, unique('category').map((x) => h('option', { value: x }))),
    field('Veg or non-veg', veg), ...(fm ? [] : [field('Show in FM Special', fmSpecial)]), field('Description', desc),
    field('Min quantity per order', minQty), field('Max quantity per order', maxQty),
    field('Photo of the item (required)', dishPhoto), logoRow,
    h('div', { class: 'bar end' }, h('button', { class: 'btn', type: 'button', onclick: () => d.remove() }, 'Cancel'), add));
  d.addEventListener('cancel', () => d.remove());
  document.body.append(d);
  d.showModal();
}

/** The key a photo is saved under: a dish or product by its id, a restaurant logo by its name. */
const photoKey = (section, row) => (section === 'restaurants' ? row.name : row.id);

const PHOTO_LIMIT = 2 * 1024 * 1024;

/**
 * Every big photo is made small before it is uploaded, so customers' phones get a light
 * picture: at most 1280 pixels wide or tall, saved as WebP (JPG where the browser cannot).
 */
async function shrinkPhoto(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('This picture could not be opened. Use a JPG, PNG or WebP.'); }
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  if (scale === 1 && file.size <= 200 * 1024) { img.close(); return file; }
  const canvas = h('canvas', { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  const g = canvas.getContext('2d');
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  const save = (type) => new Promise((done) => canvas.toBlob(done, type, 0.82));
  let small = await save('image/webp');
  if (!small || small.type !== 'image/webp') {
    g.fillStyle = '#fff'; // JPG has no transparency
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    small = await save('image/jpeg');
  }
  img.close();
  // A picture that was already light stays as it is.
  if (small && small.size >= file.size && file.size <= PHOTO_LIMIT) return file;
  if (!small || small.size > PHOTO_LIMIT) throw new Error('This picture is too large. Use one under 2 MB.');
  return small;
}

/** Uploads one picture for a dish, product or restaurant logo. Returns the saved address. */
async function uploadPhoto(section, key, picked) {
  toast('Uploading the photo…');
  const file = await shrinkPhoto(picked);
  const res = await fetch('/api/admin/item-photo/' + section + '/' + encodeURIComponent(key), {
    method: 'PUT', headers: { 'Content-Type': file.type, Authorization: 'Bearer ' + token.get() }, body: file });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not upload the photo');
  return data.image;
}

/** A restaurant can be switched on only once it has a photo for customers to see. Ones already on stay on. */
function needsPhoto(list) {
  const alreadyOn = (x) => (SETTINGS.restaurants || []).some((s) => s.on !== false && (s.name === x.name || s.name === x.was));
  const r = list.find((x) => x.on !== false && !x.image && !alreadyOn(x));
  return r ? `Add a photo for ${r.name} before switching it on. To add it, first save it switched off.` : '';
}

/** Every restaurant with its picture and one button to add or change it. */
function restaurantPhotos(list, redraw) {
  const box = h('div', { class: 'photos' });
  const draw = () => {
    box.replaceChildren(...list.map((r) => {
      // The photo is saved under the restaurant's saved name, so a new or renamed one is saved first.
      const saved = (SETTINGS.restaurants || []).some((x) => x.name === r.name);
      const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          r.image = await uploadPhoto('restaurants', r.name, f);
          SETTINGS.restaurants = SETTINGS.restaurants.map((x) => (x.name === r.name ? { ...x, image: r.image } : x));
          toast(`Photo saved. Customers see it for ${r.name}`);
          draw();
          redraw();
        } catch (err) { alert('Photo not saved: ' + err.message); }
      } });
      return h('div', { class: 'photo' },
        r.image ? h('img', { src: r.image, alt: r.name }) : h('div', { class: 'none' }, 'No photo yet'),
        h('b', {}, r.name),
        h('button', { class: 'btn sm' + (r.image ? '' : ' p'), type: 'button', onclick: () => (saved ? file.click() : toast('Press Save changes first, then add the photo')) }, r.image ? 'Change photo' : 'Add photo'),
        file);
    }));
    if (!list.length) box.append(h('div', { class: 'empty' }, 'No restaurants yet'));
  };
  draw();
  return card('Restaurant photos', 'Customers see this picture for the restaurant in the app. It is saved as soon as you pick it. A wide photo of the food or the shop looks best (JPG, PNG or WebP). Big pictures are made smaller automatically.', box);
}

/** A photo cell: the picture, or a button to add one. Saved at once. */
function photoCell(row, section, onChange) {
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const image = await uploadPhoto(section, photoKey(section, row), f);
      row.image = image;
      SETTINGS[section] = SETTINGS[section].map((x) => (photoKey(section, x) === photoKey(section, row) ? { ...x, image } : x));
      toast('Photo saved');
      onChange();
    } catch (err) { alert('Photo not saved: ' + err.message); }
    e.target.value = '';
  } });
  const box = h('div', { class: 'bar' }, row.image
    ? h('img', { src: row.image, alt: '', width: 44, height: 44, style: 'border-radius:8px;object-fit:cover' })
    : h('span', { class: 'note' }, 'No photo'),
    h('button', { class: 'btn sm', type: 'button', onclick: () => file.click() }, row.image ? 'Change' : 'Add photo'),
    file);
  return box;
}

const PAGES = {
  dashboard: { title: 'Dashboard', group: 'Overview', async render() {
    const s = await api('GET', '/api/admin/summary');
    const a = s.attention;
    const go = (p) => () => (location.hash = p);
    const attn = [
      ['Grievances open', a.openGrievances, 'grievances'], ['Refunds waiting', a.refundsWaiting, 'returns'], ['Medicine requests', a.medicineRequests, 'medicineRequests'],
      ['Items out of stock', a.outOfStock, 'products'], ['Restaurants closed or busy', a.restaurantsClosed, 'restaurants'], ['Support chats open', a.supportOpen, 'supportChats'],
    ];
    const app = SETTINGS.app;
    return h('div', {},
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'Orders today'), h('div', { class: 'n' }, s.ordersToday)),
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'Sales today'), h('div', { class: 'n' }, rupees(s.revenueToday))),
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'Customers'), h('div', { class: 'n' }, s.customers)),
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'Settings version'), h('div', { class: 'n' }, s.version))),
      h('div', { class: 'grid2' },
        card('Needs attention', null, attn.map(([t, n, p]) => h('div', { class: 'row', style: 'cursor:pointer', onclick: go(p) }, h('div', { class: 'k' }, t), h('span', { class: 'badge ' + (n ? 'a' : 'g') }, n)))),
        card('App right now', null,
          h('div', { class: 'row' }, h('div', { class: 'k' }, 'Accepting orders'), h('span', { class: 'badge ' + (app.acceptingOrders ? 'g' : 'r') }, app.acceptingOrders ? 'Yes' : 'No')),
          h('div', { class: 'row' }, h('div', { class: 'k' }, 'Maintenance'), h('span', { class: 'badge ' + (app.maintenanceAll ? 'r' : 'g') }, app.maintenanceAll ? 'On' : 'Off')),
          h('div', { class: 'row' }, h('div', { class: 'k' }, 'Force update'), h('span', { class: 'badge ' + (app.forceUpdate ? 'a' : 'g') }, app.forceUpdate ? `Below ${app.minVersion}` : 'Off')),
          h('div', { class: 'row' }, h('div', { class: 'k' }, 'Latest version'), h('span', { class: 'badge' }, app.latestVersion)),
          h('div', { class: 'bar', style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: go('app') }, 'Open app controls')))),
      card('Latest orders', null, s.liveOrders.length
        ? h('table', { class: 'tbl' }, h('tbody', {}, s.liveOrders.map((o) => h('tr', {}, h('td', {}, o.data.id || o.id), h('td', {}, o.data.kind || ''), h('td', {}, rupees(o.data.amount)), h('td', {}, when(o.at)), h('td', {}, statusBadge(o.status))))))
        : h('div', { class: 'empty' }, 'No orders have come in yet')));
  } },

  orders: { title: 'Orders', group: 'Orders', render: () => recordsPage('orders') },
  customers: { title: 'Customers', group: 'Orders', area: 'orders', async render() {
    const { items } = await api('GET', '/api/admin/customers');
    const panel = h('div');
    // A customer's wallet: balance, history, and adding or refunding money.
    const openWallet = async (c, cell) => {
      const url = '/api/admin/customers/' + c.id + '/wallet';
      const who = c.name || c.phone || 'this customer';
      let ref = '';
      const show = (wallet) => {
        const amount = h('input', { type: 'number', min: 1, step: 'any', placeholder: 'Amount ₹', style: 'width:120px' });
        const reason = h('input', { type: 'text', maxlength: 80, placeholder: 'Reason, the customer sees it', style: 'flex:1;min-width:180px' });
        // One ref for one intended payment: a retry after a failure cannot pay twice.
        ref = 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        const send = (type, label) => h('button', { class: 'btn' + (type === 'add' ? ' p' : type === 'cut' ? ' d' : ''), type: 'button', onclick: async (e) => {
          const value = Number(amount.value);
          if (!(value > 0)) { toast('Enter the amount.'); return; }
          if (!reason.value.trim()) { toast('Write the reason.'); return; }
          if (!confirm(`${label} ${rupees(value)} ${type === 'cut' ? 'from' : 'to'} ${who}'s wallet?`)) return;
          e.target.disabled = true;
          try {
            const next = await api('POST', url, { type, amount: value, reason: reason.value.trim(), ref });
            c.wallet = next.balance;
            cell.textContent = rupees(next.balance);
            show(next);
            toast('Done. The customer is told.');
          } catch (err) { toast(err.message); e.target.disabled = false; }
        } }, label);
        panel.replaceChildren(card(`Wallet of ${who}: ${rupees(wallet.balance)}`, 'The wallet changes at once and the customer gets a notification.',
          h('div', {},
            h('div', { class: 'bar' }, amount, reason, send('add', 'Add money'), send('refund', 'Refund'), send('cut', 'Cut money'), h('button', { class: 'btn', type: 'button', onclick: () => panel.replaceChildren() }, 'Close')),
            wallet.history.length
              ? h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
                h('thead', {}, h('tr', {}, ['When', 'What', 'Amount'].map((t) => h('th', {}, t)))),
                h('tbody', {}, wallet.history.map((x) => h('tr', {}, h('td', {}, when(x.at)), h('td', {}, x.title), h('td', {}, rupees(x.amount)))))))
              : h('div', { class: 'empty' }, 'No wallet entries yet'))));
        panel.scrollIntoView({ behavior: 'smooth' });
      };
      try { show(await api('GET', url)); } catch (e) { toast(e.message); }
    };
    const walletCells = (c) => {
      const cell = h('span', {}, rupees(c.wallet));
      return h('td', {}, cell, ' ', h('button', { class: 'btn sm', type: 'button', onclick: () => openWallet(c, cell) }, 'Wallet'));
    };
    const row = (c) => h('tr', {}, h('td', {}, c.name || 'No name yet'), walletCells(c), h('td', {}, c.phone || ''), h('td', {}, c.city || ''), h('td', {}, c.orders), h('td', {}, rupees(c.spent)), h('td', {}, c.appVersion || ''), h('td', {}, when(c.lastSeen)),
      h('td', {}, tog(!!c.noCod, async (v) => { try { await api('PATCH', '/api/admin/customers/' + c.id, { noCod: v }); toast('Saved'); } catch (e) { toast(e.message); } })),
      h('td', {}, tog(!!c.blocked, async (v) => { try { await api('PATCH', '/api/admin/customers/' + c.id, { blocked: v }); toast('Saved'); } catch (e) { toast(e.message); } })));
    const body = h('tbody', {});
    const draw = (list, none) => body.replaceChildren(...(list.length ? list.map(row) : [h('tr', {}, h('td', { colspan: 10, class: 'empty' }, none))]));
    // Searches every customer on the server, a moment after typing stops. Only the latest answer is shown.
    let timer, latest = 0;
    const search = h('input', { type: 'search', placeholder: 'Search by name or phone number', style: 'width:100%;max-width:340px;margin-bottom:10px', oninput: () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const mine = ++latest, q = search.value.trim();
        try {
          const found = (await api('GET', '/api/admin/customers' + (q ? '?q=' + encodeURIComponent(q) : ''))).items;
          if (mine === latest) draw(found, q ? 'No customer matches' : 'No customers yet');
        } catch (e) { toast(e.message); }
      }, 300);
    } });
    draw(items, 'No customers yet');
    return h('div', {}, panel, card('Customers', 'Everyone whose app has talked to the server.', h('div', {}, search, h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, ['Name', 'Wallet', 'Phone', 'City', 'Orders', 'Spent', 'App version', 'Last seen', 'No cash on delivery', 'Blocked'].map((t) => h('th', {}, t)))),
      body)))));
  } },
  returns: { title: 'Returns and refunds', group: 'Orders', render: () => returnsPage() },
  walletRequests: { title: 'Add money requests', group: 'Orders', render: () => recordsPage('walletRequests') },

  restaurants: { title: 'Restaurants', group: 'Catalogue', render: () => settingsPage(['restaurants'], (w, m) => {
    w.restaurants.forEach((r) => { r.pincode ??= ''; r.lat ??= 0; r.lng ??= 0; r.deliveryKm ??= 0; r.was = r.name; });
    const columns = ['name', 'pincode', ...new Set(w.restaurants.concat(TEMPLATES.restaurants()).flatMap((r) => Object.keys(r)))]
      .filter((k, i, all) => k !== 'was' && k !== 'image' && k !== 'placeId' && k !== 'address' && all.indexOf(k) === i);
    // The logo is saved at once, like a dish photo, under the restaurant's name.
    columns.push('image');
    const editorBox = h('div');
    const drawEditor = () => editorBox.replaceChildren(listEditor(w.restaurants, m('restaurants'), { template: TEMPLATES.restaurants, columns, photo: 'restaurants' }));
    drawEditor();
    return h('div', {},
      restaurantPhotos(w.restaurants, drawEditor),
      card('Restaurants', 'A restaurant shows only to customers at its PIN code. Turn it off to hide it. Closed today shows the closed message in the app. Its photo is saved as soon as you pick it. Lat and Lng are where the restaurant is (0 means not set): delivery is priced by road from there to the customer\'s saved address. Delivery km is the farthest it delivers by road (0 means no limit of its own).', editorBox));
  }, { restaurants: needsPhoto }) },
  restaurantHubs: { title: 'Restaurant hubs', group: 'Catalogue', area: 'restaurants', render: () => settingsPage(['restaurants'], (w, m) => {
    w.restaurants.forEach((r) => { r.lat ??= 0; r.lng ??= 0; r.was = r.name; });
    // The PIN code is picked first, then only its restaurants are shown.
    // A restaurant can serve several PIN codes; '' stands for none.
    const pinsOf = (r) => String(r.pincode || '').split(/[\s,]+/).filter(Boolean);
    const at = (pin) => w.restaurants.filter((r) => (pin ? pinsOf(r).includes(pin) : !pinsOf(r).length));
    const changed = m('restaurants');
    let picked = null;
    const top = h('div'), box = h('div');
    const name = h('input', { type: 'text', placeholder: 'Hotel name', style: 'flex:1;min-width:160px' });
    const code = h('input', { type: 'text', placeholder: 'PIN code', inputmode: 'numeric', maxlength: 6, style: 'width:110px' });
    // Add a hotel: Google is searched for it first. When it is not there, "Add in your way" takes a
    // nearby place from Google, and that place counts as the hotel's location.
    const results = h('div');
    const typed = () => {
      const n = name.value.trim(), pin = code.value.trim();
      if (!n) { toast('Type the hotel name.'); return null; }
      if (!/^[1-9]\d{5}$/.test(pin)) { toast('A PIN code is 6 digits.'); return null; }
      if (w.restaurants.some((r) => r.name.trim().toLowerCase() === n.toLowerCase())) { toast('A hotel with this name is already there.'); return null; }
      return { n, pin };
    };
    const addAt = (place, isNear) => {
      const hotel = typed();
      if (!hotel) return;
      const found = [place.displayName, place.formattedAddress].filter(Boolean).join(', ');
      w.restaurants.push({ ...TEMPLATES.restaurants(), name: hotel.n, pincode: hotel.pin,
        lat: Number(place.location.lat().toFixed(6)), lng: Number(place.location.lng().toFixed(6)),
        placeId: place.id, address: isNear ? 'Near ' + found : place.formattedAddress || '' });
      changed();
      name.value = '';
      results.replaceChildren();
      picked = hotel.pin;
      draw();
      toast(`${hotel.n} added, switched off. Press Save changes.`);
    };
    // Shows Google's places for [text] in [into]; picking one adds the hotel there.
    const search = async (text, into, isNear) => {
      const area = SETTINGS.areas || {};
      if (!area.mapsKey) { into.replaceChildren(h('div', { class: 'sub' }, 'Add the Google Maps key under Delivery areas first.')); return false; }
      into.replaceChildren(h('div', { class: 'sub' }, 'Searching Google…'));
      try {
        const g = await loadGoogleMaps(area.mapsKey);
        const request = { textQuery: text, fields: ['displayName', 'location', 'id', 'formattedAddress'], maxResultCount: 5, language: 'en', region: 'in' };
        if (Number(area.lat) || Number(area.lng)) request.locationBias = { center: { lat: Number(area.lat), lng: Number(area.lng) }, radius: 50000 };
        const places = ((await g.places.Place.searchByText(request)).places || []).filter((pl) => pl.location);
        into.replaceChildren(...places.map((pl) => h('div', { class: 'bar', style: 'width:100%' },
          h('button', { class: 'btn', type: 'button', style: 'text-align:left;flex:1', onclick: () => addAt(pl, isNear) },
            h('strong', {}, pl.displayName || ''), h('br'), h('span', { class: 'sub' }, pl.formattedAddress || '')))));
        if (!places.length) into.replaceChildren(h('div', { class: 'sub' }, 'Google found nothing.'));
        return true;
      } catch (e) {
        into.replaceChildren(h('div', { class: 'sub' }, 'Google search failed. Check the key and your internet.'));
        return false;
      }
    };
    const ownWay = () => {
      const near = h('input', { type: 'text', placeholder: 'Nearby place, e.g. bus stand or school', style: 'flex:1;min-width:160px' });
      const nearResults = h('div');
      const find = () => (near.value.trim() ? search(near.value.trim(), nearResults, true) : toast('Type a nearby place.'));
      near.onkeydown = (e) => { if (e.key === 'Enter') find(); };
      return h('div', {},
        h('div', { class: 'sub', style: 'margin:8px 0 4px' }, 'Type a place close to the hotel and pick it. It is taken as the hotel\'s location.'),
        h('div', { class: 'bar' }, near, h('button', { class: 'btn', type: 'button', onclick: find }, 'Find nearby place')),
        nearResults);
    };
    const add = async () => {
      const hotel = typed();
      if (!hotel) return;
      const list = h('div');
      const way = h('div');
      results.replaceChildren(list, way);
      if (!(await search(hotel.n, list, false))) return;
      way.replaceChildren(h('button', { class: 'btn', type: 'button', style: 'margin-top:8px', onclick: () => way.replaceChildren(ownWay()) }, 'Add in your way'));
    };
    name.onkeydown = (e) => { if (e.key === 'Enter') add(); };
    const remove = (r) => {
      if (!confirm(`Remove ${r.name} from every PIN code? Its dishes stay in the Menu list.`)) return;
      w.restaurants.splice(w.restaurants.indexOf(r), 1);
      changed();
      draw();
      toast(`${r.name} removed. Press Save changes.`);
    };
    const draw = () => {
      const pins = [...new Set(w.restaurants.flatMap((r) => (pinsOf(r).length ? pinsOf(r) : [''])))].sort();
      if (!pins.includes(picked)) picked = null;
      top.replaceChildren(h('select', { onchange: (e) => { picked = e.target.value === 'none' ? null : pins[Number(e.target.value)]; code.value = picked || ''; draw(); } },
        h('option', { value: 'none' }, 'Choose a PIN code'),
        pins.map((pin, i) => h('option', { value: i, selected: pin === picked }, (pin || 'No PIN code') + ' (' + at(pin).length + ')'))));
      if (picked === null) { box.replaceChildren(); return; }
      const list = at(picked);
      box.replaceChildren(
        card('Hotels at this PIN code', 'Removing takes effect when you press Save changes.',
          h('div', {}, list.map((r) => h('div', { class: 'bar', style: 'justify-content:space-between' },
            h('strong', {}, r.name),
            h('button', { class: 'btn sm d', type: 'button', onclick: () => remove(r) }, 'Remove hotel'))))),
        card('Where each restaurant is', 'Each restaurant\'s own name is searched on Google, with the town added. Click the right place and its coordinates are filled in for you. Check the distance shown against where the restaurant really is. Orders from a restaurant with no location cannot be placed with a saved address.',
          restaurantLocationFinder(list, changed, () => {})));
    };
    draw();
    return h('div', {},
      card('PIN code', 'Pick a PIN code to see its hotels.', top),
      card('Add a hotel', 'Type the name and PIN code, then pick the hotel from Google. It is added switched off: add its photo and switch it on under Restaurants.',
        h('div', {}, h('div', { class: 'bar' }, name, code, h('button', { class: 'btn p', type: 'button', onclick: add }, 'Add hotel')), results)),
      box);
  }, { restaurants: needsPhoto }) },
  foodmelaItems: { title: 'FoodMela', group: 'Catalogue', area: 'menu', render: () => settingsPage(['menu'], (w, m) => {
    w.menu.forEach((x) => { x.pincode ??= ''; x.offer ??= ''; });
    const mine = (x) => x.foodmelaSpecial === true;
    const pinsOf = (x) => String(x.pincode || '').match(/\d{6}/g) || [];
    const pins = [...new Set(w.menu.filter(mine).flatMap(pinsOf))].sort();
    const kitchen = (SETTINGS.restaurants || []).find((r) => /^foodmela kitchen$/i.test(r.name));
    const warning = !kitchen ? 'Add a restaurant named Foodmela Kitchen under Restaurants, or these items cannot be delivered.'
      : kitchen.on === false ? 'Foodmela Kitchen is switched off under Restaurants, so these items cannot be ordered.'
      : !(Number(kitchen.lat) && Number(kitchen.lng)) ? 'Set the location of Foodmela Kitchen under Restaurant hubs, or orders to a saved address are refused.' : '';
    // "All" first, then one choice per PIN code.
    const filter = { 'All PIN codes': mine };
    for (const pin of pins) filter['PIN code ' + pin] = (x) => mine(x) && pinsOf(x).includes(pin);
    return h('div', {},
      card('FoodMela items', 'What you add here shows on the FoodMela tab of the app, only to customers in its PIN code. An item with an offer also shows on the Offers screen. Changes need Save.',
        h('div', {}, warning && h('p', { class: 'muted' }, warning),
          h('div', { class: 'bar end' }, h('button', { class: 'btn p', type: 'button', onclick: () => addDishDialog({ restaurant: kitchen ? kitchen.name : 'Foodmela Kitchen' }) }, '+ Add FoodMela item')),
          listEditor(w.menu, m('menu'), { columns: ['name', 'price', 'offer', 'pincode', 'inStock', 'veg', 'image'], photo: 'menu', remove: true, filter,
            labelled: { offer: ITEM_OFFERS }, yesNo: { veg: ['Veg', 'Non-veg'] }, stock: instantStock('menu') }))));
  }) },
  menu: { title: 'Menu', group: 'Catalogue', render: () => settingsPage(['menu'], (w, m) => {
    // Menus saved before this field existed still get its column.
    w.menu.forEach((x) => { x.backBy ??= ''; });
    // The id is kept for photos and orders, but hidden: older dishes have random ids like cp1792649132639.
    // Dishes saved before min and max existed get 1 and 50, which is what the app uses for them.
    w.menu.forEach((x) => { x.minQty ??= 1; x.maxQty ??= 50; x.offer ??= ''; });
    const columns = [...new Set(w.menu.flatMap((r) => Object.keys(r)))].filter((k) => !['id', 'backBy', 'added', 'desc', 'image', 'bogo'].includes(k));
    if (columns.includes('name')) { columns.splice(columns.indexOf('name'), 1); columns.unshift('name'); }
    columns.splice(columns.indexOf('inStock') + 1, 0, 'backBy');
    // Min and max sit right after the price.
    for (const k of ['maxQty', 'minQty']) { const at = columns.indexOf(k); if (at > -1) columns.splice(at, 1); }
    columns.splice(columns.indexOf('price') + 1, 0, 'minQty', 'maxQty', 'offer');
    columns.push('image');
    return card('Menu items', 'Stock changes reach phones at once. Other changes need Save. "Back by" shows on out of stock dishes, for example 6 PM.',
      h('div', { class: 'bar end' }, h('button', { class: 'btn p', type: 'button', onclick: () => addDishDialog() }, '+ Add new item')),
      listEditor(w.menu, m('menu'), { columns, photo: 'menu', readOnly: ['id'], remove: true, labelled: { offer: ITEM_OFFERS },
        choices: { restaurant: [...new Set((SETTINGS.restaurants || []).map((r) => r.name).concat(w.menu.map((x) => x.restaurant)).filter(Boolean))] }, yesNo: { veg: ['Veg', 'Non-veg'] }, stock: instantStock('menu'),
        filter: { 'All items': () => true, Veg: (x) => x.veg, 'Non-veg': (x) => !x.veg } }));
  }) },
  products: { title: 'Grocery and pharmacy', group: 'Catalogue', render: () => settingsPage(['products'], (w, m) => {
    w.products.forEach((x) => { x.offer ??= ''; });
    return card('Products', 'Change prices and stock. "Back by" shows on out of stock items. An offer comes off the price in the cart.', listEditor(w.products, m('products'), { stock: instantStock('products'), photo: 'products', readOnly: ['id', 'section', 'name', 'unit', 'category'], labelled: { offer: ITEM_OFFERS } }));
  }) },
  foodmelaTab: { title: 'Foodmela tab', group: 'Catalogue', render: () => settingsPage(['foodmelaTab'], (w, m) =>
    card('Foodmela tab', 'Titles for the Foodmela tab in the app. The dishes come from the Menu page: the ones with FM Special turned on.',
      // The old under-49, under-99 and 1+1 titles stay saved for older apps, but are not shown.
      objectEditor(w.foodmelaTab, m('foodmelaTab'), ['u49Title', 'u49Subtitle', 'u99Title', 'u99Subtitle', 'bogoTitle', 'bogoSubtitle']))) },
  serviceGroups: { title: 'Services', group: 'Catalogue', render: () => settingsPage(['serviceGroups'], (w, m) => {
    const box = h('div');
    const draw = () => { box.textContent = ''; box.append(listEditor(w.serviceGroups, m('serviceGroups'), {})); };
    draw();
    return card('Service groups', 'Turn a group off to hide it in the app. Open a group to see its services.',
      h('div', { class: 'bar', style: 'margin-bottom:10px' }, h('button', { class: 'btn p', type: 'button', onclick: () => addServiceDialog(w.serviceGroups, m('serviceGroups'), draw) }, '+ Add service')),
      box);
  }) },
  servicePrices: { title: 'Service prices', group: 'Catalogue', area: 'serviceGroups', render: () => settingsPage(['servicePrices'], (w, m) =>
    card('Service prices', 'Set the starting price of any service or service option by its name. Others keep their app price.', listEditor(w.servicePrices, m('servicePrices'), { template: TEMPLATES.servicePrices }))) },

  rides: { title: 'Rides', group: 'Services', render: () => settingsPage(['rides'], (w, m) => card('Rides', 'Fares and rules for bike, auto and cab.', objectEditor(w.rides, m('rides')))) },
  consult: { title: 'Doctor consult', group: 'Services', render: () => settingsPage(['consult'], (w, m) => card('Doctor consult', null, objectEditor(w.consult, m('consult')))) },
  medicineRequests: { title: 'Medicine requests', group: 'Services', render: () => recordsPage('medicineRequests') },
  consults: { title: 'Consult requests', group: 'Services', render: () => recordsPage('consults') },

  areas: { title: 'Delivery areas', group: 'Delivery', render: () => settingsPage(['areas'], (w, m) => {
    const box = h('div');
    // The map key and the extra villages have their own boxes in the card below.
    const draw = () => box.replaceChildren(objectEditor(w.areas, m('areas'), ['mapsKey', 'villages', 'locations', 'pendingVillages', 'lat', 'lng', 'centerName', 'centerPlaceId']));
    draw();
    return card('Delivery centre and radius', 'Deliveries start at the centre. A drop farther than the radius is refused at checkout. Leave the centre at 0, 0 to deliver anywhere.',
      placeFinder(w.areas, m('areas'), draw), box);
  }) },

  pinCategories: { title: 'Categories by PIN code', group: 'Delivery', render: () => settingsPage(['pinCategories'], (w, m) => {
    // Every category is on for a PIN unless its box is cleared here.
    const cats = ['Food', 'Grocery', 'Services', 'Pharmacy', 'Ride'];
    const mark = m('pinCategories');
    const box = h('div');
    const draw = () => {
      box.textContent = '';
      w.pinCategories.forEach((row, i) => {
        const pinInput = h('input', { type: 'text', value: row.pincode, placeholder: 'PIN code, e.g. 767018', maxlength: 6, inputmode: 'numeric', oninput: (e) => { row.pincode = e.target.value.trim(); mark(); } });
        const boxes = cats.map((c) => h('label', {},
          h('input', { type: 'checkbox', checked: !row.off.includes(c), onchange: (e) => {
            row.off = e.target.checked ? row.off.filter((x) => x !== c) : [...row.off, c];
            mark();
          } }), c));
        box.append(h('div', { class: 'pinrow' }, pinInput, h('div', { class: 'cats' }, ...boxes),
          h('button', { class: 'btn', type: 'button', onclick: () => { w.pinCategories.splice(i, 1); mark(); draw(); } }, 'Remove this PIN code')));
      });
      if (!w.pinCategories.length) box.append(h('p', { class: 'sub' }, 'Nothing switched off. Every category is on everywhere.'));
    };
    draw();
    return card('Switch categories off in one PIN code',
      'Tick a category to keep it on in that PIN code; clear it to switch it off there. A switched-off category is hidden in the app and refused at checkout for that PIN.',
      h('div', { class: 'bar', style: 'margin-bottom:10px' }, h('button', { class: 'btn p', type: 'button', onclick: () => { w.pinCategories.push({ pincode: '', off: [] }); mark(); draw(); } }, '+ Add PIN code')),
      box,
      // The bar at the bottom is far away on a phone, so Save is here too.
      h('button', { class: 'btn p', type: 'button', onclick: () => {
        const b = document.querySelector('.savebar:not([hidden]) .btn.p');
        if (b) b.click(); else toast('Nothing to save yet. Change a tick first.');
      } }, 'Save changes'));
  }) },
  hours: { title: 'Opening hours', group: 'Delivery', render: () => settingsPage(['hours', 'hoursRules'], (w, m) => h('div', {},
    card('Hours rules', 'When "Closing soon" shows, when orders stop before closing, and whether closed restaurants take scheduled orders.', objectEditor(w.hoursRules, m('hoursRules'))),
    card('Weekly hours', 'A restaurant with no hours is open all day. Write slots like 11:00-15:30, 19:00-23:00. A slot can end after midnight (19:00-01:00). Leave a day empty to close it.',
      hoursEditor(w.hours, (SETTINGS.restaurants || []).map((r) => r.name), m('hours'))))) },
  helpChat: { title: 'Guided help chat', group: 'Support', render: () => settingsPage(['helpChat', 'helpProblems'], (w, m) => h('div', {},
    card('Help chat', 'The chat that helps with a problem on an order, and when it hands over to a person.', objectEditor(w.helpChat, m('helpChat'))),
    card('Problems customers can pick', 'Each problem has its own limits, photo rules and the fixes offered.', objectList(w.helpProblems, m('helpProblems'))))) },
  // The Refund rules page itself is in refunds.js.
  refundProtection: { title: 'Refund protection', group: 'Support', render: () => settingsPage(['refundProtection'], (w, m) =>
    card('Refund protection', 'Checks against refund abuse, and what happens at each risk level.', deepEditor(w.refundProtection, m('refundProtection')))) },
  adminChat: { title: 'Chat with customers', group: 'Support', area: 'supportChats', render: () => chatPage(false) },
  riderChat: { title: 'Rider support', group: 'Support', area: 'supportChats', render: () => chatPage(true) },
  supportChats: { title: 'Support chats', group: 'Support', render: () => recordsPage('supportChats') },
  grievances: { title: 'Grievances', group: 'Support', render: () => recordsPage('grievances') },
  reviews: { title: 'Ratings and reviews', group: 'Support', render: () => recordsPage('reviews') },
  supportSettings: { title: 'Support settings', group: 'Support', area: 'support', render: () => settingsPage(['support', 'ratings', 'refunds'], (w, m) => h('div', {},
    card('Support chat', null, objectEditor(w.support, m('support'))),
    card('Ratings', null, objectEditor(w.ratings, m('ratings'))),
    card('Cancel and refund rules', null, objectEditor(w.refunds, m('refunds'))))) },

  promoCodes: { title: 'Promo codes', group: 'Marketing', render: () => settingsPage(['promoCodes'], (w, m) =>
    card('Promo codes', 'Codes that are off or past their end date show as expired in the app. End date looks like 2026-12-31.', listEditor(w.promoCodes, m('promoCodes'), { template: TEMPLATES.promoCodes }))) },
  home: { title: 'Home and banners', group: 'Marketing', render: () => settingsPage(['home', 'banners', 'announcements'], (w, m) => h('div', {},
    card('Home screen', null, objectEditor(w.home, m('home'))),
    card('Banners', 'Only banners that are on show in the app.', listEditor(w.banners, m('banners'), { template: TEMPLATES.banners })),
    card('Announcements', 'A message shown once when the app opens.', listEditor(w.announcements, m('announcements'), { template: TEMPLATES.announcements })))) },
  offers: { title: 'Offers', group: 'Marketing', render: () => settingsPage(['offers', 'offersSettings'], (w, m) => h('div', {},
    offerAnimations(),
    // The discount rules taken off the bill. Kept, but out of the way.
    h('details', {}, h('summary', {}, 'Discount offers on the Offers screen'),
      card('Offers screen', null, objectEditor(w.offersSettings, m('offersSettings'))),
      card('Offers', 'Each offer shows on the Offers screen and opens what it points to. End date looks like 2026-12-31T23:59:00. No PIN codes means everywhere.',
        objectList(w.offers, m('offers'), TEMPLATES.offers))))) },
  inbox: { title: 'Notification inbox', group: 'Marketing', render: () => settingsPage(['inbox'], (w, m) =>
    card('Notification inbox', 'The list customers see under Notifications. Time looks like 2026-12-15T19:30:00+05:30. No PIN codes means everyone.',
      objectList(w.inbox, m('inbox'), TEMPLATES.inbox))) },
  sendOffer: { title: 'Send an offer', group: 'Marketing', area: 'notifications', render: sendOfferPage },
  notifications: { title: 'Notifications', group: 'Marketing', render: () => settingsPage(['notifications'], (w, m) =>
    card('Automatic notifications', 'Which updates the app sends to people.', objectEditor(w.notifications, m('notifications')))) },
  animations: { title: 'Animations', group: 'Marketing', render: animationsPage },

  app: { title: 'App controls', group: 'Settings', render: () => settingsPage(['app', 'features'], (w, m) => h('div', {},
    card('Maintenance', null, objectEditor(w.app, m('app'), Object.keys(w.app).filter((k) => !k.startsWith('maintenance')))),
    card('Orders', null, objectEditor(w.app, m('app'), Object.keys(w.app).filter((k) => !['acceptingOrders', 'comeBackAt', 'scheduledWhenClosed', 'restaurantClosedScreen', 'cancelWindowMin', 'codOn', 'codLimit'].includes(k)))),
    card('App updates', null, objectEditor(w.app, m('app'), Object.keys(w.app).filter((k) => !['latestVersion', 'minVersion', 'forceUpdate', 'updatePrompt', 'updateUrl', 'updateTitle', 'updateMessage', 'configRefreshSeconds'].includes(k)))),
    card('No internet screen', null, objectEditor(w.app, m('app'), Object.keys(w.app).filter((k) => !k.startsWith('noInternet')))),
    card('Features', 'Turn parts of the app on or off.', objectEditor(w.features, m('features'))))) },
  money: { title: 'Fees and charges', group: 'Settings', render: () => settingsPage(['money'], (w, m) =>
    card('Fees and charges', 'Used for every bill in the app.', objectEditor(w.money, m('money')))) },
  payments: { title: 'Payments', group: 'Settings', render: () => settingsPage(['payments'], (w, m) => h('div', {},
    card('Ways to pay', 'Turn a way to pay off to hide it in the app. Cash on delivery also needs its switch and limit in App controls.',
      objectEditor(w.payments, m('payments'), ['upiTimeoutSec', 'walletMinAdd', 'walletMaxAdd', 'walletMaxBalance', 'addMoneyNeedsApproval'])),
    card('Wallet', null, objectEditor(w.payments, m('payments'), ['upi', 'card', 'netbanking', 'cod', 'wallet'])))) },
  team: { title: 'Admin team', group: 'Settings', render: teamPage },
  log: { title: 'Change log', group: 'Settings', area: '*any', async render() {
    const { items } = await api('GET', '/api/admin/log');
    return card('Change log', 'The last 200 changes made in this panel.', h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['When', 'Who', 'Where', 'What'].map((t) => h('th', {}, t)))),
      h('tbody', {}, items.length ? items.map((l) => h('tr', {}, h('td', {}, when(l.at)), h('td', {}, l.by), h('td', {}, words(l.section)), h('td', {}, l.summary))) : h('tr', {}, h('td', { colspan: 4, class: 'empty' }, 'No changes yet')))));
  } },
  account: { title: 'My account', group: null, area: '*any', render: accountPage },
};

const pictures = new Map();
/** A picture a customer or the admin sent. It needs the sign in header, so it cannot be a plain image link. */
function picture(id, size = 'max-width:220px;max-height:260px') {
  const img = h('img', { alt: 'Photo', style: size + ';border-radius:10px;cursor:pointer;display:block' });
  if (!pictures.has(id)) {
    pictures.set(id, fetch('/api/admin/uploads/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token.get() } })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('Photo not found'))))
      .then((b) => URL.createObjectURL(b)));
  }
  pictures.get(id).then((url) => { img.src = url; img.onclick = () => window.open(url); })
    .catch(() => { pictures.delete(id); img.alt = 'Could not load the photo'; });
  return img;
}

/** "Chat with Admin": who wrote, and the conversation with a reply box. */
// An offer on one item: the customer's notification opens that item.
async function sendOfferPage() {
  const { settings } = await api('GET', '/api/admin/settings');
  const kitchens = settings.restaurants.filter((r) => r.on !== false);
  const option = (value, label) => h('option', { value }, label);
  const kind = h('select', {}, option('dish', 'Restaurant or hotel dish'), option('grocery', 'Grocery item'), option('pharmacy', 'Pharmacy item'));
  const restaurant = h('select', {}, kitchens.map((r) => option(r.name, r.pincode ? `${r.name} (${r.pincode})` : `${r.name} (no PIN code)`)));
  const item = h('select', {});
  const title = h('input', { type: 'text', placeholder: 'Title, e.g. 50% off on Chicken Biriyani', maxlength: 50 });
  const message = h('input', { type: 'text', placeholder: 'Message, e.g. Today only. Tap to order.', maxlength: 150 });
  const badge = h('input', { type: 'text', placeholder: 'Big text on the picture (optional)', maxlength: 12 });
  const offer = h('select', {}, ITEM_OFFERS.map(([value, title]) => option(value, value ? title : 'No price change')));
  offer.onchange = () => { badge.value = offer.value ? ITEM_OFFERS.find((o) => o[0] === offer.value)[1].toUpperCase() : ''; };
  const phone = h('input', { type: 'tel', placeholder: 'Your customer phone number, to try it', maxlength: 10 });
  const items = () => kind.value === 'dish'
    ? settings.menu.filter((m) => m.restaurant === restaurant.value)
    : settings.products.filter((p) => String(p.section).toLowerCase() === kind.value);
  const fill = () => {
    restaurant.hidden = kind.value !== 'dish';
    const list = items();
    item.replaceChildren(...(list.length
      ? list.map((x) => option(x.id, `${x.name} · ₹${x.price}${x.inStock === false ? ' (out of stock)' : ''}`))
      : [option('', 'No items here')]));
  };
  kind.onchange = fill;
  restaurant.onchange = fill;
  fill();
  const body = (extra) => ({ kind: kind.value, restaurant: restaurant.value, itemId: item.value, title: title.value, message: message.value, badge: badge.value, offer: offer.value, ...extra });
  const noPush = (r) => (r.push ? '' : ' It shows in the app\'s inbox only: phone notifications are not set up on the server yet.');
  const send = async (extra, ask) => {
    try {
      if (ask) {
        const c = await api('POST', '/api/admin/offers/send', body({ ...extra, dryRun: true }));
        if (!confirm(`Send "${title.value}" to ${c.customers} customers? ${c.phones} of them can get a phone notification. It cannot be taken back.${offer.value ? ` The item also gets "${ITEM_OFFERS.find((o) => o[0] === offer.value)[1]}" in every cart until you set it to No offer.` : ''}${noPush(c)}`)) return;
      }
      const r = await api('POST', '/api/admin/offers/send', body(extra));
      toast(`Sent to ${r.customers} customer${r.customers === 1 ? '' : 's'}.${noPush(r)}`);
    } catch (e) { toast(e.message); }
  };
  return card('Send an offer', 'Pick the item the offer is on. Tapping the notification opens that item. Choose an offer to take it off the price in carts; remove it later under Menu or Grocery and pharmacy.',
    h('div', { class: 'bar' }, kind, restaurant, item, offer),
    h('div', { class: 'bar' }, title, message, badge),
    h('div', { class: 'bar' }, phone,
      h('button', { class: 'btn', onclick: () => (phone.value ? send({ phone: phone.value }) : toast('Type the phone number first')) }, 'Test on my phone'),
      h('button', { class: 'btn p', onclick: () => send({}, true) }, 'Send to all who can order it')));
}

/** Customer "Chat with Admin" (rider = false) or "Rider support" (rider = true). */
async function chatPage(rider = false) {
  const base = rider ? '/api/admin/rider-chats' : '/api/admin/chats';
  let open = null;
  let shown = '';
  const list = h('div', {});
  // The conversation fills the screen: it grows with the window instead of staying small.
  const log = h('div', { class: 'thread' });
  const who = h('h3', {}, 'Choose a customer');
  const input = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Type your reply', style: 'width:100%;font-size:15px' });
  const send = h('button', { class: 'btn p', type: 'submit' }, 'Send');
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async () => {
    const f = file.files[0];
    file.value = '';
    if (!f || !open) return;
    attach.disabled = true;
    try {
      const res = await fetch(base + '/' + encodeURIComponent(open.userId) + '/photo', {
        method: 'POST', headers: { 'Content-Type': f.type, Authorization: 'Bearer ' + token.get() }, body: f });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send the photo');
      await refresh();
    } catch (err) { toast(err.message); }
    attach.disabled = false;
  } });
  const attach = h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Send photo');
  const form = h('form', { hidden: true, onsubmit: async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || send.disabled) return;
    send.disabled = true;
    try {
      await api('POST', base + '/' + encodeURIComponent(open.userId), { text });
      input.value = '';
      await refresh();
    } catch (err) { toast(err.message); }
    send.disabled = false;
  } }, input, file, h('div', { class: 'bar end' }, attach, send));
  const end = h('button', { class: 'btn sm', type: 'button', hidden: true, onclick: async () => {
    try {
      await api('POST', base + '/' + encodeURIComponent(open.userId) + '/end');
      toast('Chat ended');
      await refresh();
    } catch (err) { toast(err.message); }
  } }, 'End chat');
  const state = h('div', { class: 'note' });
  const choose = (c) => { open = c; shown = ''; form.hidden = false; refresh().catch((e) => toast(e.message)); };
  let customers = [];
  const picker = h('select', { onchange: () => { const c = customers.find((x) => x.userId === picker.value); if (c) choose(c); } });

  const refresh = async () => {
    const data = await api('GET', base);
    const items = data.items;
    if ((data.customers || []).length !== customers.length) {
      customers = data.customers || [];
      picker.replaceChildren(h('option', { value: '' }, 'Start a chat with…'),
        ...customers.map((c) => h('option', { value: c.userId }, [c.name, c.phone].filter(Boolean).join(' · ') || c.userId)));
    }
    list.replaceChildren(...(items.length ? items.map((c) => h('div', { class: 'row', style: 'cursor:pointer', onclick: () => choose(c) },
      h('div', { class: 'k' }, h('b', {}, c.name || c.phone || 'Customer'), h('div', { class: 'note' }, (c.fromAdmin ? 'You: ' : '') + c.last.slice(0, 60))),
      c.unread && c.userId !== open?.userId ? h('span', { class: 'badge a' }, c.unread + ' new') : h('span', { class: 'note' }, when(c.at))))
      : [h('div', { class: 'empty' }, rider ? 'No rider has written in yet.' : 'No chats yet. Choose a customer above to start one.')]));
    if (!open) return;
    const { messages } = await api('GET', base + '/' + encodeURIComponent(open.userId));
    who.textContent = [open.name, open.phone].filter(Boolean).join(' · ') || 'Customer';
    const thread = items.find((c) => c.userId === open.userId);
    end.hidden = !thread?.open;
    state.textContent = thread?.open ? 'Chat is open: the customer can reply.'
      : thread ? 'Chat ended. Send a message to open it again.' : 'Send a message to start the chat. Until then the customer cannot write.';
    const key = open.userId + ':' + messages.length;
    if (key === shown) return;
    shown = key;
    log.replaceChildren(...messages.map((m) => h('div', { class: 'msg' + (m.fromAdmin ? '' : ' theirs') },
      h('div', { class: 'bubble' }, m.photo ? picture(m.photo) : null, m.text),
      h('div', { class: 'meta' }, when(m.at)))));
    log.scrollTop = log.scrollHeight;
  };

  await refresh();
  const timer = setInterval(() => {
    if (!list.isConnected) return clearInterval(timer);
    if (!document.hidden) refresh().catch(() => {});
  }, 5000);
  // Riders start their own chat from the app, so the panel only replies.
  picker.hidden = rider;
  return h('div', { class: 'grid2' },
    card(rider ? 'Riders' : 'Customers', rider ? 'Riders write to you from the app. Reply here and end the chat when it is done.' : 'Only you can start or end a "Chat with Admin".', picker, list),
    card('Conversation', null, who, h('div', { class: 'bar' }, state, end), log, form));
}

const OFFER_PLACES = [['offerHome', 'Home'], ['offerFoodmela', 'FoodMela'], ['offerGrocery', 'Vegetables and grocery'], ['offerPharmacy', 'Pharmacy']];

/** A Lottie file shown at the top of chosen screens. Everything here saves at once. */
function offerAnimations() {
  const box = h('div');
  const draw = () => {
    const anim = SETTINGS.animations;
    const file = h('input', { type: 'file', accept: '.json,application/json' });
    const ticks = OFFER_PLACES.map(([key, title]) => ({ key, input: h('input', { type: 'checkbox' }), title }));
    const save = async (places) => {
      await api('PUT', '/api/admin/animation-places', { places });
      Object.assign(anim.places, places);
    };
    const add = h('button', { class: 'btn p', type: 'button', onclick: async () => {
      const picked = file.files[0];
      const chosen = ticks.filter((t) => t.input.checked);
      if (!picked) return toast('Choose a Lottie file first');
      if (picked.size > 2 * 1024 * 1024) return toast('The file is over 2 MB');
      if (!chosen.length) return toast('Tick where it should show');
      add.disabled = true;
      try {
        const { warning, ...item } = await api('POST', '/api/admin/animations', { name: picked.name.replace(/\.json$/i, ''), json: await picked.text(), kind: 'design' });
        anim.library.unshift(item);
        await save(Object.fromEntries(chosen.map((t) => [t.key, { anim: item.id, loop: true, on: true }])));
        toast('It now shows in the app');
        draw();
        if (warning) alert('Added, but check this animation:\n\n' + warning);
      } catch (e) { toast(e.message); add.disabled = false; }
    } }, 'Add offer');
    const rows = OFFER_PLACES.map(([key, title]) => {
      const now = anim.places[key] || { anim: '', loop: true, on: false };
      const item = anim.library.find((a) => a.id === now.anim);
      return h('tr', {}, h('td', {}, title), h('td', {}, item ? item.name : 'No file'),
        h('td', {}, item ? tog(now.on, async (on) => { try { await save({ [key]: { ...now, on } }); toast(on ? 'Showing' : 'Hidden'); draw(); } catch (e) { toast(e.message); draw(); } }) : ''),
        h('td', {}, item ? h('button', { class: 'btn sm d', type: 'button', onclick: async () => { try { await save({ [key]: { anim: '', loop: true, on: false } }); toast('Removed'); draw(); } catch (e) { toast(e.message); } } }, 'Remove') : ''));
    });
    box.replaceChildren(card('Offer animation', 'Upload a Lottie file, tick where it shows, and press Add offer. It takes space at the top of that screen only while it is on.',
      h('div', {}, h('div', { class: 'bar' }, file), h('div', { class: 'bar' }, ticks.map((t) => h('label', {}, t.input, ' ' + t.title)), add),
        h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Screen', 'File', 'On', ''].map((t) => h('th', {}, t)))), h('tbody', {}, rows)))));
  };
  draw();
  return box;
}

async function animationsPage() {
  const anim = SETTINGS.animations;
  const PLACE_NAMES = { sabkuchSplash: 'FoodMela splash', foodmelaSplash: 'Foodmela splash', homeBanner: 'Home banner', orderPlaced: 'Order placed', emptyCart: 'Empty cart', riderOnTheWay: 'Rider on the way', noInternet: 'No internet', todaySpecial: "Today's special card", offerHome: 'Offer on Home', offerFoodmela: 'Offer on FoodMela', offerGrocery: 'Offer on Grocery', offerPharmacy: 'Offer on Pharmacy' };
  const places = clone(anim.places);
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  const name = h('input', { type: 'text', placeholder: 'Name, for example Order placed tick' });
  // Design: the animation only plays. Offer: tapping it opens the chosen dish, with the offer text.
  const kind = h('select', { onchange: () => { offerBox.style.display = kind.value === 'offer' ? '' : 'none'; } },
    h('option', { value: 'design' }, 'It is a design'), h('option', { value: 'offer' }, 'It is an offer'));
  const offerText = h('input', { type: 'text', placeholder: 'For example: 30% off on biryani' });
  const menuRestaurants = [...new Set((SETTINGS.menu || []).map((m) => m.restaurant).filter(Boolean))];
  const restSel = h('select', { onchange: () => fillItems() }, menuRestaurants.map((r) => h('option', { value: r }, r)));
  const itemSel = h('select', {});
  const fillItems = () => {
    itemSel.textContent = '';
    for (const m of (SETTINGS.menu || []).filter((x) => x.restaurant === restSel.value)) itemSel.append(h('option', { value: m.id }, m.name));
  };
  fillItems();
  const offerBox = h('div', { style: 'display:none' }, h('div', { class: 'bar' }, offerText), h('div', { class: 'bar' }, restSel), h('div', { class: 'bar' }, itemSel));
  const drop = h('div', { class: 'drop', onclick: () => file.click() }, 'Choose a Lottie .json file (up to 2 MB)');
  let picked = null;
  file.addEventListener('change', () => {
    picked = file.files[0];
    if (picked) { drop.textContent = `${picked.name} (${Math.round(picked.size / 1024)} KB)`; if (!name.value) name.value = picked.name.replace(/\.json$/i, ''); }
  });
  const upload = async () => {
    if (!picked) return toast('Choose a file first');
    if (picked.size > 2 * 1024 * 1024) return toast('The file is over 2 MB');
    try {
      if (kind.value === 'offer' && !offerText.value.trim()) return toast('Write the offer text first');
      if (kind.value === 'offer' && !itemSel.value) return toast('Choose the dish this offer opens');
      const item = await api('POST', '/api/admin/animations', { name: name.value, json: await picked.text(), kind: kind.value, offerText: offerText.value, itemId: itemSel.value });
      const { warning, ...saved } = item;
      anim.library.unshift(saved);
      toast('Uploaded');
      route();
      if (warning) setTimeout(() => alert('Uploaded, but check this animation:\n\n' + warning), 100);
    } catch (e) { toast(e.message); }
  };
  const lib = anim.library.length
    ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Name', 'Size', 'Length', 'Kind', 'Added', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, anim.library.map((a) => h('tr', {}, h('td', {}, h('a', { href: `/files/animations/${a.id}.json`, target: '_blank', rel: 'noopener' }, a.name)), h('td', {}, Math.round(a.size / 1024) + ' KB'), h('td', {}, a.seconds + ' s'),
          h('td', {}, a.kind === 'offer' ? `Offer: ${a.offerText || ''}` : 'Design'), h('td', {}, when(a.addedAt)),
          h('td', {}, h('button', { class: 'btn sm d', onclick: async () => { if (!confirm(`Delete ${a.name}?`)) return; try { await api('DELETE', '/api/admin/animations/' + a.id); anim.library = anim.library.filter((x) => x.id !== a.id); toast('Deleted'); route(); } catch (e) { toast(e.message); } } }, 'Delete'))))))
    : h('div', { class: 'empty' }, 'No animations uploaded yet');
  const placeRows = Object.entries(places).map(([k, v]) => h('tr', {}, h('td', {}, PLACE_NAMES[k] || words(k)),
    h('td', {}, h('select', { onchange: (e) => (v.anim = e.target.value) }, h('option', { value: '' }, 'Built-in animation'), anim.library.map((a) => h('option', { value: a.id, selected: a.id === v.anim }, a.name)))),
    h('td', {}, tog(v.loop, (x) => (v.loop = x))), h('td', {}, tog(v.on, (x) => (v.on = x)))));
  return h('div', {},
    card('Upload a Lottie animation', 'The app downloads it the next time it opens.', h('div', { class: 'bar' }, name), h('div', { class: 'bar' }, kind), offerBox, drop, file, h('div', { class: 'bar', style: 'margin-top:12px' }, h('button', { class: 'btn p', onclick: upload }, 'Upload'))),
    card('Where each animation plays', null, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Place', 'Animation', 'Loop', 'On'].map((t) => h('th', {}, t)))), h('tbody', {}, placeRows)),
      h('div', { class: 'bar', style: 'margin-top:12px' }, h('button', { class: 'btn p', onclick: async () => { try { await api('PUT', '/api/admin/animation-places', { places }); anim.places = clone(places); toast('Saved'); } catch (e) { toast(e.message); } } }, 'Save places'))),
    card('Animation library', null, lib));
}

async function teamPage() {
  const { items, roles } = await api('GET', '/api/admin/team');
  const f = { name: h('input', { type: 'text', placeholder: 'Name' }), email: h('input', { type: 'email', placeholder: 'Email' }), password: h('input', { type: 'password', placeholder: 'First password (8+ characters)', autocomplete: 'new-password' }), role: h('select', {}, roles.map((r) => h('option', { value: r }, r))) };
  const add = async () => {
    try { await api('POST', '/api/admin/team', { name: f.name.value, email: f.email.value, password: f.password.value, role: f.role.value }); toast('Added. Share the first password with them yourself.'); route(); } catch (e) { toast(e.message); }
  };
  return h('div', {},
    card('Admin team', 'Who can sign in to this panel, and what each role can change.', h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Name', 'Email', 'Role', 'Last active', 'Active'].map((t) => h('th', {}, t)))),
      h('tbody', {}, items.map((a) => h('tr', {}, h('td', {}, a.name), h('td', {}, a.email),
        h('td', {}, h('select', { disabled: a.id === ME.id, onchange: async (e) => { try { await api('PATCH', '/api/admin/team/' + a.id, { role: e.target.value }); toast('Role changed'); } catch (err) { toast(err.message); } } }, roles.map((r) => h('option', { value: r, selected: r === a.role }, r)))),
        h('td', {}, when(a.lastActive)),
        h('td', {}, a.id === ME.id ? 'You' : tog(a.active, async (v) => { try { await api('PATCH', '/api/admin/team/' + a.id, { active: v }); toast(v ? 'Turned on' : 'Turned off and signed out'); } catch (e) { toast(e.message); } }))))))),
    card('Add someone', null, h('div', { class: 'bar' }, f.name, f.email, f.password, f.role, h('button', { class: 'btn p', onclick: add }, 'Add'))));
}

function accountPage() {
  const cur = h('input', { type: 'password', placeholder: 'Current password', autocomplete: 'current-password' });
  const next = h('input', { type: 'password', placeholder: 'New password (8+ characters)', autocomplete: 'new-password' });
  return card('My account', `${ME.name} · ${ME.email} · ${ME.role}`, h('div', { class: 'bar' }, cur, next, h('button', { class: 'btn p', onclick: async () => {
    try { const r = await api('POST', '/api/admin/password', { current: cur.value, next: next.value }); token.set(r.token); cur.value = next.value = ''; toast('Password changed'); } catch (e) { toast(e.message); }
  } }, 'Change password')));
}

// ---------------------------------------------------------------- shell
const allowed = (key) => {
  const p = PAGES[key];
  const area = p.area || key;
  if (area === '*any' || key === 'dashboard') return true;
  if (area === 'team') return ME.role === 'Super admin';
  const list = window.ROLES[ME.role] || [];
  return list.includes('*') || list.includes(area);
};

// What the page search has typed. Kept across page changes.
let navQuery = '';
// The section whose pages are listed, when picked by hand. Cleared on every page change.
let navGroup = null;

/** The pages this admin can open, by section. */
function navSections() {
  const groups = {};
  for (const [k, p] of Object.entries(PAGES)) if (p.group && allowed(k)) (groups[p.group] = groups[p.group] || []).push([k, p]);
  return groups;
}

/** The two rows of tabs. A search lists matching pages from every section. */
function drawNav(key, groupRow, pageRow) {
  const groups = navSections();
  const q = navQuery.trim().toLowerCase();
  const shownGroup = navGroup || PAGES[key].group;
  groupRow.replaceChildren(...Object.entries(groups).map(([g, list]) => {
    const on = !q && g === shownGroup;
    return h('button', { class: 'pill' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), onclick: () => {
      navQuery = '';
      const box = document.querySelector('.nav-search');
      if (box) box.value = '';
      // A section of one page opens at once; others list their pages first.
      if (list.length === 1) location.hash = list[0][0];
      navGroup = g;
      drawNav(key, groupRow, pageRow);
    } }, g);
  }));
  const pages = q
    ? Object.entries(groups).flatMap(([g, list]) => list.filter(([, p]) => p.title.toLowerCase().includes(q) || g.toLowerCase().includes(q)))
    : groups[shownGroup] || [];
  pageRow.replaceChildren(...pages.map(([k, p]) => h('a', { class: 'nav' + (k === key ? ' on' : ''), href: '#' + k, 'aria-current': k === key ? 'page' : null }, p.title)));
  if (q && !pages.length) pageRow.append(h('div', { class: 'nav-empty' }, 'No page matches'));
  // "My account" has no section.
  pageRow.hidden = !q && !pages.length;
}

/** On a narrow screen the rows scroll sideways: keep the current tab in sight. */
function showCurrentTabs() {
  for (const el of document.querySelectorAll('.pill.on, .subnav .nav.on')) {
    el.parentElement.scrollLeft = el.offsetLeft - (el.parentElement.clientWidth - el.offsetWidth) / 2;
  }
}

function shell(key, content) {
  const groupRow = h('nav', { class: 'groups', 'aria-label': 'Sections' });
  const pageRow = h('nav', { class: 'subnav', 'aria-label': 'Pages' });
  const search = h('input', {
    type: 'search', class: 'nav-search', placeholder: 'Search pages', value: navQuery, 'aria-label': 'Search pages',
    oninput: (e) => { navQuery = e.target.value; drawNav(key, groupRow, pageRow); },
    onkeydown: (e) => {
      if (e.key !== 'Enter' || !navQuery.trim()) return;
      const first = pageRow.querySelector('a.nav');
      if (!first) return;
      navQuery = '';
      e.target.value = '';
      location.hash = first.getAttribute('href');
    },
  });
  drawNav(key, groupRow, pageRow);
  const brand = h('div', { class: 'brandbar' },
    h('a', { class: 'logo', href: '#dashboard' }, h('img', { src: '/foodmela-f-logo.webp', alt: '' }), 'FoodMela Admin'), search,
    h('div', { class: 'who' }, h('a', { href: '#account' }, ME.name), h('span', { class: 'badge' }, ME.role), h('button', { class: 'btn sm', onclick: () => { token.clear(); showLogin(); } }, 'Sign out')));
  $root.replaceChildren(
    h('header', { class: 'appbar' }, brand, groupRow, pageRow),
    h('main', { class: 'page' }, h('h1', { class: 'page-title' }, PAGES[key].title), content));
  showCurrentTabs();
}

async function route() {
  let key = location.hash.slice(1) || 'dashboard';
  if (!PAGES[key] || !allowed(key)) key = 'dashboard';
  shell(key, h('div', { class: 'empty' }, 'Loading…'));
  try {
    const { settings } = await api('GET', '/api/admin/settings');
    SETTINGS = settings;
    const content = await PAGES[key].render();
    shell(key, content);
  } catch (e) {
    if (token.get()) shell(key, card('Could not load this page', e.message));
  }
}

window.addEventListener('hashchange', () => {
  if (dirty && !confirm('Leave without saving your changes?')) return;
  dirty = false;
  navGroup = null;
  route();
});
window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

function showLogin() {
  ME = null;
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username', required: true });
  const pw = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const msg = h('div', { class: 'err' });
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    msg.textContent = '';
    try {
      const r = await api('POST', '/api/admin/login', { email: email.value, password: pw.value });
      token.set(r.token);
      start();
    } catch (err) { msg.textContent = err.message; }
  } }, h('div', { class: 'logo', style: 'padding:0' }, h('img', { src: '/foodmela-f-logo.webp', alt: '' }), 'FoodMela'), h('h1', {}, 'Sign in to Admin'), h('p', {}, 'Manage the whole FoodMela app from here.'), email, pw, msg, h('button', { class: 'btn p', type: 'submit' }, 'Sign in'));
  $root.replaceChildren(h('div', { class: 'login' }, form));
}

async function start() {
  if (!token.get()) return showLogin();
  try {
    const r = await api('GET', '/api/admin/me');
    ME = r.admin;
    window.ROLES = r.roles;
    route();
  } catch { /* api() already showed the sign-in page */ }
}

// Start once every page script has added its pages.
window.addEventListener('DOMContentLoaded', start);

// Noyau de l'interface : construction du DOM (sans innerHTML pour les données), appels API,
// fenêtres, notifications, formatage, routeur.

export const $ = (sel, root = document) => root.querySelector(sel);

/* ------------------------------------------------------------------ */
/* Construction d'éléments                                             */
/* ------------------------------------------------------------------ */

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    children.unshift(props);
    props = null;
  }
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = Array.isArray(v) ? v.filter(Boolean).join(' ') : v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) if (sv !== null && sv !== undefined) el.style.setProperty(sk, String(sv));
      } else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = Boolean(v);
      else if (k === 'ref' && typeof v === 'function') v(el);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === true) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

/* ------------------------------------------------------------------ */
/* Icônes (traits 24 px)                                               */
/* ------------------------------------------------------------------ */

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  calendar: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  route: 'M5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 17h7a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h7',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  userPlus: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  stethoscope: 'M5 3v5a5 5 0 0 0 10 0V3M5 3H3M15 3h2M10 13v2a5 5 0 0 0 10 0v-2M20 11a2 2 0 1 0 0 .01',
  flask: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2zM17 14h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  shieldCheck: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  database: 'M12 2c4.97 0 9 1.34 9 3v14c0 1.66-4.03 3-9 3s-9-1.34-9-3V5c0-1.66 4.03-3 9-3zM3 5c0 1.66 4.03 3 9 3s9-1.34 9-3M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3',
  lock: 'M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V7a4 4 0 0 1 7.5-2',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  plus: 'M12 5v14M5 12h14',
  bed: 'M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9',
  moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42',
  tag: 'M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01',
  bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  trend: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  pie: 'M21.21 15.89A10 10 0 1 1 8 2.83M22 12A10 10 0 0 0 12 2v10z',
  x: 'M18 6 6 18M6 6l12 12',
  arrowLeft: 'M19 12H5M12 19l-7-7 7-7',
  check: 'M20 6 9 17l-5-5',
  checkCircle: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
  alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
  chevronRight: 'M9 18l6-6-6-6',
  chevronLeft: 'M15 18l-6-6 6-6',
  chevronDown: 'M6 9l6 6 6-6',
  menu: 'M3 12h18M3 6h18M3 18h18',
  edit: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  phone: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z',
  whatsapp: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  pill: 'M10.5 20.5a4.95 4.95 0 0 1-7-7l10-10a4.95 4.95 0 0 1 7 7zM8.5 8.5l7 7',
  heart: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  door: 'M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01M13 4.56v16.57a.5.5 0 0 1-.66.47L5 19V5.5a1 1 0 0 1 .76-.97l6.38-1.6A.75.75 0 0 1 13 3.66z',
  monitor: 'M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 21h8M12 17v4',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .67V2l-1 .67L16 1l-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5',
  ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.93 4.93l14.14 14.14',
  power: 'M18.36 6.64a9 9 0 1 1-12.73 0M12 2v10',
  smartphone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01',
  history: 'M3 3v5h5M3.05 13A9 9 0 1 0 6 5.3L3 8M12 7v5l4 2',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  hash: 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18',
  layers: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9z',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
};

export function icon(name, cls = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon ${cls}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name] || ICONS.info);
  svg.append(path);
  return svg;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

export const events = new EventTarget();

export class ApiError extends Error {
  constructor(status, body) {
    super((body && body.error) || `Erreur ${status}`);
    this.status = status;
    this.body = body || {};
  }
}

export async function api(method, url, body) {
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'same-origin',
    headers: {
      'X-PMS-Request': '1',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const type = res.headers.get('content-type') || '';
  if (type.includes('application/json')) data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/auth/login') && !url.startsWith('/auth/mfa') && !url.startsWith('/auth/password')) {
      events.dispatchEvent(new CustomEvent('auth-lost', { detail: data }));
    }
    throw new ApiError(res.status, data);
  }
  events.dispatchEvent(new Event('activity'));
  return data;
}

export const get = (url) => api('GET', url);
export const post = (url, body = {}) => api('POST', url, body);
export const patch = (url, body = {}) => api('PATCH', url, body);
export const put = (url, body = {}) => api('PUT', url, body);
export const del = (url) => api('DELETE', url);

export function qs(params) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') s.set(k, v);
  const str = s.toString();
  return str ? `?${str}` : '';
}

/* ------------------------------------------------------------------ */
/* Formatage                                                           */
/* ------------------------------------------------------------------ */

const nf = new Intl.NumberFormat('fr-FR');
export const money = (n) => `${nf.format(Math.round(Number(n) || 0)).replace(/ | /g, ' ')} FCFA`;
export const num = (n) => nf.format(Number(n) || 0).replace(/ | /g, ' ');

export function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}
export function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function fmtDate(v, opts = {}) {
  if (!v) return '—';
  const d = typeof v === 'string' && v.length === 10 ? new Date(`${v}T00:00:00Z`) : new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: opts.long ? 'long' : 'short', year: opts.noYear ? undefined : 'numeric', weekday: opts.weekday ? 'long' : undefined });
}
export function fmtDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return `${d.toLocaleDateString('fr-FR', { timeZone: 'Africa/Dakar', day: '2-digit', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Dakar', hour: '2-digit', minute: '2-digit' })}`;
}
export function fmtTime(v) {
  if (!v) return '';
  return new Date(v).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Dakar', hour: '2-digit', minute: '2-digit' });
}
export function relTime(v) {
  if (!v) return 'jamais';
  const diff = (Date.now() - new Date(v).getTime()) / 1000;
  if (diff < 60) return 'à l’instant';
  if (diff < 3600) return `il y a ${Math.round(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.round(diff / 3600)} h`;
  if (diff < 86400 * 30) return `il y a ${Math.round(diff / 86400)} j`;
  return fmtDate(v);
}
export function initials(name = '') {
  const parts = String(name)
    .replace(/\(.*?\)/g, ' ')
    .replace(/^(dr|pr|m\.|mme|mlle|m)\.?\s+/i, '')
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}]/gu, ''))
    .filter(Boolean);
  return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
export function avatar(name, color, cls = '') {
  return h('span', { class: `avatar ${cls}`, style: color ? { background: color } : null, title: name }, initials(name));
}

/* ------------------------------------------------------------------ */
/* Notifications, fenêtres, tiroirs                                    */
/* ------------------------------------------------------------------ */

let toastHost = null;
export function toast(message, type = 'ok') {
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const t = h('div', { class: `toast ${type}` }, icon(type === 'err' ? 'alert' : 'checkCircle'), h('span', message));
  toastHost.append(t);
  setTimeout(() => t.remove(), type === 'err' ? 6000 : 3500);
}

export function errorToast(err) {
  toast(err && err.message ? err.message : 'Une erreur est survenue.', 'err');
}

const openLayers = [];
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && openLayers.length) {
    const top = openLayers[openLayers.length - 1];
    if (top.dismissable !== false) top.close();
  }
});

export function modal({ title, body, actions = [], wide = false, onClose, dismissable = true, cls = '' }) {
  const box = h('div', { class: `modal ${wide ? 'wide' : ''} ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' });
  const overlay = h('div', { class: 'overlay' }, box);
  const layer = {
    dismissable,
    close(result) {
      overlay.remove();
      const i = openLayers.indexOf(layer);
      if (i >= 0) openLayers.splice(i, 1);
      if (onClose) onClose(result);
    },
    el: box,
  };
  if (title) {
    box.append(
      h('div', { class: 'modal-head' }, h('h2', title), dismissable ? h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => layer.close() }, icon('x')) : null),
    );
  }
  if (body) box.append(h('div', { class: 'modal-body' }, body));
  if (actions.length) {
    box.append(
      h(
        'div',
        { class: 'modal-foot' },
        actions.map((a) =>
          h(
            'button',
            {
              class: `btn ${a.cls || ''}`,
              type: 'button',
              onclick: async (ev) => {
                if (!a.onClick) return layer.close(a.value);
                const btn = ev.currentTarget;
                btn.disabled = true;
                try {
                  const r = await a.onClick(layer);
                  if (r !== false) layer.close(a.value);
                } finally {
                  btn.disabled = false;
                }
              },
            },
            a.icon ? icon(a.icon, 'sm') : null,
            a.label,
          ),
        ),
      ),
    );
  }
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay && dismissable) layer.close();
  });
  document.body.append(overlay);
  openLayers.push(layer);
  const focusable = box.querySelector('input, textarea, select, button.primary');
  if (focusable) setTimeout(() => focusable.focus(), 30);
  return layer;
}

export function confirmDialog({ title, message, confirmLabel = 'Confirmer', danger = false, input = null }) {
  return new Promise((resolve) => {
    let field = null;
    const body = h('div', { class: 'stack' }, h('p', { style: { margin: '0', color: 'var(--ink-2)' } }, message));
    if (input) {
      field = input.multiline
        ? h('textarea', { class: 'input', placeholder: input.placeholder || '', rows: 3 })
        : h('input', { class: 'input', placeholder: input.placeholder || '' });
      body.append(h('div', { class: 'field' }, input.label ? h('label', input.label) : null, field));
    }
    let done = false;
    modal({
      title,
      body,
      onClose: () => {
        if (!done) resolve(null);
      },
      actions: [
        { label: 'Annuler' },
        {
          label: confirmLabel,
          cls: danger ? 'danger solid' : 'primary',
          onClick: () => {
            if (input && input.required && !field.value.trim()) {
              field.focus();
              return false;
            }
            done = true;
            resolve(input ? field.value.trim() : true);
            return true;
          },
        },
      ],
    });
  });
}

export function drawer({ title, body, foot, wide = false, onClose, subtitle }) {
  const panel = h('aside', { class: `drawer ${wide ? 'wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const shade = h('div', { class: 'drawer-overlay' });
  const layer = {
    close() {
      panel.remove();
      shade.remove();
      const i = openLayers.indexOf(layer);
      if (i >= 0) openLayers.splice(i, 1);
      if (onClose) onClose();
    },
    el: panel,
    setFoot(...nodes) {
      clear(footEl, ...nodes);
    },
  };
  const footEl = h('div', { class: 'drawer-foot' });
  panel.append(
    h(
      'div',
      { class: 'drawer-head' },
      h('div', { class: 'grow' }, h('h2', title), subtitle ? h('div', { class: 'small muted' }, subtitle) : null),
      h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => layer.close() }, icon('x')),
    ),
    h('div', { class: 'drawer-body' }, body),
  );
  if (foot) {
    append(footEl, [foot]);
    panel.append(footEl);
  }
  shade.addEventListener('mousedown', () => layer.close());
  document.body.append(shade, panel);
  openLayers.push(layer);
  setTimeout(() => {
    const f = panel.querySelector('.drawer-body input:not([type=hidden]), .drawer-body textarea, .drawer-body select');
    if (f) f.focus();
  }, 40);
  return layer;
}

export function showMenu(anchor, items) {
  const rect = anchor.getBoundingClientRect();
  const menu = h(
    'div',
    { class: 'menu', role: 'menu' },
    items.map((it) =>
      it === '-'
        ? h('hr')
        : h(
            'button',
            {
              type: 'button',
              role: 'menuitem',
              class: it.danger ? 'danger-text' : '',
              style: it.danger ? { color: 'var(--danger)' } : null,
              onclick: () => {
                close();
                it.onClick();
              },
            },
            it.icon ? icon(it.icon, 'sm') : null,
            it.label,
          ),
    ),
  );
  document.body.append(menu);
  const mw = menu.offsetWidth;
  const left = Math.min(window.innerWidth - mw - 8, Math.max(8, rect.right - mw));
  const top = rect.bottom + 6 + menu.offsetHeight > window.innerHeight ? rect.top - menu.offsetHeight - 6 : rect.bottom + 6;
  menu.style.setProperty('left', `${left + window.scrollX}px`);
  menu.style.setProperty('top', `${top + window.scrollY}px`);
  function close() {
    menu.remove();
    document.removeEventListener('mousedown', outside, true);
  }
  function outside(e) {
    if (!menu.contains(e.target)) close();
  }
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
}

/* ------------------------------------------------------------------ */
/* Formulaires                                                         */
/* ------------------------------------------------------------------ */

let fieldSeq = 0;
export function field(label, control, { hint, required, cls } = {}) {
  // Associe l'étiquette au champ (lecteurs d'écran, clic sur l'étiquette).
  let forId = null;
  if (label && control instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(control.tagName)) {
    if (!control.id) control.id = `f${++fieldSeq}`;
    forId = control.id;
  }
  return h(
    'div',
    { class: `field ${cls || ''}` },
    label ? h('label', { for: forId }, label, required ? h('span', { class: 'req' }, ' *') : null) : null,
    control,
    hint ? h('div', { class: 'hint' }, hint) : null,
  );
}

export function input(props = {}) {
  return h('input', { class: 'input', type: 'text', ...props });
}

export function textarea(props = {}) {
  return h('textarea', { class: 'input', rows: 3, ...props });
}

export function select(options, value, props = {}) {
  const el = h('select', { class: 'input', ...props });
  for (const o of options) {
    const opt = typeof o === 'string' ? { value: o, label: o } : o;
    const node = h('option', { value: opt.value }, opt.label);
    if (String(opt.value) === String(value ?? '')) node.selected = true;
    el.append(node);
  }
  return el;
}

export function formError() {
  const el = h('div', { class: 'form-error hidden', role: 'alert' });
  return {
    el,
    show(msg) {
      el.textContent = msg;
      el.classList.remove('hidden');
    },
    hide() {
      el.classList.add('hidden');
    },
  };
}

export function loading(label = 'Chargement…') {
  return h('div', { class: 'loading' }, h('span', { class: 'spinner' }), label);
}

export function empty(title, text, iconName = 'inbox') {
  return h('div', { class: 'empty' }, icon(iconName), h('b', title), text ? h('div', { class: 'small' }, text) : null);
}

export function badge(text, cls = '') {
  return h('span', { class: `badge ${cls}` }, text);
}

export function debounce(fn, ms = 250) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function download(url) {
  const a = h('a', { href: `/api${url}`, download: '' });
  document.body.append(a);
  a.click();
  a.remove();
}

/* ------------------------------------------------------------------ */
/* Routeur (hash)                                                      */
/* ------------------------------------------------------------------ */

export function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, query = ''] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || 'accueil', parts, params: Object.fromEntries(new URLSearchParams(query)) };
}

export function go(path, params) {
  const target = `#/${path}${qs(params)}`;
  if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = target;
}

export function setParams(params, replace = true) {
  const r = parseRoute();
  const next = `#/${r.parts.map(encodeURIComponent).join('/')}${qs({ ...r.params, ...params })}`;
  if (replace) history.replaceState(null, '', next);
  else location.hash = next;
}

/* ------------------------------------------------------------------ */
/* État partagé                                                        */
/* ------------------------------------------------------------------ */

export const store = {
  me: null,
  meta: null,
  async loadMeta(force = false) {
    if (!this.meta || force) this.meta = await get('/clinic/meta');
    return this.meta;
  },
  can(moduleKey, level = 'lecture') {
    const me = this.me;
    if (!me) return false;
    if (me.supervisor) return true;
    const lv = (me.user.permissions || {})[moduleKey] || 'aucun';
    const rank = { aucun: 0, lecture: 1, ecriture: 2 };
    return rank[lv] >= rank[level];
  },
};

export const STATUS = {
  demande: { label: 'À confirmer', cls: 'gold' },
  confirme: { label: 'Confirmé', cls: 'info' },
  arrive: { label: 'En salle d’attente', cls: 'warn' },
  en_consultation: { label: 'En consultation', cls: 'teal' },
  termine: { label: 'Vu', cls: 'ok' },
  annule: { label: 'Annulé', cls: '' },
  absent: { label: 'Absent', cls: 'danger' },
};

export const SOURCES = {
  site: 'Site web',
  whatsapp: 'WhatsApp',
  telephone: 'Téléphone',
  accueil: 'Sur place',
  interne: 'Interne',
};

export const INVOICE_STATUS = {
  payee: { label: 'Payée', cls: 'ok' },
  partielle: { label: 'Partielle', cls: 'warn' },
  impayee: { label: 'Impayée', cls: 'danger' },
  annulee: { label: 'Annulée', cls: '' },
};

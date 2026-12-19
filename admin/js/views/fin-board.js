// Tableau de bord financier — repris de l'« Espace Clinique & Finance » d'origine et enrichi :
// actions rapides, recettes encaissées, résultat net, passages, service leader, courbe financière
// (6 mois / journalier), répartition du CA par pôle, caisse du jour, impayés et créances IPM.
import { h, icon, get, go, money, num, fmtDate, download, store } from '../core.js';

const SVG = 'http://www.w3.org/2000/svg';
const SERIES = [
  { key: 'revenue', label: 'Recettes encaissées', color: '#38bdf8' },
  { key: 'expenses', label: 'Dépenses', color: '#f87171' },
  { key: 'net', label: 'Résultat net', color: '#4ade80' },
];
const POLE_COLORS = ['#38bdf8', '#a78bfa', '#4ade80', '#fbbf24', '#f472b6', '#2dd4bf', '#fb923c', '#94a3b8', '#60a5fa', '#e879f9'];

function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'style') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) if (c) el.append(c);
  return el;
}

export function monthLabel(m) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
const shortMonth = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
};
export function shiftMonth(m, n) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
}
const compact = (n) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M`;
  if (a >= 1e3) return `${Math.round(n / 1e3)} k`;
  return String(Math.round(n));
};

/** Anneau de pourcentage. */
function ring(pct, color) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const val = s('circle', { class: 'val', cx: 31, cy: 31, r, fill: 'none', 'stroke-width': 6, 'stroke-dasharray': c.toFixed(2), 'stroke-dashoffset': c.toFixed(2) });
  const el = h('div', { class: 'ring', style: { '--ring-color': color }, role: 'img', 'aria-label': `${pct} %` },
    s('svg', { viewBox: '0 0 62 62' }, s('circle', { class: 'track', cx: 31, cy: 31, r, fill: 'none', 'stroke-width': 6 }), val),
    h('b', `${pct}%`));
  requestAnimationFrame(() => requestAnimationFrame(() => val.setAttribute('stroke-dashoffset', (c * (1 - Math.max(0, Math.min(100, Math.abs(pct))) / 100)).toFixed(2))));
  return el;
}

/** Courbe financière : aires + lignes, info-bulle au survol. */
function lineChart(points, labelOf, longLabelOf) {
  const W = 640;
  const H = 240;
  const pad = { l: 46, r: 12, t: 12, b: 26 };
  const values = points.flatMap((p) => SERIES.map((sr) => p[sr.key]));
  let max = Math.max(1, ...values);
  let min = Math.min(0, ...values);
  const span = max - min || 1;
  max += span * 0.08;
  if (min < 0) min -= span * 0.08;
  const x = (i) => pad.l + (points.length <= 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v) => pad.t + ((max - v) * (H - pad.t - pad.b)) / (max - min);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Courbe des recettes, dépenses et résultat' });
  const defs = s('defs');
  SERIES.forEach((sr) => {
    defs.append(s('linearGradient', { id: `grad-${sr.key}`, x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: '0%', 'stop-color': sr.color, 'stop-opacity': sr.key === 'revenue' ? 0.32 : 0.16 }),
      s('stop', { offset: '100%', 'stop-color': sr.color, 'stop-opacity': 0 })));
  });
  svg.append(defs);
  const grid = s('g', { class: 'grid' });
  const axis = s('g', { class: 'axis' });
  for (let k = 0; k <= 4; k++) {
    const v = min + ((max - min) * k) / 4;
    grid.append(s('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), 'stroke-dasharray': '3 5' }));
    axis.append(s('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, document.createTextNode(compact(v))));
  }
  if (min < 0) grid.append(s('line', { x1: pad.l, x2: W - pad.r, y1: y(0), y2: y(0), style: { stroke: 'var(--line-strong)' } }));
  const step = Math.max(1, Math.ceil(points.length / 10));
  points.forEach((p, i) => {
    if (i % step === 0 || i === points.length - 1) axis.append(s('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, document.createTextNode(labelOf(p))));
  });
  svg.append(grid, axis);
  SERIES.forEach((sr) => {
    const pts = points.map((p, i) => [x(i), y(p[sr.key])]);
    const line = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
    if (sr.key !== 'net') svg.append(s('path', { d: `${line} L${pts[pts.length - 1][0].toFixed(1)},${y(Math.max(0, min))} L${pts[0][0].toFixed(1)},${y(Math.max(0, min))} Z`, fill: `url(#grad-${sr.key})` }));
    svg.append(s('path', { d: line, fill: 'none', stroke: sr.color, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': sr.key === 'net' ? '6 5' : null }));
  });
  const cursor = s('line', { y1: pad.t, y2: H - pad.b, stroke: 'currentColor', 'stroke-opacity': 0.25, 'vector-effect': 'non-scaling-stroke', visibility: 'hidden' });
  const dots = SERIES.map((sr) => s('circle', { r: 4, fill: sr.color, stroke: '#fff', 'stroke-width': 1.5, visibility: 'hidden', 'vector-effect': 'non-scaling-stroke' }));
  svg.append(cursor, ...dots);
  const tip = h('div', { class: 'chart-tip hidden' });
  const wrap = h('div', { class: 'chart-wrap' }, svg, tip);
  const hide = () => {
    tip.classList.add('hidden');
    cursor.setAttribute('visibility', 'hidden');
    dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
  };
  svg.addEventListener('pointermove', (e) => {
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    });
    const p = points[best];
    cursor.setAttribute('x1', x(best));
    cursor.setAttribute('x2', x(best));
    cursor.setAttribute('visibility', 'visible');
    SERIES.forEach((sr, k) => {
      dots[k].setAttribute('cx', x(best));
      dots[k].setAttribute('cy', y(p[sr.key]));
      dots[k].setAttribute('visibility', 'visible');
    });
    tip.replaceChildren(h('b', longLabelOf(p)), ...SERIES.map((sr) => h('div', h('span', h('i', { style: { '--c': sr.color } }), sr.label), h('strong', money(p[sr.key])))));
    tip.classList.remove('hidden');
    const left = (x(best) / W) * rect.width;
    tip.style.setProperty('left', `${Math.min(Math.max(0, left - 90), rect.width - 190)}px`);
    tip.style.setProperty('top', '4px');
  });
  svg.addEventListener('pointerleave', hide);
  return wrap;
}

/** Anneau de répartition du chiffre d'affaires par pôle. */
function donut(poles) {
  const total = poles.reduce((a, p) => a + p.total, 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  const svg = s('svg', { viewBox: '0 0 170 170', role: 'img', 'aria-label': 'Répartition du chiffre d’affaires par pôle' });
  svg.append(s('circle', { cx: 85, cy: 85, r: R, fill: 'none', 'stroke-width': 20, style: { stroke: 'var(--line)' } }));
  let acc = 0;
  poles.forEach((p, i) => {
    const len = (p.total / total) * C;
    const gap = poles.length > 1 ? Math.min(3, len / 3) : 0;
    svg.append(s('circle', {
      cx: 85, cy: 85, r: R, fill: 'none', stroke: POLE_COLORS[i % POLE_COLORS.length], 'stroke-width': 20,
      'stroke-dasharray': `${Math.max(0, len - gap).toFixed(2)} ${(C - Math.max(0, len - gap)).toFixed(2)}`,
      'stroke-dashoffset': (-acc).toFixed(2), transform: 'rotate(-90 85 85)',
    }, s('title', {}, document.createTextNode(`${p.pole} : ${money(p.total)}`))));
    acc += len;
  });
  svg.append(
    s('text', { x: 85, y: 80, 'text-anchor': 'middle', class: 'donut-center' }, document.createTextNode('Facturé')),
    s('text', { x: 85, y: 100, 'text-anchor': 'middle', class: 'donut-total' }, document.createTextNode(compact(total))),
  );
  return h('div', { class: 'donut-wrap' }, svg,
    h('div', { class: 'legend-list' }, poles.map((p, i) => h('div', { class: 'li' },
      h('span', { class: 'dot', style: { '--c': POLE_COLORS[i % POLE_COLORS.length] } }),
      h('span', { class: 'nm', title: p.pole }, p.pole, h('span', { class: 'pc' }, ` · ${money(p.total)}`)),
      h('span', { class: 'pc' }, `${Math.round((p.total / total) * 100)} %`)))));
}

function card(cls, ...children) {
  return h('section', { class: `fin-card ${cls || ''}` }, ...children);
}

export async function financeBoard({ month, onMonth }) {
  const b = await get(`/clinic/finances/board?month=${month}`);
  const sm = b.summary;
  const canCash = store.can('caisse', 'ecriture');
  const canExp = store.can('finances', 'ecriture');
  const isCurrent = month === new Date().toISOString().slice(0, 7);

  // Actions rapides
  const quick = h('section', { class: 'fin-card quick' },
    h('div',
      h('h2', `Actions rapides · ${monthLabel(month).replace(/^./, (c) => c.toUpperCase())}`),
      h('div', { class: 'sub' }, `Caisse du jour : ${money(b.today.net)} net · ${b.today.passages} passage(s) aujourd’hui`)),
    h('div', { class: 'actions' },
      canCash ? h('button', { class: 'btn primary', onclick: () => go('passage') }, icon('plus', 'sm'), 'Nouveau passage') : null,
      canExp ? h('button', { class: 'btn depense', onclick: () => go('finances', { tab: 'depenses', add: '1' }) }, icon('wallet', 'sm'), 'Enregistrer une dépense') : null,
      h('button', { class: 'btn', onclick: () => go('finances', { month }) }, icon('trend', 'sm'), 'Bilan & Courbes'),
      h('button', { class: 'btn', onclick: () => download(`/clinic/finances/export.csv?month=${month}`) }, icon('download', 'sm'), 'Export CSV')));

  // Cartes principales
  const prevRev = sm.previous.revenue;
  const deltaRev = prevRev ? Math.round(((sm.revenue - prevRev) / prevRev) * 100) : null;
  const grid = h('div', { class: 'fin-grid' },
    card('link',
      h('div', { class: 'fc-split' },
        h('div', h('div', { class: 'fc-label' }, 'Recettes encaissées'), h('div', { class: 'fc-value is-pos' }, money(sm.revenue)),
          h('div', { class: 'fc-foot' }, `Facturé : ${money(sm.invoices.total)} · Recouvrement : ${b.recovery} %`),
          deltaRev !== null ? h('div', { class: `fc-foot ${deltaRev >= 0 ? 'up' : 'down'}` }, `${deltaRev >= 0 ? '▲ +' : '▼ '}${deltaRev} % vs mois précédent`) : null),
        ring(b.recovery, '#4ade80'))),
    card('',
      h('div', { class: 'fc-split' },
        h('div', h('div', { class: 'fc-label' }, 'Résultat net mensuel'), h('div', { class: `fc-value ${sm.net >= 0 ? '' : 'is-neg'}` }, money(sm.net)),
          h('div', { class: 'fc-foot' }, `Dépenses : ${money(sm.expenses)} · Marge : ${b.margin} %`)),
        ring(b.margin, sm.net >= 0 ? '#38bdf8' : '#f87171'))),
    card('',
      h('div', { class: 'fc-label' }, 'Passages & actes médicaux'),
      h('div', { class: 'fc-value' }, `${num(b.passages.n)} passage${b.passages.n > 1 ? 's' : ''}`),
      h('div', { class: 'fc-foot' }, `${num(b.passages.actes)} actes · ${num(b.passages.patients)} patients · Panier moy. ${money(b.passages.basket)}`),
      h('div', { class: 'pulse-line' })),
    card('',
      h('div', { class: 'fc-label' }, 'Service leader en temps réel'),
      b.topService
        ? [h('div', { class: 'fc-value', style: { 'font-size': '21px' } }, b.topService.label),
           h('div', { class: 'fc-foot' }, `${money(b.topService.total)} · ${b.topService.qty} acte(s)${b.leader ? ` · pôle ${b.leader.pole} (${b.leader.share} %)` : ''}`)]
        : [h('div', { class: 'fc-value', style: { 'font-size': '21px' } }, 'Aucune prestation'), h('div', { class: 'fc-foot' }, 'Enregistrez un passage pour suivre le classement en direct.')]),
  );

  // Courbe financière
  let mode = 'mois';
  const chartHost = h('div');
  const seg = h('div', { class: 'seg' });
  const drawChart = () => {
    seg.replaceChildren(
      h('button', { class: mode === 'mois' ? 'on' : '', onclick: () => { mode = 'mois'; drawChart(); } }, '6 mois'),
      h('button', { class: mode === 'jour' ? 'on' : '', onclick: () => { mode = 'jour'; drawChart(); } }, 'Journalier'));
    const pts = mode === 'mois' ? b.trend : b.days;
    chartHost.replaceChildren(
      pts.length && pts.some((p) => p.revenue || p.expenses)
        ? lineChart(pts, (p) => (mode === 'mois' ? shortMonth(p.month) : String(Number(p.day.slice(8)))), (p) => (mode === 'mois' ? monthLabel(p.month) : fmtDate(p.day, { weekday: true })))
        : h('div', { class: 'muted small center', style: { padding: '60px 0' } }, 'La courbe se remplit automatiquement à chaque encaissement et chaque dépense.'));
  };
  drawChart();
  const chartCard = card('',
    h('div', { class: 'fc-head' }, h('div', h('h3', 'Courbe financière'), h('div', { class: 'sub' }, mode === 'mois' ? 'Recettes encaissées, dépenses et résultat net en FCFA' : 'Jour par jour')), seg),
    h('div', { class: 'chart-legend' }, SERIES.map((sr) => h('span', h('i', { style: { '--c': sr.color } }), sr.label))),
    chartHost);

  const poleCard = card('',
    h('div', { class: 'fc-head' }, h('div', h('h3', 'Répartition du CA par pôle'), h('div', { class: 'sub' }, `Part de chaque pôle médical et de PMS Optique · ${monthLabel(month)}`))),
    b.poles.length ? donut(b.poles) : h('div', { class: 'muted small center', style: { padding: '50px 10px' } }, 'Le graphique se remplit automatiquement à chaque passage facturé.'));

  // Caisse du jour + impayés
  const cashCard = card('',
    h('div', { class: 'fc-head' },
      h('div', h('h3', `Caisse du jour (${fmtDate(b.today.date)})`), h('div', { class: 'sub' }, 'Contrôle quotidien : entrées, sorties de caisse et solde net')),
      canExp ? h('button', { class: 'btn sm', onclick: () => go('finances', { tab: 'depenses', add: '1' }) }, icon('plus', 'sm'), 'Dépense') : null),
    h('div', { class: 'cash-today' },
      h('div', h('div', { class: 't' }, 'Entrées du jour'), h('div', { class: 'v', style: { color: 'var(--ok)' } }, money(b.today.entries))),
      h('div', h('div', { class: 't' }, 'Dépenses du jour'), h('div', { class: 'v', style: { color: 'var(--danger)' } }, money(b.today.expenses))),
      h('div', h('div', { class: 't' }, 'Solde net caisse'), h('div', { class: 'v', style: { color: b.today.net >= 0 ? 'var(--ink)' : 'var(--danger)' } }, money(b.today.net)))),
    store.can('caisse') ? h('div', { class: 'row', style: { 'margin-top': '12px', 'justify-content': 'flex-end' } },
      h('button', { class: 'btn sm ghost', onclick: () => go('caisse', { tab: 'cloture' }) }, 'Clôture de caisse', icon('chevronRight', 'sm'))) : null);

  const unpaidCard = card('',
    h('div', { class: 'fc-head' }, h('div', h('h3', 'Impayés patients & Créances IPM'), h('div', { class: 'sub' }, `Reste à payer : ${money(b.unpaid.total)} · ${b.unpaid.n} facture(s) ouverte(s)`))),
    b.unpaid.items.length || b.insurers.length
      ? h('div',
          b.unpaid.items.length ? [h('div', { class: 'section-title' }, 'Impayés patients'),
            h('div', { class: 'mini-list' }, b.unpaid.items.map((u) => h('div', { class: 'mi', role: 'button', tabindex: '0', onclick: () => store.can('caisse') && go('caisse', { tab: 'factures', open: u.id }) },
              h('div', h('b', u.patientName), h('span', `${u.number} · ${fmtDate(u.date)}${u.status === 'partielle' ? ' · partiel' : ''}`)),
              h('span', { class: 'amt is-neg' }, money(u.remaining)))))] : null,
          b.insurers.length ? [h('div', { class: 'section-title', style: { 'margin-top': '12px' } }, 'Créances IPM / assurances (6 mois)'),
            h('div', { class: 'mini-list' }, b.insurers.map((r) => h('div', { class: 'mi' },
              h('div', h('b', r.insurer), h('span', `${r.n} facture(s) prise(s) en charge`)),
              h('span', { class: 'amt' }, money(r.total)))))] : null)
      : h('div', { class: 'muted small center', style: { padding: '30px 10px' } }, h('b', 'Aucun impayé en attente'), h('div', 'Toutes les factures patients de la période sont intégralement réglées.')));

  const monthPick = h('div', { class: 'month-pick' },
    h('button', { class: 'icon-btn', 'aria-label': 'Mois précédent', onclick: () => onMonth(shiftMonth(month, -1)) }, icon('chevronLeft', 'sm')),
    h('b', monthLabel(month)),
    h('button', { class: 'icon-btn', 'aria-label': 'Mois suivant', disabled: isCurrent ? true : null, onclick: () => !isCurrent && onMonth(shiftMonth(month, 1)) }, icon('chevronRight', 'sm')));

  return { monthPick, el: h('div', quick, grid, h('div', { class: 'fin-row' }, chartCard, poleCard), h('div', { class: 'fin-row' }, cashCard, unpaidCard)) };
}

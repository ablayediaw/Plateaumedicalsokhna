// Tableau de bord : ce qui compte maintenant, selon les accès de chacun.
import { h, icon, get, store, go, money, fmtDate, relTime, num, badge, empty } from '../core.js';
import { openAppointmentForm, kpi, openExpenseForm, canAddExpense } from '../shared.js';
import { financeBoard } from './fin-board.js';

function greeting() {
  const hr = Number(new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Dakar', hour: 'numeric', hour12: false }));
  return hr < 13 ? 'Bonjour' : hr < 18 ? 'Bon après-midi' : 'Bonsoir';
}

function panel(title, ic, body, action) {
  return h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', icon(ic, 'sm'), title), action || null), body);
}

export default async function dashboardView({ route }) {
  const month = /^\d{4}-\d{2}$/.test(route.params.month || '') ? route.params.month : new Date().toISOString().slice(0, 7);
  const [d, fin] = await Promise.all([
    get('/clinic/dashboard'),
    store.can('finances') ? financeBoard({ month, onMonth: (m) => go('accueil', { month: m }) }) : null,
  ]);
  const me = store.me;
  const kpis = [];
  const add = (el, target, params) => {
    if (target) {
      el.classList.add('link');
      el.addEventListener('click', () => go(target, params));
    }
    kpis.push(el);
  };
  if (d.board) {
    add(kpi('Rendez-vous du jour', d.board.stats.total, 'calendar', 'var(--navy)', `${d.week} rendez-vous sur 7 jours`), 'agenda');
  }
  if (d.cash) add(kpi('Encaissé aujourd’hui', money(d.cash.total), 'wallet', 'var(--st-caisse)', `${d.cash.invoices.n} facture(s)`), 'caisse', { tab: 'cloture' });
  if (d.unpaid && d.unpaid.n) add(kpi('Impayés en cours', money(d.unpaid.total), 'alert', 'var(--danger)', `${d.unpaid.n} facture(s) ouvertes`), 'caisse', { tab: 'factures', status: 'ouvertes' });
  if (d.exams) add(kpi('Examens en attente', d.exams.length, 'flask', 'var(--st-consult)'), 'examens');
  if (d.hospitalized) add(kpi('Hospitalisés', d.hospitalized, 'bed', 'var(--st-venir)'), 'hospitalisation');
  if (!kpis.length && d.patients !== undefined) add(kpi('Patients enregistrés', num(d.patients), 'users', 'var(--navy)'), 'patients');

  const left = [];
  const right = [];

  if (d.board) {
    const next = [...(d.board.columns.attente || []), ...d.board.columns.a_venir].slice(0, 8);
    left.push(
      panel(
        'Rendez-vous du jour',
        'calendar',
        h('div', { class: 'panel-body flush' },
          next.length
            ? h('table', { class: 'table' }, h('tbody', next.map((a) =>
                h('tr', h('td', { class: 'mono', style: { width: '64px' } }, a.time || '—'),
                  h('td', h('div', { class: 'cell-main' }, a.name), h('div', { class: 'cell-sub' }, a.service || 'Service à préciser')),
                  h('td', { class: 'right' }, a.status === 'demande' ? badge('À confirmer', 'gold') : a.practitionerName ? h('span', { class: 'small muted' }, a.practitionerName) : null)))))
            : empty('Aucun autre rendez-vous aujourd’hui', null, 'calendar')),
        store.can('agenda', 'ecriture') ? h('button', { class: 'btn sm', onclick: () => openAppointmentForm({}) }, icon('plus', 'sm'), 'Rendez-vous') : null,
      ),
    );
  }

  if (d.drafts && d.drafts.length) {
    right.push(panel('Mes consultations à finaliser', 'stethoscope', h('div', { class: 'panel-body flush' }, h('table', { class: 'table' }, h('tbody', d.drafts.map((x) =>
      h('tr', { class: 'click', onclick: () => go(`consultation/${x.id}`) }, h('td', h('div', { class: 'cell-main' }, x.patientName), h('div', { class: 'cell-sub' }, x.service || '—')), h('td', { class: 'right small muted' }, relTime(x.createdAt)))))))));
  }
  if (d.exams && d.exams.length) {
    right.push(panel('Examens en attente de résultat', 'flask', h('div', { class: 'panel-body flush' }, h('table', { class: 'table' }, h('tbody', d.exams.map((x) =>
      h('tr', { class: 'click', onclick: () => go('examens') }, h('td', h('div', { class: 'cell-main' }, x.label, x.urgent ? h('span', { class: 'badge danger', style: { 'margin-left': '6px' } }, 'Urgent') : null), h('div', { class: 'cell-sub' }, `${x.patientName} · ${x.service || ''}`)), h('td', { class: 'right small muted' }, relTime(x.requestedAt)))))))));
  }
  if (d.cash) {
    right.push(panel('Caisse du jour', 'wallet', h('div', { class: 'panel-body' },
      d.cash.byMethod.length
        ? h('div', { class: 'stack tight' }, d.cash.byMethod.map((m) => h('div', { class: 'row between' }, h('span', m.label), h('b', { class: 'num' }, money(m.total)))), h('div', { class: 'row between', style: { 'border-top': '1px solid var(--line)', 'padding-top': '8px' } }, h('b', 'Total'), h('b', { class: 'num' }, money(d.cash.total))))
        : h('div', { class: 'muted small' }, 'Aucun encaissement pour le moment.')),
      h('a', { class: 'btn sm ghost', href: '#/caisse?tab=cloture' }, 'Clôture', icon('chevronRight', 'sm'))));
  }
  if (d.month && !fin) {
    const max = Math.max(1, ...d.month.byDay.map((x) => x.total));
    right.push(panel('Mois en cours', 'chart', h('div', { class: 'panel-body' },
      h('div', { class: 'row between' }, h('div', h('div', { class: 'small muted' }, 'Recettes'), h('b', { class: 'num' }, money(d.month.revenue))), h('div', h('div', { class: 'small muted' }, 'Dépenses'), h('b', { class: 'num' }, money(d.month.expenses))), h('div', h('div', { class: 'small muted' }, 'Résultat'), h('b', { class: 'num', style: { color: d.month.net >= 0 ? 'var(--ok)' : 'var(--danger)' } }, money(d.month.net)))),
      h('div', { class: 'bars mt' }, d.month.byDay.map((x) => h('div', { class: 'b', style: { height: `${Math.round((x.total / max) * 100)}%` }, title: `${fmtDate(x.day)} : ${money(x.total)}` })))),
      h('a', { class: 'btn sm ghost', href: '#/finances' }, 'Bilan', icon('chevronRight', 'sm'))));
  }
  return h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', `${greeting()}, ${me.user.name}`), h('div', { class: 'sub' }, `${fmtDate(d.date, { weekday: true, long: true })} · ${me.user.roleLabel}`)),
      h('div', { class: 'row wrap' }, fin ? fin.monthPick : null, canAddExpense() ? h('button', { class: 'btn', onclick: () => openExpenseForm() }, icon('wallet', 'sm'), 'Nouvelle dépense') : null)),
    fin ? fin.el : null,
    fin && (kpis.length || left.length) ? h('div', { class: 'section-title', style: { margin: '22px 0 10px' } }, 'Activité clinique du jour') : null,
    kpis.length ? h('div', { class: 'kpis' }, kpis) : null,
    left.length || right.length
      ? h('div', { class: 'layout-2 wide-side' }, h('div', { class: 'stack gap-l' }, left.length ? left : empty('Bienvenue', 'Utilisez le menu pour accéder à vos modules.', 'home')), h('div', { class: 'stack gap-l' }, right))
      : empty('Aucun module ouvert pour votre compte', 'Contactez le superviseur pour obtenir les accès nécessaires.', 'lock'),
  );
}

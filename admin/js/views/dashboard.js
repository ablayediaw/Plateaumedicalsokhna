// Tableau de bord : ce qui compte maintenant, selon les accès de chacun.
import { h, icon, get, store, go, money, fmtDate, fmtTime, relTime, num, badge, empty } from '../core.js';
import { waitBadge, kpi } from './journey.js';
import { openAppointmentForm } from '../shared.js';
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
    add(kpi('Patients du jour', d.board.stats.total, 'users', 'var(--navy)', `${d.week} rendez-vous sur 7 jours`), 'parcours');
    add(kpi('En salle d’attente', d.board.stats.attente, 'door', 'var(--st-attente)', d.board.stats.attente ? `attente moyenne ${d.board.stats.attenteMoyenne} min` : 'personne n’attend'), 'parcours');
  }
  if (d.cash) add(kpi('Encaissé aujourd’hui', money(d.cash.total), 'wallet', 'var(--st-caisse)', `${d.cash.invoices.n} facture(s)`), 'caisse', { tab: 'cloture' });
  if (d.unpaid && d.unpaid.n) add(kpi('Impayés en cours', money(d.unpaid.total), 'alert', 'var(--danger)', `${d.unpaid.n} facture(s) ouvertes`), 'caisse', { tab: 'factures', status: 'ouvertes' });
  if (d.requests) add(kpi('Demandes du site', d.requests.appointments + d.requests.quotes, 'inbox', 'var(--gold)', `${d.requests.appointments} RDV · ${d.requests.quotes} devis`), 'demandes');
  if (d.exams) add(kpi('Examens en attente', d.exams.length, 'flask', 'var(--st-consult)'), 'examens');
  if (!kpis.length && d.patients !== undefined) add(kpi('Patients enregistrés', num(d.patients), 'users', 'var(--navy)'), 'patients');

  const left = [];
  const right = [];

  if (d.board) {
    const waiting = d.board.columns.attente;
    left.push(
      panel(
        'Salle d’attente',
        'door',
        h('div', { class: 'panel-body flush' },
          waiting.length
            ? h('table', { class: 'table' }, h('tbody', waiting.map((a) =>
                h('tr', { class: 'click', onclick: () => go('parcours') },
                  h('td', h('div', { class: 'cell-main' }, a.name, a.hasAllergy ? h('span', { class: 'badge allergy', style: { 'margin-left': '6px' } }, 'Allergie') : null), h('div', { class: 'cell-sub' }, `${a.service || 'Service à préciser'}${a.practitionerName ? ` · ${a.practitionerName}` : ''}`)),
                  h('td', { class: 'nowrap small muted' }, `arrivé à ${fmtTime(a.arrivedAt)}`),
                  h('td', { class: 'right' }, waitBadge(a.waitMin))))))
            : empty('Personne en salle d’attente', 'Les arrivées apparaîtront ici en temps réel.', 'door')),
        h('a', { class: 'btn sm ghost', href: '#/parcours' }, 'Parcours du jour', icon('chevronRight', 'sm')),
      ),
    );
    const next = d.board.columns.a_venir.slice(0, 8);
    left.push(
      panel(
        'Prochains rendez-vous',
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
      h('a', { class: 'btn sm ghost', href: '#/finances' }, 'Finances', icon('chevronRight', 'sm'))));
  }
  if (me.supervisor) {
    right.unshift(h('section', { class: 'sup-hero', style: { margin: '0' } },
      h('div', { class: 'shield' }, icon('shield')),
      h('div', { class: 'grow' }, h('h2', 'Supervision des accès'), h('div', { class: 'small' }, 'Comptes, droits, sessions actives et journal d’audit.')),
      h('a', { class: 'btn sm', href: '#/supervision' }, 'Ouvrir')));
  }

  return h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', `${greeting()}, ${me.user.name}`), h('div', { class: 'sub' }, `${fmtDate(d.date, { weekday: true, long: true })} · ${me.user.roleLabel}`)),
      fin ? fin.monthPick : null),
    fin ? fin.el : null,
    fin && (kpis.length || left.length) ? h('div', { class: 'section-title', style: { margin: '22px 0 10px' } }, 'Activité clinique du jour') : null,
    kpis.length ? h('div', { class: 'kpis' }, kpis) : null,
    left.length || right.length
      ? h('div', { class: 'layout-2 wide-side' }, h('div', { class: 'stack gap-l' }, left.length ? left : empty('Bienvenue', 'Utilisez le menu pour accéder à vos modules.', 'home')), h('div', { class: 'stack gap-l' }, right))
      : empty('Aucun module ouvert pour votre compte', 'Contactez le superviseur pour obtenir les accès nécessaires.', 'lock'),
  );
}

// Parcours du jour : du rendez-vous à la sortie, en un coup d'œil.
import {
  h, clear, icon, get, post, patch, store, go, toast, errorToast, confirmDialog, showMenu, modal, badge,
  todayYmd, addDays, fmtDate, fmtTime, SOURCES, avatar,
} from '../core.js';
import { openAppointmentForm, patientPicker, changed } from '../shared.js';

const LANES = [
  { key: 'a_venir', title: 'À venir', color: 'var(--st-venir)', bg: 'var(--st-venir-bg)', emptyText: 'Aucun rendez-vous à venir' },
  { key: 'attente', title: 'Salle d’attente', color: 'var(--st-attente)', bg: 'var(--st-attente-bg)', emptyText: 'Salle d’attente vide' },
  { key: 'consultation', title: 'En consultation', color: 'var(--st-consult)', bg: 'var(--st-consult-bg)', emptyText: 'Aucune consultation en cours' },
  { key: 'a_encaisser', title: 'À encaisser', color: 'var(--st-caisse)', bg: 'var(--st-caisse-bg)', emptyText: 'Rien à encaisser' },
  { key: 'sortis', title: 'Sortis', color: 'var(--st-sorti)', bg: 'var(--st-sorti-bg)', emptyText: 'Aucune sortie' },
];

export function waitBadge(min) {
  if (min === null || min === undefined) return null;
  const cls = min >= 45 ? 'long' : min >= 20 ? 'mid' : '';
  return h('span', { class: `wait ${cls}`, title: 'Temps d’attente' }, `${min} min`);
}

/** Associe une fiche patient à un rendez-vous (obligatoire avant consultation ou facture). */
export function ensurePatient(appt) {
  return new Promise((resolve) => {
    if (appt.patientId) return resolve(appt);
    let picked = null;
    const picker = patientPicker({ onPick: (p) => { picked = p; } });
    modal({
      title: `Associer une fiche patient — ${appt.name}`,
      body: h('div', { class: 'stack' }, h('p', { class: 'muted small', style: { margin: '0' } }, `Recherchez la fiche de ${appt.name} (${appt.phone || 'sans téléphone'}) ou créez-la.`), picker.el),
      onClose: () => resolve(null),
      actions: [
        { label: 'Annuler' },
        {
          label: 'Associer',
          cls: 'primary',
          onClick: async () => {
            if (!picked) {
              toast('Choisissez ou créez une fiche patient.', 'err');
              return false;
            }
            try {
              const saved = await patch(`/clinic/appointments/${appt.id}`, { patientId: picked.id });
              changed();
              resolve(saved);
              return true;
            } catch (e) {
              errorToast(e);
              return false;
            }
          },
        },
      ],
    });
  });
}

export async function startConsultation(appt) {
  const a = await ensurePatient(appt);
  if (!a) return;
  if (store.can('dossier', 'ecriture')) {
    try {
      const enc = await post('/clinic/encounters', { patientId: a.patientId, appointmentId: a.id, service: a.service });
      changed();
      go(`consultation/${enc.id}`);
    } catch (e) {
      errorToast(e);
    }
  } else {
    await setStatus(a, 'en_consultation');
  }
}

export async function setStatus(appt, status, reason) {
  try {
    await post(`/clinic/appointments/${appt.id}/status`, { status, reason });
    changed();
    return true;
  } catch (e) {
    errorToast(e);
    return false;
  }
}

export async function cancelAppointment(appt, after) {
  const reason = await confirmDialog({
    title: 'Annuler le rendez-vous',
    message: `Annuler le rendez-vous de ${appt.name} ?`,
    confirmLabel: 'Annuler le rendez-vous',
    danger: true,
    input: { label: 'Motif', placeholder: 'Ex. : patient indisponible', required: false },
  });
  if (reason === null) return;
  if (await setStatus(appt, 'annule', reason)) after();
}

export function appointmentMenu(anchor, a, after) {
  const items = [];
  const write = store.can('agenda', 'ecriture');
  if (a.patientId) items.push({ label: 'Ouvrir le dossier patient', icon: 'folder', onClick: () => go(`patient/${a.patientId}`) });
  else if (write) items.push({ label: 'Associer une fiche patient', icon: 'userPlus', onClick: async () => { if (await ensurePatient(a)) after(); } });
  if (write) {
    items.push({ label: 'Modifier', icon: 'edit', onClick: () => openAppointmentForm({}, { appointment: a, onSaved: after }) });
    if (a.status === 'demande') items.push({ label: 'Confirmer', icon: 'check', onClick: async () => { if (await setStatus(a, 'confirme')) after(); } });
    if (['confirme', 'demande'].includes(a.status)) {
      items.push({ label: 'Marquer arrivé', icon: 'door', onClick: async () => { if (await setStatus(a, 'arrive')) after(); } });
      items.push({ label: 'Absent', icon: 'ban', onClick: async () => { if (await setStatus(a, 'absent')) after(); } });
    }
    if (['arrive', 'en_consultation'].includes(a.status)) items.push({ label: 'Remettre « à venir »', icon: 'history', onClick: async () => { if (await setStatus(a, 'confirme')) after(); } });
    if (a.status === 'en_consultation') items.push({ label: 'Terminer la visite', icon: 'check', onClick: async () => { if (await setStatus(a, 'termine')) after(); } });
    if (!['annule', 'termine'].includes(a.status)) items.push('-', { label: 'Annuler le rendez-vous', icon: 'x', danger: true, onClick: () => cancelAppointment(a, after) });
  }
  if (a.phone) items.push('-', { label: `Appeler ${a.phone}`, icon: 'phone', onClick: () => { location.href = `tel:${a.phone.replace(/\s/g, '')}`; } });
  showMenu(anchor, items);
}

function card(a, lane, after) {
  const write = store.can('agenda', 'ecriture');
  const actions = h('div', { class: 'actions' });
  if (write && lane === 'a_venir') {
    if (a.status === 'demande') actions.append(h('button', { class: 'btn xs', onclick: async () => { if (await setStatus(a, 'confirme')) after(); } }, icon('check', 'sm'), 'Confirmer'));
    actions.append(h('button', { class: 'btn xs primary', onclick: async () => { if (await setStatus(a, 'arrive')) { toast(`${a.name} est arrivé(e).`); after(); } } }, icon('door', 'sm'), 'Arrivé'));
  }
  if (lane === 'attente' && (write || store.can('dossier', 'ecriture'))) {
    actions.append(h('button', { class: 'btn xs primary', onclick: () => startConsultation(a).then(after) }, icon('stethoscope', 'sm'), 'Appeler en consultation'));
  }
  if (lane === 'consultation') {
    if (store.can('dossier') && a.patientId) actions.append(h('button', { class: 'btn xs primary', onclick: () => go(`patient/${a.patientId}`, { tab: 'consultations' }) }, icon('stethoscope', 'sm'), 'Dossier'));
    if (write) actions.append(h('button', { class: 'btn xs', onclick: async () => { if (await setStatus(a, 'termine')) after(); } }, icon('check', 'sm'), 'Terminer'));
  }
  if (lane === 'a_encaisser' && store.can('caisse', 'ecriture')) {
    actions.append(
      h('button', { class: 'btn xs primary', onclick: async () => {
        const linked = a.patientId ? a : await ensurePatient(a);
        if (linked) go('passage', { rdv: linked.id, patient: linked.patientId });
      } }, icon('wallet', 'sm'), a.invoiceId ? 'Compléter le paiement' : 'Encaisser'),
    );
  }
  if (lane === 'sortis' && a.invoiceId && store.can('caisse')) {
    actions.append(h('button', { class: 'btn xs', onclick: () => go('caisse', { tab: 'factures', open: a.invoiceId }) }, icon('receipt', 'sm'), 'Facture'));
  }
  const more = h('button', { class: 'icon-btn', style: { width: '26px', height: '26px' }, 'aria-label': 'Plus d’actions' }, icon('chevronDown', 'sm'));
  more.addEventListener('click', () => appointmentMenu(more, a, after));
  return h(
    'div',
    { class: 'pcard' },
    h('div', { class: 'top' },
      a.time && lane === 'a_venir' ? h('span', { class: 'time-tag' }, a.time) : null,
      h('span', { class: 'name', onclick: () => (a.patientId ? go(`patient/${a.patientId}`) : null), title: a.name }, a.name),
      a.hasAllergy ? h('span', { class: 'badge allergy', title: 'Allergie connue' }, '!') : null,
      lane === 'attente' ? waitBadge(a.waitMin) : null,
      more),
    h('div', { class: 'meta' },
      h('span', a.service || 'Service à préciser'),
      a.practitionerName ? h('span', { class: 'row', style: { gap: '4px' } }, h('span', { class: 'pr-dot', style: { background: a.practitionerColor || 'var(--faint)' } }), a.practitionerName) : null,
      lane === 'consultation' && a.startedAt ? h('span', `depuis ${fmtTime(a.startedAt)}`) : null,
      lane === 'a_venir' && a.status === 'demande' ? badge('À confirmer', 'gold') : null,
      !a.patientId ? badge('Sans fiche', '') : null,
      a.source && a.source !== 'telephone' && lane === 'a_venir' ? h('span', SOURCES[a.source] || a.source) : null),
    a.reason ? h('div', { class: 'small muted', style: { 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis' }, title: a.reason }, a.reason) : null,
    actions.childNodes.length ? actions : null,
  );
}

export default async function journeyView({ route, refreshCounts }) {
  const date = route.params.date || todayYmd();
  const isToday = date === todayYmd();
  const lanesEl = h('div', { class: 'journey' });
  const statsEl = h('div', { class: 'kpis' });
  const wrap = h('div');
  const cancelled = h('div', { class: 'small muted mt' });
  let timer = null;

  async function load() {
    if (!wrap.isConnected && timer) {
      clearInterval(timer);
      return;
    }
    const b = await get(`/clinic/board?date=${date}`);
    clear(
      statsEl,
      kpi('Patients du jour', b.stats.total, 'users', 'var(--navy)'),
      kpi('En salle d’attente', b.stats.attente, 'door', 'var(--st-attente)', b.stats.attente ? `attente moyenne ${b.stats.attenteMoyenne} min · max ${b.stats.attenteMax} min` : 'personne n’attend'),
      kpi('En consultation', b.columns.consultation.length, 'stethoscope', 'var(--st-consult)'),
      kpi('Vus aujourd’hui', b.stats.vus, 'checkCircle', 'var(--st-sorti)', b.columns.a_encaisser.length ? `${b.columns.a_encaisser.length} à encaisser` : 'tout est encaissé'),
    );
    clear(
      lanesEl,
      LANES.map((l) =>
        h(
          'section',
          { class: 'lane', style: { '--lane-color': l.color, '--lane-bg': l.bg }, 'aria-label': l.title },
          h('div', { class: 'lane-head' }, h('span', { class: 'bar' }), h('h3', l.title), h('span', { class: 'n' }, String(b.columns[l.key].length))),
          h('div', { class: 'lane-body' }, b.columns[l.key].length ? b.columns[l.key].map((a) => card(a, l.key, reload)) : h('div', { class: 'lane-empty' }, l.emptyText)),
        ),
      ),
    );
    cancelled.textContent = b.columns.annules.length ? `${b.columns.annules.length} annulé(s) ou absent(s) ce jour` : '';
  }
  async function reload() {
    try {
      await load();
      refreshCounts();
    } catch (e) {
      errorToast(e);
    }
  }

  const write = store.can('agenda', 'ecriture');
  wrap.append(
    h(
      'div',
      { class: 'page-head' },
      h('div', h('h1', 'Parcours du jour'), h('div', { class: 'sub' }, `${fmtDate(date, { weekday: true, long: true })}${isToday ? ' · mise à jour automatique' : ''}`)),
      h('div', { class: 'row wrap' },
        h('div', { class: 'btn-group' },
          h('button', { class: 'btn sm', 'aria-label': 'Jour précédent', onclick: () => go('parcours', { date: addDays(date, -1) }) }, icon('chevronLeft', 'sm')),
          h('button', { class: `btn sm ${isToday ? 'on' : ''}`, onclick: () => go('parcours') }, 'Aujourd’hui'),
          h('button', { class: 'btn sm', 'aria-label': 'Jour suivant', onclick: () => go('parcours', { date: addDays(date, 1) }) }, icon('chevronRight', 'sm'))),
        write ? h('button', { class: 'btn', onclick: () => openAppointmentForm({ date }, { onSaved: reload }) }, icon('calendar', 'sm'), 'Rendez-vous') : null,
        write && isToday ? h('button', { class: 'btn primary', onclick: () => openAppointmentForm({ walkIn: true }, { onSaved: reload }) }, icon('door', 'sm'), 'Arrivée sans RDV') : null),
    ),
    statsEl,
    lanesEl,
    cancelled,
  );
  await load();
  if (isToday) timer = setInterval(() => { if (document.visibilityState === 'visible') load().catch(() => {}); }, 30_000);
  return wrap;
}

function kpi(label, value, ic, color, foot) {
  return h('div', { class: 'kpi accent', style: { '--kpi-color': color } }, h('div', { class: 'k-label' }, icon(ic, 'sm'), label), h('div', { class: 'k-value' }, String(value)), foot ? h('div', { class: 'k-foot' }, foot) : null);
}

export { kpi, avatar };

// Agenda : vues jour (planning horaire), semaine et liste, filtrables par praticien et service.
import { h, clear, icon, get, store, go, setParams, todayYmd, addDays, fmtDate, STATUS, SOURCES, badge, empty, errorToast } from '../core.js';
import { openAppointmentForm } from '../shared.js';
import { appointmentMenu } from '../appointments.js';

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_PX = 64;

function mondayOf(ymd) {
  const d = new Date(`${ymd}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  return addDays(ymd, -day);
}

function colorFor(a) {
  if (a.status === 'annule' || a.status === 'absent') return ['#98a2b0', '#f1f3f6'];
  if (a.status === 'demande') return ['#8a6411', 'var(--gold-soft)'];
  if (a.status === 'arrive') return ['var(--st-attente)', 'var(--st-attente-bg)'];
  if (a.status === 'en_consultation') return ['var(--st-consult)', 'var(--st-consult-bg)'];
  if (a.status === 'termine') return ['var(--st-sorti)', 'var(--st-sorti-bg)'];
  return [a.practitionerColor || 'var(--st-venir)', 'var(--st-venir-bg)'];
}

function minutesOf(t) {
  const [hh, mm] = t.split(':').map(Number);
  return hh * 60 + mm;
}

export default async function agendaView({ route }) {
  const meta = store.meta;
  const p = route.params;
  const view = ['jour', 'semaine', 'liste'].includes(p.view) ? p.view : 'jour';
  const date = p.date || todayYmd();
  const filters = { practitionerId: p.pr || '', service: p.service || '' };
  const body = h('div');
  const write = store.can('agenda', 'ecriture');

  const range = view === 'semaine' ? { from: mondayOf(date), to: addDays(mondayOf(date), 6) } : view === 'liste' ? { from: date, to: addDays(date, 13) } : { date };

  async function load() {
    const q = new URLSearchParams({ ...range, ...(filters.practitionerId ? { practitionerId: filters.practitionerId } : {}) });
    let items = (await get(`/clinic/appointments?${q}`)).items;
    if (filters.service) items = items.filter((a) => a.service === filters.service);
    if (view === 'jour') renderDay(items);
    else if (view === 'semaine') renderWeek(items);
    else renderList(items);
  }
  const reload = () => load().catch(errorToast);

  function block(a) {
    const [c, bg] = colorFor(a);
    const el = h('div', { class: 'appt-block', style: { '--c': c, '--bgc': bg }, title: `${a.time || ''} ${a.name} — ${a.service}` },
      h('div', { class: 'row', style: { gap: '6px' } }, h('b', a.name), a.hasAllergy ? h('span', { class: 'badge allergy' }, '!') : null),
      h('div', { class: 'small' }, `${a.time || ''} · ${a.service || 'Service à préciser'}${a.practitionerName ? ` · ${a.practitionerName}` : ''}`),
      h('div', { class: 'tiny' }, STATUS[a.status].label));
    el.addEventListener('click', () => appointmentMenu(el, a, reload));
    return el;
  }

  function renderDay(items) {
    const timed = items.filter((a) => a.time).sort((x, y) => x.time.localeCompare(y.time));
    const untimed = items.filter((a) => !a.time);
    // Répartition en colonnes des rendez-vous qui se chevauchent.
    const cols = [];
    const placed = timed.map((a) => {
      const s = minutesOf(a.time);
      const e = s + (a.durationMin || 20);
      let ci = cols.findIndex((end) => end <= s);
      if (ci === -1) {
        cols.push(e);
        ci = cols.length - 1;
      } else cols[ci] = e;
      return { a, s, e, ci };
    });
    const n = Math.max(1, cols.length);
    const slots = h('div', { class: 'slots', style: { height: `${(END_HOUR - START_HOUR) * HOUR_PX}px` } });
    for (let hr = START_HOUR; hr < END_HOUR; hr++) {
      const line = h('div', { class: 'slot-line' });
      if (write) {
        line.addEventListener('dblclick', () => openAppointmentForm({ date, time: `${String(hr).padStart(2, '0')}:00`, practitionerId: filters.practitionerId, service: filters.service }, { onSaved: reload }));
        line.title = 'Double-cliquez pour créer un rendez-vous';
      }
      slots.append(line);
    }
    for (const { a, s, e, ci } of placed) {
      const top = ((Math.max(s, START_HOUR * 60) - START_HOUR * 60) / 60) * HOUR_PX;
      const height = Math.max(26, ((e - Math.max(s, START_HOUR * 60)) / 60) * HOUR_PX - 2);
      const el = block(a);
      el.style.setProperty('top', `${top}px`);
      el.style.setProperty('height', `${height}px`);
      el.style.setProperty('left', `calc(${(ci / n) * 100}% + 6px)`);
      el.style.setProperty('width', `calc(${100 / n}% - 12px)`);
      el.style.setProperty('right', 'auto');
      slots.append(el);
    }
    const hours = h('div', Array.from({ length: END_HOUR - START_HOUR }, (_x, i) => h('div', { class: 'hour' }, `${String(START_HOUR + i).padStart(2, '0')}:00`)));
    // Ligne « maintenant » et défilement automatique vers l'heure courante.
    const scroller = h('div', { class: 'panel-body dayview-scroll' }, h('div', { class: 'dayview' }, hours, slots));
    const now = new Date();
    const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
    if (date === todayYmd() && nowMin >= START_HOUR * 60 && nowMin <= END_HOUR * 60) {
      const line = h('div', { class: 'now-line', title: 'Maintenant' });
      line.style.setProperty('top', `${((nowMin - START_HOUR * 60) / 60) * HOUR_PX}px`);
      slots.append(line);
    }
    const focusMin = date === todayYmd() ? nowMin : placed.length ? placed[0].s : 8 * 60;
    setTimeout(() => { scroller.scrollTop = Math.max(0, ((focusMin - START_HOUR * 60) / 60 - 1) * HOUR_PX); }, 0);
    clear(
      body,
      h('div', { class: 'layout-2' },
        h('section', { class: 'panel' }, scroller, write ? h('div', { class: 'panel-foot small muted' }, 'Astuce : double-cliquez sur une heure pour créer un rendez-vous. Cliquez sur un rendez-vous pour le gérer.') : null),
        h('div', { class: 'stack' },
          h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('clock', 'sm'), 'Sans horaire'), badge(String(untimed.length))),
            h('div', { class: 'panel-body stack tight' }, untimed.length ? untimed.map((a) => { const el = block(a); el.style.setProperty('position', 'relative'); el.style.setProperty('left', '0'); el.style.setProperty('right', '0'); return el; }) : h('div', { class: 'small muted' }, 'Tous les rendez-vous ont un horaire.'))),
          h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Synthèse')), h('div', { class: 'panel-body stack tight small' },
            Object.entries(STATUS).map(([k, v]) => {
              const c = items.filter((a) => a.status === k).length;
              return c ? h('div', { class: 'row between' }, badge(v.label, v.cls), h('b', String(c))) : null;
            }),
            !items.length ? h('div', { class: 'muted' }, 'Aucun rendez-vous ce jour.') : null)))),
    );
  }

  function renderWeek(items) {
    const start = mondayOf(date);
    const days = Array.from({ length: 7 }, (_x, i) => addDays(start, i));
    clear(
      body,
      h('div', { class: 'week-grid' }, days.map((d) => {
        const list = items.filter((a) => a.date === d).sort((x, y) => (x.time || '99').localeCompare(y.time || '99'));
        return h('div', { class: `week-day ${d === todayYmd() ? 'today' : ''}` },
          h('div', { class: 'wd-head', onclick: () => go('agenda', { ...p, view: 'jour', date: d }) }, h('span', fmtDate(d, { weekday: true, noYear: true })), h('span', { class: 'muted' }, String(list.length))),
          h('div', { class: 'wd-body' }, list.map((a) => {
            const [c] = colorFor(a);
            const el = h('div', { class: 'week-item', style: { '--c': c }, title: `${a.name} — ${a.service}` }, `${a.time || '··:··'} ${a.name}`);
            el.addEventListener('click', () => appointmentMenu(el, a, reload));
            return el;
          })));
      })),
    );
  }

  function renderList(items) {
    clear(
      body,
      h('section', { class: 'panel' }, h('div', { class: 'table-wrap' }, items.length
        ? h('table', { class: 'table' },
            h('thead', h('tr', h('th', 'Date'), h('th', 'Heure'), h('th', 'Patient'), h('th', 'Service'), h('th', 'Praticien'), h('th', 'Canal'), h('th', 'Statut'), h('th', ''))),
            h('tbody', items.map((a) => {
              const btn = h('button', { class: 'icon-btn', 'aria-label': 'Actions' }, icon('chevronDown', 'sm'));
              btn.addEventListener('click', () => appointmentMenu(btn, a, reload));
              return h('tr', { class: ['annule', 'absent'].includes(a.status) ? 'dim' : '' },
                h('td', { class: 'nowrap' }, fmtDate(a.date, { weekday: true })),
                h('td', { class: 'mono' }, a.time || '—'),
                h('td', h('div', { class: 'cell-main' }, a.name), h('div', { class: 'cell-sub' }, a.phone)),
                h('td', a.service || '—'),
                h('td', a.practitionerName || '—'),
                h('td', { class: 'small' }, SOURCES[a.source] || a.source),
                h('td', badge(STATUS[a.status].label, STATUS[a.status].cls)),
                h('td', { class: 'actions' }, btn));
            })))
        : empty('Aucun rendez-vous sur les 14 prochains jours', null, 'calendar'))),
    );
  }

  const step = view === 'semaine' ? 7 : view === 'liste' ? 14 : 1;
  const prSelect = h('select', { class: 'input sm', style: { width: 'auto' }, 'aria-label': 'Praticien' },
    h('option', { value: '' }, 'Tous les praticiens'), meta.practitioners.map((pr) => h('option', { value: pr.id, selected: pr.id === filters.practitionerId }, pr.name)));
  prSelect.addEventListener('change', () => go('agenda', { ...p, pr: prSelect.value }));
  const svSelect = h('select', { class: 'input sm', style: { width: 'auto' }, 'aria-label': 'Service' },
    h('option', { value: '' }, 'Tous les services'), meta.services.map((s) => h('option', { value: s, selected: s === filters.service }, s)));
  svSelect.addEventListener('change', () => go('agenda', { ...p, service: svSelect.value }));
  const dateInput = h('input', { type: 'date', class: 'input sm', value: date, style: { width: 'auto' }, 'aria-label': 'Date' });
  dateInput.addEventListener('change', () => dateInput.value && go('agenda', { ...p, date: dateInput.value }));

  const title = view === 'semaine' ? `Semaine du ${fmtDate(mondayOf(date), { long: true })}` : view === 'liste' ? `Du ${fmtDate(date)} au ${fmtDate(addDays(date, 13))}` : fmtDate(date, { weekday: true, long: true });

  const wrap = h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Agenda'), h('div', { class: 'sub' }, title)),
      h('div', { class: 'row wrap' },
        h('div', { class: 'seg', role: 'tablist' }, ['jour', 'semaine', 'liste'].map((v) => h('button', { class: v === view ? 'on' : '', onclick: () => go('agenda', { ...p, view: v }) }, v[0].toUpperCase() + v.slice(1)))),
        h('div', { class: 'btn-group' },
          h('button', { class: 'btn sm', 'aria-label': 'Précédent', onclick: () => go('agenda', { ...p, date: addDays(date, -step) }) }, icon('chevronLeft', 'sm')),
          h('button', { class: 'btn sm', onclick: () => go('agenda', { ...p, date: todayYmd() }) }, 'Aujourd’hui'),
          h('button', { class: 'btn sm', 'aria-label': 'Suivant', onclick: () => go('agenda', { ...p, date: addDays(date, step) }) }, icon('chevronRight', 'sm'))),
        dateInput,
        write ? h('button', { class: 'btn primary', onclick: () => openAppointmentForm({ date, practitionerId: filters.practitionerId, service: filters.service }, { onSaved: reload }) }, icon('plus', 'sm'), 'Rendez-vous') : null)),
    h('div', { class: 'row wrap mb' }, prSelect, svSelect),
    body,
  );
  await load();
  void setParams;
  return wrap;
}

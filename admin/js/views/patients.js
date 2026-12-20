// Liste des patients : recherche instantanée, accès direct au dossier.
import { h, clear, icon, get, store, go, setParams, fmtDate, debounce, badge, empty, num, errorToast } from '../core.js';
import { openPatientForm, selection } from '../shared.js';

export default async function patientsView({ route }) {
  let q = route.params.q || '';
  let offset = 0;
  const limit = 50;
  const tbody = h('tbody');
  const info = h('div', { class: 'small muted' });
  const more = h('button', { class: 'btn sm hidden' }, 'Afficher plus');
  const sel = selection({ kind: 'patient', noun: (n) => `${n} patient(s) et tout leur dossier`, onDone: () => { offset = 0; load().catch(errorToast); } });

  async function load(append = false) {
    const r = await get(`/clinic/patients?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`);
    if (!append) {
      tbody.replaceChildren();
      sel.reset();
    }
    if (!r.items.length && !append) {
      tbody.append(h('tr', h('td', { colspan: 8 }, empty(q ? 'Aucun patient ne correspond' : 'Aucun patient enregistré', q ? 'Vérifiez l’orthographe ou cherchez par téléphone.' : 'Créez la première fiche patient.', 'users'))));
    }
    for (const p of r.items) {
      tbody.append(
        h('tr', { class: 'click', onclick: () => go(`patient/${p.id}`) },
          sel.cell(p.id),
          h('td', { class: 'mono' }, p.code),
          h('td', h('div', { class: 'cell-main' }, p.fullName, p.hasAllergy ? h('span', { class: 'badge allergy', style: { 'margin-left': '6px' } }, 'Allergie') : null), p.email ? h('div', { class: 'cell-sub' }, p.email) : null),
          h('td', { class: 'nowrap' }, p.sex === 'F' ? 'F' : p.sex === 'M' ? 'M' : '—', p.age !== null ? ` · ${p.age} ans` : ''),
          h('td', { class: 'nowrap' }, p.phone),
          h('td', p.insurer ? h('span', p.insurer, h('span', { class: 'muted' }, ` ${p.coverageRate}%`)) : h('span', { class: 'faint' }, '—')),
          h('td', { class: 'nowrap small' }, p.lastVisit ? fmtDate(p.lastVisit) : h('span', { class: 'faint' }, '—')),
          h('td', { class: 'actions' }, icon('chevronRight', 'sm'))),
      );
    }
    info.textContent = `${num(r.total)} patient${r.total > 1 ? 's' : ''}${q ? ' trouvé(s)' : ''}`;
    more.classList.toggle('hidden', offset + limit >= r.total);
  }

  more.addEventListener('click', () => {
    offset += limit;
    load(true).catch(errorToast);
  });

  const search = h('input', { class: 'input', placeholder: 'Nom, prénom, téléphone, n° de dossier, n° d’assurance…', value: q, 'aria-label': 'Rechercher un patient' });
  search.addEventListener(
    'input',
    debounce(() => {
      q = search.value.trim();
      offset = 0;
      setParams({ q });
      load().catch(errorToast);
    }, 220),
  );
  setTimeout(() => search.focus(), 50);

  const wrap = h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Patients'), h('div', { class: 'sub' }, 'Fiches administratives et accès aux dossiers médicaux.')),
      store.can('patients', 'ecriture') ? h('button', { class: 'btn primary', onclick: () => openPatientForm() }, icon('userPlus', 'sm'), 'Nouveau patient') : null),
    h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('div', { class: 'input-icon grow', style: { 'max-width': '560px' } }, icon('search', 'sm'), search), info),
      sel.bar,
      h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', h('tr', sel.headCell(), h('th', 'Dossier'), h('th', 'Patient'), h('th', 'Sexe / âge'), h('th', 'Téléphone'), h('th', 'Assurance'), h('th', 'Dernière visite'), h('th', ''))),
        tbody)),
      h('div', { class: 'panel-foot center' }, more)),
  );
  await load();
  void badge;
  void clear;
  return wrap;
}

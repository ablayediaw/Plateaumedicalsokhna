// Composants partagés : sélecteur de patient, formulaires patient / rendez-vous, impressions.
import {
  h, clear, icon, get, post, patch, store, drawer, field, input, select, textarea, formError, toast, debounce,
  events, go, fmtDate, fmtDateTime, money, todayYmd, ApiError, badge, num, modal,
} from './core.js';

export const changed = () => events.dispatchEvent(new Event('data-changed'));

/* ------------------------------------------------------------------ */
/* Suppression protégée : code du superviseur, puis corbeille          */
/* ------------------------------------------------------------------ */

const DELETE_NOTES = {
  patient: 'Toute la fiche part à la corbeille : rendez-vous, consultations, ordonnances, examens, factures, paiements et hospitalisations.',
  invoice: 'La facture et ses paiements partent à la corbeille (ils sortent des recettes).',
  hospitalization: 'Le séjour et sa facture (avec les paiements) partent à la corbeille.',
  appointment: 'Le rendez-vous part à la corbeille. Les factures et consultations liées restent.',
  expense: 'La dépense part à la corbeille (elle sort des charges).',
  request: 'La demande reçue du site part à la corbeille.',
};

export const canDelete = () => store.can('suppression', 'ecriture');

/** Demande le code du superviseur puis supprime ; tout reste restaurable depuis la corbeille. */
export function askDelete(kind, id, what, onDone) {
  const many = Array.isArray(id);
  const code = input({ type: 'password', autocomplete: 'off', placeholder: 'Mot de passe du superviseur' });
  const reason = input({ placeholder: 'Ex : doublon, saisie de test, erreur…' });
  const err = formError();
  const layer = modal({
    title: `Supprimer ${what}`,
    cls: 'danger-modal',
    body: h('div', { class: 'stack' },
      h('div', { class: 'form-note gold' }, icon('alert', 'sm'), ' ', DELETE_NOTES[kind] || ''),
      h('p', { class: 'small muted' }, 'Rien n’est perdu : l’élément reste dans la corbeille, d’où il peut être restauré à l’identique. Seul le superviseur peut l’effacer définitivement.'),
      err.el,
      field('Motif', reason),
      field('Code de suppression', code, { required: true, hint: 'Le mot de passe du superviseur' })),
    actions: [
      { label: 'Annuler' },
      { label: 'Supprimer', cls: 'danger', icon: 'trash', onClick: async () => {
        err.hide();
        if (!code.value) {
          err.show('Saisissez le code (mot de passe du superviseur).');
          return false;
        }
        try {
          const out = many
            ? await post('/clinic/delete/many', { kind, ids: id, code: code.value, reason: reason.value })
            : await post('/clinic/delete', { kind, id, code: code.value, reason: reason.value });
          toast(`Supprimé : ${out.items} élément(s) mis à la corbeille.`);
          changed();
          if (onDone) onDone(out);
          return true;
        } catch (e) {
          err.show(e.message);
          code.value = '';
          code.focus();
          return false;
        }
      } },
    ],
  });
  setTimeout(() => code.focus(), 40);
  return layer;
}

/**
 * Sélection dans une liste (cases à cocher) : « Tout sélectionner », « Désélectionner »,
 * « Supprimer la sélection ». Visible seulement pour les personnes autorisées à supprimer.
 *   const sel = selection({ kind: 'patient', noun: (n) => `${n} patient(s)`, onDone: reload });
 *   thead : sel.headCell() · chaque ligne : sel.cell(id) · au-dessus du tableau : sel.bar
 */
export function selection({ kind, noun, onDone, actions = null }) {
  const enabled = actions ? true : canDelete();
  const selected = new Set();
  const boxes = new Map();
  const head = h('input', { type: 'checkbox', 'aria-label': 'Tout sélectionner' });
  const count = h('b');
  const paint = () => {
    for (const id of [...selected]) if (!boxes.has(id)) selected.delete(id);
    count.textContent = `${selected.size} sélectionné(s) sur ${boxes.size}`;
    bar.classList.toggle('hidden', !selected.size);
    head.checked = boxes.size > 0 && selected.size === boxes.size;
    head.indeterminate = selected.size > 0 && selected.size < boxes.size;
    for (const [id, b] of boxes) {
      b.checked = selected.has(id);
      const tr = b.closest('tr');
      if (tr) tr.classList.toggle('selected', selected.has(id));
    }
  };
  const all = () => { for (const id of boxes.keys()) selected.add(id); paint(); };
  const none = () => { selected.clear(); paint(); };
  const ids = () => [...selected];
  const done = () => { none(); if (onDone) onDone(); };
  const buttons = actions
    ? actions.map((a) => h('button', { class: `btn sm ${a.cls || ''}`, type: 'button', onclick: () => a.run(ids(), done) }, a.icon ? icon(a.icon, 'sm') : null, a.label))
    : [h('button', { class: 'btn sm danger', type: 'button', onclick: () => askDelete(kind, ids(), noun(selected.size), done) }, icon('trash', 'sm'), 'Supprimer la sélection')];
  const bar = h('div', { class: 'select-bar hidden', role: 'region', 'aria-label': 'Sélection' },
    icon('check', 'sm'), count,
    h('button', { class: 'btn sm ghost', type: 'button', onclick: all }, 'Tout sélectionner'),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: none }, 'Désélectionner'),
    h('span', { class: 'grow' }),
    buttons);
  head.addEventListener('change', () => (head.checked ? all() : none()));
  return {
    enabled,
    bar: enabled ? bar : null,
    headCell: () => (enabled ? h('th', { class: 'sel' }, head) : null),
    cell(id) {
      if (!enabled) return null;
      const b = h('input', { type: 'checkbox', 'aria-label': 'Sélectionner' });
      b.addEventListener('change', () => { if (b.checked) selected.add(id); else selected.delete(id); paint(); });
      boxes.set(id, b);
      queueMicrotask(paint);
      return h('td', { class: 'sel', onclick: (e) => { e.stopPropagation(); if (e.target !== b) b.click(); } }, b);
    },
    reset() { boxes.clear(); selected.clear(); paint(); },
  };
}

/** Enregistrer une dépense : accessible depuis le tableau de bord, la caisse, le Bilan et le menu « Nouveau ». */
export const canAddExpense = () => store.can('finances', 'ecriture');

export async function openExpenseForm(onDone) {
  const meta = await store.loadMeta();
  const err = formError();
  const label = input({ placeholder: 'Ex. : achat de réactifs' });
  const amount = input({ type: 'number', min: 1, inputmode: 'numeric' });
  const category = select(meta.expenseCategories, meta.expenseCategories[0]);
  const date = input({ type: 'date', value: todayYmd(), max: todayYmd() });
  const method = select(Object.entries(meta.paymentMethods).map(([value, l]) => ({ value, label: l })), 'especes');
  const supplier = input({ placeholder: 'Facultatif' });
  const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Enregistrer');
  const layer = drawer({ title: 'Nouvelle dépense', body: h('div', { class: 'stack' }, err.el, field('Libellé', label, { required: true }), h('div', { class: 'grid-2' }, field('Montant (FCFA)', amount, { required: true }), field('Date', date), field('Catégorie', category), field('Payé par', method)), field('Fournisseur', supplier)), foot: [h('button', { class: 'btn', onclick: () => layer.close() }, 'Annuler'), save] });
  setTimeout(() => label.focus(), 60);
  save.addEventListener('click', async () => {
    err.hide();
    save.disabled = true;
    try {
      await post('/clinic/expenses', { label: label.value, amount: amount.value, category: category.value, date: date.value, method: method.value, supplier: supplier.value });
      toast('Dépense enregistrée.');
      layer.close();
      changed();
      if (onDone) onDone();
    } catch (e) {
      err.show(e.message);
    } finally {
      save.disabled = false;
    }
  });
}

/** Bouton « Supprimer », visible uniquement pour le superviseur et les personnes désignées. */
export function deleteButton(kind, id, what, onDone, { cls = 'btn sm ghost danger-text', label = 'Supprimer' } = {}) {
  if (!canDelete()) return null;
  return h('button', { class: cls, type: 'button', title: 'Supprimer (code du superviseur demandé)', onclick: (e) => { e.stopPropagation(); askDelete(kind, id, what, onDone); } }, icon('trash', 'sm'), label);
}

/* ------------------------------------------------------------------ */
/* Sélecteur de patient                                                */
/* ------------------------------------------------------------------ */

export function patientPicker({ onPick, placeholder = 'Rechercher un patient (nom, téléphone, n° dossier)…', initial = null, allowCreate = true }) {
  const wrap = h('div', { class: 'stack tight', style: { position: 'relative' } });
  const box = h('div', { class: 'input-icon' }, icon('search', 'sm'), input({ placeholder, autocomplete: 'off', 'aria-label': 'Patient' }));
  const inp = box.querySelector('input');
  const list = h('div', { class: 'menu hidden', style: { position: 'absolute', top: '42px', left: '0', right: '0', 'max-height': '280px', overflow: 'auto' } });
  const chosen = h('div', { class: 'hidden' });
  let current = null;

  function showChosen(p) {
    current = p;
    box.classList.add('hidden');
    chosen.classList.remove('hidden');
    clear(
      chosen,
      h(
        'div',
        { class: 'row', style: { border: '1px solid var(--line)', 'border-radius': '8px', padding: '8px 10px', background: 'var(--surface-2)' } },
        icon('user'),
        h('div', { class: 'grow' }, h('b', p.fullName), h('div', { class: 'small muted' }, `${p.code} · ${p.phone}${p.age !== null && p.age !== undefined ? ` · ${p.age} ans` : ''}${p.insurer ? ` · ${p.insurer} ${p.coverageRate}%` : ''}`)),
        p.hasAllergy ? badge('Allergie', 'allergy') : null,
        h('button', { class: 'btn xs', type: 'button', onclick: () => reset() }, 'Changer'),
      ),
    );
    onPick(p);
  }
  function reset() {
    current = null;
    chosen.classList.add('hidden');
    box.classList.remove('hidden');
    inp.value = '';
    inp.focus();
    onPick(null);
  }
  const search = debounce(async () => {
    const q = inp.value.trim();
    if (q.length < 2) {
      list.classList.add('hidden');
      return;
    }
    try {
      const r = await get(`/clinic/patients?q=${encodeURIComponent(q)}&limit=8`);
      clear(
        list,
        r.items.map((p) =>
          h('button', { type: 'button', onclick: () => { list.classList.add('hidden'); showChosen(p); } },
            icon('user', 'sm'),
            h('span', { class: 'grow' }, h('b', p.fullName), h('span', { class: 'small muted' }, ` · ${p.code} · ${p.phone}`)),
            p.hasAllergy ? badge('Allergie', 'allergy') : null),
        ),
        !r.items.length ? h('div', { class: 'small muted', style: { padding: '8px 10px' } }, 'Aucun patient trouvé.') : null,
        allowCreate && store.can('patients', 'ecriture')
          ? [h('hr'), h('button', { type: 'button', onclick: () => { list.classList.add('hidden'); openPatientForm(null, { prefill: guessPrefill(q), onSaved: showChosen }); } }, icon('userPlus', 'sm'), `Créer une fiche pour « ${q} »`)]
          : null,
      );
      list.classList.remove('hidden');
    } catch {
      /* ignore */
    }
  }, 200);
  inp.addEventListener('input', search);
  inp.addEventListener('blur', () => setTimeout(() => list.classList.add('hidden'), 200));
  wrap.append(box, chosen, list);
  if (initial) showChosen(initial);
  return { el: wrap, get value() { return current; }, set: showChosen, reset };
}

function guessPrefill(q) {
  const digits = q.replace(/\D/g, '');
  if (digits.length >= 6) return { phone: q };
  const parts = q.trim().split(/\s+/);
  return { lastName: parts[0] || '', firstName: parts.slice(1).join(' ') };
}

/* ------------------------------------------------------------------ */
/* Fiche patient (création / modification)                             */
/* ------------------------------------------------------------------ */

export function openPatientForm(patient = null, { onSaved, prefill = {} } = {}) {
  const meta = store.meta;
  const p = { ...prefill, ...(patient || {}) };
  const err = formError();
  const f = {
    lastName: input({ value: p.lastName || '', autocomplete: 'off' }),
    firstName: input({ value: p.firstName || '', autocomplete: 'off' }),
    sex: select([{ value: '', label: '—' }, { value: 'F', label: 'Femme' }, { value: 'M', label: 'Homme' }], p.sex || ''),
    age: input({ type: 'number', min: 0, max: 120, inputmode: 'numeric', value: p.age ?? '', placeholder: 'Ex : 34' }),
    phone: input({ type: 'tel', value: p.phone || '', placeholder: '77 000 00 00' }),
    phone2: input({ type: 'tel', value: p.phone2 || '' }),
    email: input({ type: 'email', value: p.email || '' }),
    address: input({ value: p.address || '', placeholder: 'Quartier, ville' }),
    profession: input({ value: p.profession || '' }),
    insurer: input({ value: p.insurer || '', list: 'insurers-list', placeholder: 'Aucune' }),
    insuranceNumber: input({ value: p.insuranceNumber || '' }),
    coverageRate: input({ type: 'number', min: 0, max: 100, value: p.coverageRate ?? 0 }),
    emergencyName: input({ value: p.emergencyName || '' }),
    emergencyPhone: input({ type: 'tel', value: p.emergencyPhone || '' }),
    adminNotes: textarea({ value: p.adminNotes || '', rows: 2 }),
  };
  const datalist = h('datalist', { id: 'insurers-list' }, (meta.clinic.insurers || []).map((i) => h('option', { value: i })));
  const body = h(
    'div',
    { class: 'stack gap-l' },
    err.el,
    h('div', { class: 'grid-2' },
      field('Nom', f.lastName, { required: true }),
      field('Prénom(s)', f.firstName),
      field('Sexe', f.sex),
      field('Âge (ans)', f.age),
      field('Téléphone', f.phone, { required: true }),
      field('Autre téléphone', f.phone2),
      field('E-mail', f.email),
      field('Profession', f.profession),
      field('Adresse', f.address, { cls: 'span-2' })),
    h('div', h('div', { class: 'label-like mb' }, 'Prise en charge'), h('div', { class: 'grid-3' }, field('Assurance / IPM', f.insurer), field('N° d’adhérent', f.insuranceNumber), field('Taux couvert (%)', f.coverageRate)), datalist),
    h('div', h('div', { class: 'label-like mb' }, 'Personne à prévenir'), h('div', { class: 'grid-2' }, field('Nom', f.emergencyName), field('Téléphone', f.emergencyPhone))),
    field('Notes administratives', f.adminNotes, { hint: 'Informations non médicales uniquement (préférences de contact, accompagnant…). Les données médicales vont dans le dossier.' }),
  );
  const save = h('button', { class: 'btn primary', type: 'button' }, icon('check', 'sm'), patient ? 'Enregistrer' : 'Créer la fiche');
  const layer = drawer({ title: patient ? `Modifier · ${patient.fullName}` : 'Nouvelle fiche patient', subtitle: patient ? patient.code : 'Le numéro de dossier est attribué automatiquement', body, foot: [h('button', { class: 'btn', type: 'button', onclick: () => layer.close() }, 'Annuler'), save] });

  async function submit(force = false) {
    err.hide();
    save.disabled = true;
    const payload = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
    // Âge inchangé : on garde la date déjà connue ; sinon le serveur en déduit une date estimée.
    if (patient && patient.birthDate && String(patient.age) === String(payload.age)) payload.birthDate = patient.birthDate;
    try {
      const saved = patient ? await patch(`/clinic/patients/${patient.id}`, payload) : await post('/clinic/patients', { ...payload, force });
      layer.close();
      toast(patient ? 'Fiche patient mise à jour.' : `Fiche ${saved.code} créée.`);
      changed();
      if (onSaved) onSaved(saved);
      else if (!patient) go(`patient/${saved.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.body.duplicates) {
        err.show('Un patient similaire existe déjà. Vérifiez avant de créer un doublon :');
        err.el.append(
          h('div', { class: 'stack tight mt' },
            e.body.duplicates.map((d) =>
              h('div', { class: 'row', style: { background: '#fff', padding: '6px 8px', 'border-radius': '6px', color: 'var(--ink)' } },
                h('div', { class: 'grow' }, h('b', d.fullName), h('span', { class: 'small muted' }, ` · ${d.code} · ${d.phone}${d.age !== null && d.age !== undefined ? ` · ${d.age} ans` : ''}`)),
                h('button', { class: 'btn xs', type: 'button', onclick: () => { layer.close(); if (onSaved) onSaved(d); else go(`patient/${d.id}`); } }, 'Utiliser cette fiche'))),
            h('button', { class: 'btn sm', type: 'button', onclick: () => submit(true) }, 'C’est une autre personne : créer quand même')),
        );
      } else err.show(e.message);
    } finally {
      save.disabled = false;
    }
  }
  save.addEventListener('click', () => submit(false));
  return layer;
}

/* ------------------------------------------------------------------ */
/* Rendez-vous / arrivée                                               */
/* ------------------------------------------------------------------ */

export function openAppointmentForm(defaults = {}, { appointment = null, onSaved } = {}) {
  const meta = store.meta;
  const a = appointment || {};
  const err = formError();
  let patient = null;
  const picker = patientPicker({
    onPick: (p) => {
      patient = p;
      freeFields.classList.toggle('hidden', Boolean(p));
    },
    initial: defaults.patient || null,
  });
  const name = input({ value: a.name || defaults.name || '', placeholder: 'Nom complet (si pas encore de fiche)' });
  const phone = input({ type: 'tel', value: a.phone || defaults.phone || '' });
  const freeFields = h('div', { class: `grid-2 ${a.patientId || defaults.patient ? 'hidden' : ''}` }, field('Nom du patient', name), field('Téléphone', phone));
  const service = select([{ value: '', label: 'Choisir un service…' }, ...meta.services], a.service || defaults.service || '');
  const practitioner = select([], '');
  function fillPractitioners() {
    const s = service.value;
    const list = meta.practitioners.filter((p) => !s || (p.services || ['*']).includes('*') || (p.services || []).includes(s));
    clear(practitioner, h('option', { value: '' }, 'Non attribué'), list.map((p) => h('option', { value: p.id, selected: p.id === (a.practitionerId || defaults.practitionerId) }, `${p.name} — ${p.title}`)));
  }
  service.addEventListener('change', fillPractitioners);
  fillPractitioners();
  const date = input({ type: 'date', value: a.date || defaults.date || todayYmd() });
  const time = input({ type: 'time', value: a.time || defaults.time || '', step: 300 });
  const duration = select([10, 15, 20, 30, 45, 60, 90].map((m) => ({ value: m, label: `${m} min` })), a.durationMin || 20);
  const source = select(Object.entries({ telephone: 'Téléphone', whatsapp: 'WhatsApp', accueil: 'Sur place', site: 'Site web', interne: 'Interne' }).map(([value, label]) => ({ value, label })), a.source || ('telephone'));
  const reason = textarea({ value: a.reason || '', rows: 2, placeholder: 'Motif de la visite (facultatif)' });
  const notes = textarea({ value: a.notes || '', rows: 2, placeholder: 'Note interne (facultatif)' });

  const body = h(
    'div',
    { class: 'stack gap-l' },
    err.el,
    !appointment || !a.patientId ? field('Patient', picker.el, { required: true }) : h('div', { class: 'form-note' }, h('b', a.name), ` · ${a.phone || ''}`),
    !appointment || !a.patientId ? freeFields : null,
    h('div', { class: 'grid-2' }, field('Service', service), field('Praticien', practitioner)),
    h('div', { class: 'grid-3' }, field('Date', date, { required: true }), field('Heure', time), field('Durée', duration)),
    field('Canal', source),
    field('Motif', reason),
    field('Note interne', notes),
  );
  const save = h('button', { class: 'btn primary', type: 'button' }, icon('check', 'sm'), appointment ? 'Enregistrer' : 'Créer le rendez-vous');
  const layer = drawer({
    title: appointment ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous',
    body,
    foot: [appointment ? deleteButton('appointment', appointment.id, 'ce rendez-vous', () => { layer.close(); if (onSaved) onSaved({}); }, { cls: 'btn ghost danger-text' }) : null, h('span', { class: 'grow' }), h('button', { class: 'btn', type: 'button', onclick: () => layer.close() }, 'Annuler'), save],
  });
  save.addEventListener('click', async () => {
    err.hide();
    const payload = {
      service: service.value,
      practitionerId: practitioner.value,
      reason: reason.value,
      notes: notes.value,
    };
    if (!appointment || !a.patientId) {
      if (patient) payload.patientId = patient.id;
      else {
        payload.name = name.value;
        payload.phone = phone.value;
      }
    }
    else Object.assign(payload, { date: date.value, time: time.value, durationMin: duration.value, source: source.value });
    save.disabled = true;
    try {
      const saved = appointment ? await patch(`/clinic/appointments/${appointment.id}`, payload) : await post('/clinic/appointments', payload);
      layer.close();
      toast('Rendez-vous enregistré.');
      changed();
      if (onSaved) onSaved(saved);
    } catch (e) {
      err.show(e.message);
    } finally {
      save.disabled = false;
    }
  });
  return layer;
}

/** Carte de chiffre clé (tableau de bord, hospitalisation…). */
export function kpi(label, value, ic, color, foot) {
  return h('div', { class: 'kpi accent', style: { '--kpi-color': color } }, h('div', { class: 'k-label' }, icon(ic, 'sm'), label), h('div', { class: 'k-value' }, String(value)), foot ? h('div', { class: 'k-foot' }, foot) : null);
}

/* ------------------------------------------------------------------ */
/* Impressions                                                         */
/* ------------------------------------------------------------------ */

// Reçu : papier thermique 80 mm (largeur imprimée 72 mm) ou 58 mm (≈ 48 mm), marges nulles,
// longueur de page = longueur réelle du ticket (pas de papier blanc avant la coupe).
const PAPER = { 80: { print: 72 }, 58: { print: 48 } };
const PX_PER_MM = 96 / 25.4;

export function printNodes(nodes, { ticket = false, paper = "80" } = {}) {
  const pr = document.getElementById('print-root');
  const w = paper === '58' ? '58' : '80';
  pr.className = ticket ? `ticket ticket-${w}` : '';
  clear(pr, nodes);
  document.getElementById('ticket-page')?.remove();
  const imgs = [...pr.querySelectorAll('img')];
  Promise.all(imgs.map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; })))).then(async () => {
    if (ticket) {
      pr.classList.add('measure');
      const first = pr.querySelector(':scope > .ticket-doc') || pr;
      const mm = Math.max(...[...pr.querySelectorAll(':scope > .ticket-doc')].map((el) => el.getBoundingClientRect().height), first.getBoundingClientRect().height) / PX_PER_MM;
      pr.classList.remove('measure');
      const link = h('link', { id: 'ticket-page', rel: 'stylesheet', media: 'print', href: `/api/print/page.css?w=${w}&h=${Math.ceil(mm + 5)}` });
      await new Promise((r) => { link.onload = r; link.onerror = r; document.head.append(link); });
    }
    // Titre vide pendant l’impression : rien d’autre que le document ne doit apparaître sur le papier.
    const title = document.title;
    document.title = ' ';
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
    setTimeout(() => { if (document.title === ' ') document.title = title; }, 3000);
  });
}

export function docHead(clinic) {
  return h(
    'div',
    { class: 'doc-head' },
    h('img', { src: '/assets/pms/logo.webp', alt: '' }),
    h('div', { class: 'clinic' }, h('b', clinic.name), h('div', clinic.tagline || ''), h('div', clinic.address || ''), h('div', (clinic.phones || []).join(' · ')), clinic.email ? h('div', clinic.email) : null, clinic.ninea ? h('div', `NINEA : ${clinic.ninea}`) : null),
  );
}

export function printPrescription(rx) {
  const p = rx.patient;
  printNodes(
    h(
      'div',
      { class: 'doc' },
      docHead(rx.clinic),
      h('div', { class: 'row between' },
        h('div', h('b', rx.practitionerName), h('div', { class: 'small' }, rx.practitionerTitle || ''), rx.service ? h('div', { class: 'small' }, rx.service) : null),
        h('div', { class: 'right small' }, `Dakar, le ${fmtDate(rx.createdAt, { long: true })}`, h('br'), `N° ${rx.number}`)),
      h('h1', 'Ordonnance'),
      h('p', h('b', 'Patient : '), `${p.fullName}`, p.age !== null ? ` — ${p.age} ans` : '', p.sex ? ` — ${p.sex === 'F' ? 'F' : 'M'}` : '', h('span', { class: 'small' }, `   (dossier ${p.code})`)),
      h('div', { class: 'mt-l' }, rx.items.map((it, i) =>
        h('div', { class: 'rx-item' }, h('b', `${i + 1}. ${it.drug}`), it.quantity ? ` — Qté : ${it.quantity}` : '', h('div', it.dosage || ''), it.duration ? h('div', { class: 'small' }, `Durée : ${it.duration}`) : null))),
      rx.notes ? h('p', { class: 'mt' }, h('i', rx.notes)) : null,
      h('div', { class: 'sign' }, h('div', 'Signature et cachet', h('br'), h('br'), h('br'), rx.practitionerName)),
      h('div', { class: 'foot' }, `${rx.clinic.name} · ${rx.clinic.address} · ${(rx.clinic.phones || []).join(' · ')}`),
    ),
  );
}

export function printReceipt(inv) {
  const c = inv.clinic;
  const line = (l, r, cls = '') => h('div', { class: `l ${cls}` }, h('span', l), h('span', { class: 'r' }, r));
  const paid = inv.payments.filter((p) => !p.cancelled);
  const copy = (who) =>
    h(
      'div',
      { class: 'ticket-doc' },
      who ? h('div', { class: 'c copy-label' }, `— ${who} —`) : null,
      h('img', { src: '/assets/pms/logo.webp', alt: '' }),
      h('div', { class: 'c name' }, c.name),
      h('div', { class: 'c small' }, c.address),
      h('div', { class: 'c small' }, `Tél. ${(c.phones || []).join(' / ')}${c.ninea ? ` · NINEA ${c.ninea}` : ''}`),
      h('div', { class: 'c title' }, inv.status === 'annulee' ? 'REÇU ANNULÉ' : 'REÇU DE PAIEMENT'),
      line('N°', inv.number),
      line('Date', fmtDateTime(inv.createdAt)),
      line('Patient', inv.patientName),
      inv.patientCode ? line('Dossier', inv.patientCode) : null,
      h('hr'),
      inv.items.map((it) => h('div', { class: 'item' },
        h('div', it.label),
        line(it.qty > 1 ? `  ${it.qty} × ${money(it.unitPrice ?? it.amount / it.qty)}` : '', money(it.amount)))),
      h('hr'),
      line('Total actes', money(inv.subtotal)),
      inv.discount ? line('Remise', `-${money(inv.discount)}`) : null,
      inv.insuranceAmount ? line(`Part ${String(inv.insurer || 'assurance').split(' (')[0]} ${inv.insuranceRate}%`, `-${money(inv.insuranceAmount)}`) : null,
      h('div', { class: 'total' }, line('NET À PAYER', money(inv.total))),
      paid.map((p) => line(p.methodLabel, money(p.amount))),
      inv.balance > 0 ? line('RESTE DÛ', money(inv.balance), 'strong') : line('Statut', inv.status === 'annulee' ? 'ANNULÉ' : 'SOLDÉ', 'strong'),
      h('hr'),
      h('div', { class: 'c thanks' }, 'Merci de votre confiance.'),
      h('div', { class: 'c' }, 'Prompt rétablissement !'),
    );
  // Deux exemplaires identiques, coupés séparément : un pour le patient, un pour la clinique.
  printNodes([copy(null), copy('CLINIQUE')], { ticket: true, paper: c.receiptPaper });
}

export function printInvoiceA4(inv) {
  const copy = (who) =>
    h(
      'div',
      { class: 'doc invoice-copy' },
      who ? h('div', { class: 'copy-label' }, who) : null,
      docHead(inv.clinic),
      h('h1', 'Facture'),
      h('div', { class: 'row between' },
        h('div', h('b', 'Patient : '), inv.patientName, inv.patientCode ? ` (${inv.patientCode})` : '', inv.insurer ? h('div', `Assurance : ${inv.insurer} — ${inv.insuranceRate}%`) : null),
        h('div', { class: 'right' }, h('b', inv.number), h('br'), fmtDate(inv.date, { long: true }))),
      h('table',
        h('thead', h('tr', h('th', 'Acte'), h('th', 'Code'), h('th', { class: 'right' }, 'Qté'), h('th', { class: 'right' }, 'P.U.'), h('th', { class: 'right' }, 'Montant'))),
        h('tbody', inv.items.map((it) => h('tr', h('td', it.label), h('td', it.code), h('td', { class: 'right' }, String(it.qty)), h('td', { class: 'right' }, num(it.unitPrice)), h('td', { class: 'right' }, num(it.amount)))))),
      h('table', { style: { width: '50%', 'margin-left': 'auto' } },
        h('tbody',
          h('tr', h('td', 'Sous-total'), h('td', { class: 'right' }, money(inv.subtotal))),
          inv.discount ? h('tr', h('td', 'Remise'), h('td', { class: 'right' }, `- ${money(inv.discount)}`)) : null,
          inv.insuranceAmount ? h('tr', h('td', `Part ${inv.insurer || 'assurance'} (${inv.insuranceRate}%)`), h('td', { class: 'right' }, `- ${money(inv.insuranceAmount)}`)) : null,
          h('tr', h('td', h('b', 'Net à payer par le patient')), h('td', { class: 'right' }, h('b', money(inv.total)))),
          h('tr', h('td', 'Déjà réglé'), h('td', { class: 'right' }, money(inv.paid))),
          h('tr', h('td', h('b', 'Reste dû')), h('td', { class: 'right' }, h('b', money(inv.balance)))))),
      h('div', { class: 'thanks' }, h('b', 'Merci de votre confiance.'), h('br'), 'Prompt rétablissement !'),
      h('div', { class: 'foot' }, `${inv.clinic.name} · ${inv.clinic.address}${inv.clinic.ninea ? ` · NINEA ${inv.clinic.ninea}` : ''}`),
    );
  // Deux exemplaires, chacun sur sa page : un pour le patient, un pour la clinique.
  printNodes([copy(null), copy('Clinique')]);
}

export function printClose(close) {
  printNodes(
    h(
      'div',
      { class: 'doc' },
      docHead(close.clinic),
      h('h1', `Clôture de caisse — ${fmtDate(close.date, { long: true })}`),
      h('table', h('thead', h('tr', h('th', 'Moyen de paiement'), h('th', { class: 'right' }, 'Opérations'), h('th', { class: 'right' }, 'Montant'))),
        h('tbody', close.byMethod.map((m) => h('tr', h('td', m.label), h('td', { class: 'right' }, String(m.n)), h('td', { class: 'right' }, money(m.total)))),
          h('tr', h('td', h('b', 'Total encaissé')), h('td'), h('td', { class: 'right' }, h('b', money(close.total)))))),
      h('table', h('thead', h('tr', h('th', 'Caissier'), h('th', { class: 'right' }, 'Opérations'), h('th', { class: 'right' }, 'Montant'))),
        h('tbody', close.byCashier.map((c) => h('tr', h('td', c.by_name), h('td', { class: 'right' }, String(c.n)), h('td', { class: 'right' }, money(c.total)))))),
      h('p', h('b', 'Espèces attendues en caisse : '), money(close.cashExpected), ' (encaissements en espèces − dépenses payées en espèces)'),
      close.cancelled.length ? h('p', h('b', 'Annulations du jour : '), close.cancelled.map((c) => `${c.number} (${money(c.total)}, ${c.cancelled_reason})`).join(' ; ')) : null,
      h('div', { class: 'sign' }, h('div', 'Visa du responsable')),
    ),
  );
}

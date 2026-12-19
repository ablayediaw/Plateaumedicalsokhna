// Dossier patient : identité, dossier médical chiffré, consultations, ordonnances, examens, factures, traçabilité.
import {
  h, clear, icon, get, post, put, store, go, setParams, modal, toast, errorToast, field, input, select, textarea,
  fmtDate, fmtDateTime, relTime, money, badge, empty, avatar, STATUS, INVOICE_STATUS,
} from '../core.js';
import { openPatientForm, openAppointmentForm, printPrescription, changed, deleteButton } from '../shared.js';

const MED_FIELDS = [
  ['allergies', 'Allergies', 'Médicaments, aliments, latex… (« Aucune » si aucune connue)'],
  ['antecedentsMedicaux', 'Antécédents médicaux', 'HTA, diabète, asthme, drépanocytose…'],
  ['antecedentsChirurgicaux', 'Antécédents chirurgicaux', ''],
  ['antecedentsFamiliaux', 'Antécédents familiaux', ''],
  ['traitements', 'Traitements en cours', ''],
  ['habitudes', 'Mode de vie', 'Tabac, alcool, activité physique…'],
  ['gynecoObstetrique', 'Gynéco-obstétrique', 'Gestité, parité, DDR, contraception…'],
  ['vaccinations', 'Vaccinations', ''],
  ['notes', 'Notes médicales', ''],
];
const BLOOD = ['', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];
const VITALS = [
  ['taSys', 'TA', ''],
  ['pouls', 'Pouls', 'bpm'],
  ['temperature', 'T°', '°C'],
  ['spo2', 'SpO₂', '%'],
  ['poids', 'Poids', 'kg'],
  ['taille', 'Taille', 'cm'],
  ['glycemie', 'Glycémie', 'g/L'],
];

export function vitalsLine(v = {}) {
  const parts = [];
  if (v.taSys || v.taDia) parts.push(h('span', { class: 'vital-read' }, h('span', { class: 'muted' }, 'TA'), h('b', `${v.taSys || '?'}/${v.taDia || '?'}`)));
  for (const [k, label, unit] of VITALS.slice(1)) {
    if (v[k]) parts.push(h('span', { class: 'vital-read' }, h('span', { class: 'muted' }, label), h('b', v[k]), unit ? h('span', { class: 'muted small' }, unit) : null));
  }
  if (v.poids && v.taille) {
    const imc = Number(v.poids) / (Number(v.taille) / 100) ** 2;
    if (Number.isFinite(imc)) parts.push(h('span', { class: 'vital-read' }, h('span', { class: 'muted' }, 'IMC'), h('b', imc.toFixed(1))));
  }
  return parts.length ? h('div', parts) : null;
}

export function encounterCard(e, { onOpen } = {}) {
  const sections = [
    ['motif', 'Motif'],
    ['histoire', 'Histoire de la maladie'],
    ['examen', 'Examen clinique'],
    ['diagnostic', 'Diagnostic'],
    ['conduite', 'Conduite à tenir'],
    ['notes', 'Notes'],
  ].filter(([k]) => e[k]);
  return h(
    'article',
    { class: 'encounter-card' },
    h('div', { class: 'ec-head' },
      icon('stethoscope', 'sm'),
      h('b', fmtDateTime(e.createdAt)),
      h('span', { class: 'muted' }, `${e.service || 'Consultation'} · ${e.practitionerName || e.createdBy}`),
      h('span', { class: 'grow' }),
      e.status === 'valide' ? badge('Validée', 'ok') : badge('Brouillon', 'warn'),
      onOpen ? h('button', { class: 'btn xs', onclick: onOpen }, e.status === 'brouillon' ? 'Reprendre' : 'Ouvrir') : null),
    h('div', { class: 'ec-body' },
      vitalsLine(e.vitals),
      sections.map(([k, label]) => h('div', { class: 'ec-section' }, h('h5', label), h('p', e[k]))),
      !sections.length && !vitalsLine(e.vitals) ? h('div', { class: 'muted small' }, 'Consultation vide.') : null,
      e.addenda.map((a) => h('div', { class: 'addendum' }, h('div', { class: 'tiny muted' }, `Complément du ${fmtDateTime(a.at)} — ${a.by}`), a.text))),
  );
}

export function openPrescriptionForm(patient, { encounterId = null, service = '', allergies = '', onSaved } = {}) {
  const lines = h('div', { class: 'stack tight' });
  function addLine(v = {}) {
    const row = h('div', { class: 'rx-line' },
      input({ placeholder: 'Médicament, dosage, forme', value: v.drug || '', class: 'input sm', list: 'drug-list' }),
      input({ placeholder: 'Posologie (ex. 1 cp matin et soir)', value: v.dosage || '', class: 'input sm' }),
      input({ placeholder: 'Durée', value: v.duration || '', class: 'input sm' }),
      input({ placeholder: 'Qté', value: v.quantity || '', class: 'input sm' }),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Retirer', onclick: () => row.remove() }, icon('x', 'sm')));
    lines.append(row);
    row.querySelector('input').focus();
  }
  const common = ['Paracétamol 1 g', 'Amoxicilline 1 g', 'Ibuprofène 400 mg', 'Métronidazole 500 mg', 'Oméprazole 20 mg', 'Amlodipine 5 mg', 'Metformine 850 mg', 'Artéméther-Luméfantrine', 'Fer + acide folique', 'Sels de réhydratation orale', 'Cétirizine 10 mg', 'Salbutamol inhalateur'];
  const datalist = h('datalist', { id: 'drug-list' }, common.map((d) => h('option', { value: d })));
  const notes = textarea({ rows: 2, placeholder: 'Conseils, renouvellement… (facultatif)' });
  addLine();
  modal({
    title: `Ordonnance — ${patient.fullName}`,
    wide: true,
    body: h('div', { class: 'stack' },
      patient.hasAllergy ? h('div', { class: 'allergy-strip', style: { margin: '0' } }, icon('alert', 'sm'), allergies ? `ALLERGIE : ${allergies}` : 'Allergie connue : vérifiez le dossier avant de prescrire.') : null,
      lines, datalist,
      h('button', { class: 'btn sm', type: 'button', onclick: () => addLine(), style: { 'align-self': 'flex-start' } }, icon('plus', 'sm'), 'Ajouter un médicament'),
      field('Notes', notes)),
    actions: [
      { label: 'Annuler' },
      {
        label: 'Enregistrer et imprimer',
        cls: 'primary',
        icon: 'printer',
        onClick: async () => {
          const items = [...lines.children].map((row) => {
            const [drug, dosage, duration, quantity] = [...row.querySelectorAll('input')].map((i) => i.value.trim());
            return { drug, dosage, duration, quantity };
          }).filter((it) => it.drug);
          if (!items.length) {
            toast('Ajoutez au moins un médicament.', 'err');
            return false;
          }
          try {
            const rx = await post('/clinic/prescriptions', { patientId: patient.id, encounterId, service, items, notes: notes.value });
            toast(`Ordonnance ${rx.number} enregistrée.`);
            printPrescription(rx);
            if (onSaved) onSaved(rx);
            return true;
          } catch (e) {
            errorToast(e);
            return false;
          }
        },
      },
    ],
  });
}

export function openExamForm(patient, { encounterId = null, onSaved } = {}) {
  const meta = store.meta;
  const category = select([{ value: 'biologie', label: 'Biologie (laboratoire)' }, { value: 'imagerie', label: 'Imagerie' }, { value: 'autre', label: 'Autre' }], 'biologie');
  const service = select(meta.services.filter((s) => ['Biologie médicale', 'Radiographie', 'Échographie', 'Cardiologie', 'Ophtalmologie'].includes(s)).map((s) => ({ value: s, label: s })), 'Biologie médicale');
  category.addEventListener('change', () => {
    service.value = category.value === 'biologie' ? 'Biologie médicale' : category.value === 'imagerie' ? 'Radiographie' : service.value;
  });
  const label = input({ placeholder: 'Ex. : NFS, glycémie à jeun, créatininémie', list: 'exam-list' });
  const list = h('datalist', { id: 'exam-list' }, ['NFS', 'Glycémie à jeun', 'HbA1c', 'Créatininémie', 'Bilan lipidique', 'Goutte épaisse / TDR paludisme', 'CRP', 'Groupage sanguin', 'Test de grossesse (β-hCG)', 'ECBU', 'Échographie pelvienne', 'Échographie obstétricale', 'Radiographie thoracique', 'ECG'].map((x) => h('option', { value: x })));
  const urgent = h('input', { type: 'checkbox' });
  const info = textarea({ rows: 2, placeholder: 'Renseignements cliniques utiles au laboratoire / radiologue' });
  modal({
    title: `Demande d’examen — ${patient.fullName}`,
    body: h('div', { class: 'stack' }, h('div', { class: 'grid-2' }, field('Type', category), field('Service réalisant', service)), field('Examen(s) demandé(s)', label, { required: true }), list, field('Renseignements cliniques', info), h('label', { class: 'check' }, urgent, 'Urgent')),
    actions: [
      { label: 'Annuler' },
      {
        label: 'Envoyer la demande',
        cls: 'primary',
        onClick: async () => {
          try {
            const x = await post('/clinic/exams', { patientId: patient.id, encounterId, category: category.value, service: service.value, label: label.value, clinicalInfo: info.value, urgent: urgent.checked });
            toast('Demande d’examen envoyée.');
            changed();
            if (onSaved) onSaved(x);
            return true;
          } catch (e) {
            errorToast(e);
            return false;
          }
        },
      },
    ],
  });
}

export default async function patientView({ route }) {
  const id = route.parts[1];
  const tab = route.params.tab || 'resume';
  const canDossier = store.can('dossier');
  const canDossierWrite = store.can('dossier', 'ecriture');
  const canCash = store.can('caisse');
  const patient = await get(`/clinic/patients/${id}`);
  let dossier = null;
  if (canDossier) dossier = await get(`/clinic/patients/${id}/dossier`);
  const appointments = store.can('agenda') ? (await get(`/clinic/appointments?patientId=${id}`)).items : dossier ? dossier.appointments : [];
  const invoices = canCash && !dossier ? (await get(`/clinic/invoices?patientId=${id}`)).items : dossier ? dossier.invoices : [];
  const reload = () => go(`patient/${id}`, { tab: route.params.tab });
  // Une consultation ouverte depuis le dossier est rattachée au rendez-vous du jour (salle d'attente).
  const todayStr = new Date().toISOString().slice(0, 10);
  const openVisit = appointments.find((a) => a.date === todayStr && ['arrive', 'confirme', 'en_consultation'].includes(a.status)) || null;
  async function startEncounter() {
    try {
      const enc = await post('/clinic/encounters', { patientId: id, appointmentId: openVisit ? openVisit.id : null });
      go(`consultation/${enc.id}`);
    } catch (e) {
      errorToast(e);
    }
  }

  const p = dossier ? dossier.patient : patient;
  const medical = dossier ? dossier.medical : null;

  const tabs = [
    ['resume', 'Résumé', 'user'],
    canDossier && ['medical', 'Antécédents', 'heart'],
    canDossier && ['consultations', 'Consultations', 'stethoscope', dossier.encounters.length],
    canDossier && ['ordonnances', 'Ordonnances', 'pill', dossier.prescriptions.length],
    canDossier && ['examens', 'Examens', 'flask', dossier.exams.length],
    (canCash || (dossier && dossier.invoices.length)) && ['factures', 'Factures', 'receipt', invoices.length],
    store.me.supervisor && ['acces', 'Traçabilité', 'history'],
  ].filter(Boolean);
  const body = h('div');

  const banner = h(
    'div',
    { class: 'patient-banner' },
    avatar(p.fullName, p.sex === 'F' ? '#be185d' : p.sex === 'M' ? '#1f5286' : '#54606e', 'xl'),
    h('div', { class: 'grow' },
      h('div', { class: 'row wrap' }, h('h1', p.fullName), h('span', { class: 'mono muted' }, p.code), p.archived ? badge('Archivé') : null),
      h('div', { class: 'facts' },
        p.sex ? h('span', p.sex === 'F' ? 'Femme' : 'Homme') : null,
        p.age !== null ? h('span', `${p.age} ans${p.birthDate ? ` (${fmtDate(p.birthDate)})` : ''}`) : null,
        h('span', icon('phone', 'sm'), p.phone),
        p.insurer ? h('span', icon('shield', 'sm'), `${p.insurer} · ${p.coverageRate}%`) : null,
        medical && medical.bloodGroup ? h('span', icon('heart', 'sm'), `Groupe ${medical.bloodGroup}`) : null)),
    h('div', { class: 'row wrap' },
      canDossier ? h('span', { class: 'secure-note', title: 'Données médicales chiffrées en base ; chaque ouverture du dossier est enregistrée.' }, icon('lock', 'sm'), 'Dossier chiffré · accès tracé') : null,
      store.can('patients', 'ecriture') ? h('button', { class: 'btn sm', onclick: () => openPatientForm(p, { onSaved: reload }) }, icon('edit', 'sm'), 'Modifier') : null,
      store.can('agenda', 'ecriture') ? h('button', { class: 'btn sm', onclick: () => openAppointmentForm({ patient: p }, { onSaved: reload }) }, icon('calendar', 'sm'), 'Rendez-vous') : null,
      canDossierWrite ? h('button', { class: 'btn sm primary', onclick: startEncounter }, icon('stethoscope', 'sm'), 'Consultation') : null,
      store.can('caisse', 'ecriture') ? h('button', { class: 'btn sm', onclick: () => go('passage', { patient: p.id }) }, icon('wallet', 'sm'), 'Passage / encaisser') : null,
      deleteButton('patient', p.id, `le dossier de ${p.fullName}`, () => go('patients'))),
  );

  function renderTab(t) {
    setParams({ tab: t });
    wrap.querySelectorAll('.tab').forEach((el) => el.classList.toggle('on', el.dataset.tab === t));
    if (t === 'resume') return clear(body, resume());
    if (t === 'medical') return clear(body, medicalTab());
    if (t === 'consultations') return clear(body, consultationsTab());
    if (t === 'ordonnances') return clear(body, prescriptionsTab());
    if (t === 'examens') return clear(body, examsTab());
    if (t === 'factures') return clear(body, invoicesTab());
    if (t === 'acces') return accessTab();
    return clear(body, resume());
  }

  function resume() {
    const upcoming = appointments.filter((a) => a.date >= new Date().toISOString().slice(0, 10) && !['annule', 'absent', 'termine'].includes(a.status));
    const past = appointments.filter((a) => !upcoming.includes(a)).sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, 12);
    const kv = (label, value) => [h('dt', label), h('dd', value || h('span', { class: 'faint' }, '—'))];
    return h('div', { class: 'layout-2' },
      h('div', { class: 'stack gap-l' },
        medical && (medical.allergies || medical.antecedentsMedicaux || medical.traitements)
          ? h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('heart', 'sm'), 'Essentiel médical'), h('button', { class: 'btn xs', onclick: () => renderTab('medical') }, 'Tout voir')),
              h('div', { class: 'panel-body grid-3' },
                h('div', { class: `med-block ${p.hasAllergy ? 'alert' : ''}` }, h('h4', 'Allergies'), h('p', medical.allergies || 'Non renseigné')),
                h('div', { class: 'med-block' }, h('h4', 'Antécédents'), h('p', medical.antecedentsMedicaux || 'Non renseigné')),
                h('div', { class: 'med-block' }, h('h4', 'Traitements'), h('p', medical.traitements || 'Non renseigné'))))
          : null,
        dossier && dossier.encounters[0]
          ? h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('stethoscope', 'sm'), 'Dernière consultation'), h('button', { class: 'btn xs', onclick: () => renderTab('consultations') }, 'Historique')), h('div', { class: 'panel-body' }, encounterCard(dossier.encounters[0], { onOpen: () => go(`consultation/${dossier.encounters[0].id}`) })))
          : null,
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('calendar', 'sm'), 'Rendez-vous')),
          h('div', { class: 'panel-body flush' }, appointments.length
            ? h('table', { class: 'table' }, h('tbody', [...upcoming, ...past].map((a) => h('tr', { class: ['annule', 'absent'].includes(a.status) ? 'dim' : '' },
                h('td', { class: 'nowrap' }, fmtDate(a.date, { weekday: true })), h('td', { class: 'mono' }, a.time || '—'), h('td', a.service || '—'), h('td', { class: 'small muted' }, a.practitionerName || ''),
                h('td', { class: 'right' }, STATUS[a.status] ? badge(STATUS[a.status].label, STATUS[a.status].cls) : a.status)))))
            : empty('Aucun rendez-vous', null, 'calendar')))),
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('user', 'sm'), 'Identité & contacts')),
          h('dl', { class: 'panel-body kv', style: { margin: '0' } },
            kv('N° de dossier', h('span', { class: 'mono' }, p.code)), kv('Téléphone', p.phone), kv('Autre téléphone', p.phone2), kv('E-mail', p.email), kv('Adresse', p.address), kv('Profession', p.profession),
            kv('Assurance', p.insurer ? `${p.insurer} — ${p.coverageRate}%` : ''), kv('N° d’adhérent', p.insuranceNumber), kv('À prévenir', p.emergencyName ? `${p.emergencyName} · ${p.emergencyPhone}` : ''),
            kv('Notes', p.adminNotes), kv('Créé le', fmtDate(p.createdAt)))),
        !canDossier ? h('div', { class: 'form-note' }, icon('lock', 'sm'), ' Le dossier médical n’est pas accessible avec votre profil.') : null),
    );
  }

  function medicalTab() {
    if (!canDossierWrite) {
      return h('div', { class: 'grid-2' },
        h('div', { class: 'med-block' }, h('h4', 'Groupe sanguin'), h('p', medical.bloodGroup || 'Non renseigné')),
        MED_FIELDS.map(([k, label]) => h('div', { class: `med-block ${k === 'allergies' && p.hasAllergy ? 'alert' : ''}` }, h('h4', label), h('p', medical[k] || 'Non renseigné'))));
    }
    const inputs = {};
    const blood = select(BLOOD.map((b) => ({ value: b, label: b || '—' })), medical.bloodGroup || '');
    const grid = h('div', { class: 'grid-2' }, field('Groupe sanguin', blood));
    for (const [k, label, hint] of MED_FIELDS) {
      if (k === 'gynecoObstetrique' && p.sex === 'M') continue;
      inputs[k] = textarea({ value: medical[k] || '', rows: k === 'notes' ? 4 : 2, placeholder: hint });
      grid.append(field(label, inputs[k], { cls: k === 'notes' || k === 'allergies' ? 'span-2' : '' }));
    }
    const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Enregistrer les antécédents');
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        const payload = { bloodGroup: blood.value };
        for (const [k, el] of Object.entries(inputs)) payload[k] = el.value;
        const r = await put(`/clinic/patients/${p.id}/medical`, payload);
        Object.assign(medical, r.medical);
        toast('Antécédents enregistrés (chiffrés).');
        reload();
      } catch (e) {
        errorToast(e);
      } finally {
        save.disabled = false;
      }
    });
    return h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('heart', 'sm'), 'Antécédents & informations médicales'), h('span', { class: 'secure-note' }, icon('lock', 'sm'), 'Chiffré')), h('div', { class: 'panel-body' }, grid), h('div', { class: 'panel-foot row between' }, h('span', { class: 'small muted' }, 'Chaque modification est enregistrée dans le journal d’audit.'), save));
  }

  function hiddenNote(n, what) {
    return n ? h('div', { class: 'form-note' }, icon('lock', 'sm'), ` ${n} ${what} d’autres services ne sont pas visibles avec votre profil.`) : null;
  }

  function consultationsTab() {
    return h('div', { class: 'stack' },
      canDossierWrite ? h('div', h('button', { class: 'btn primary', onclick: startEncounter }, icon('plus', 'sm'), 'Nouvelle consultation')) : null,
      hiddenNote(dossier.hidden.encounters, 'consultation(s)'),
      dossier.encounters.length ? dossier.encounters.map((e) => encounterCard(e, { onOpen: () => go(`consultation/${e.id}`) })) : empty('Aucune consultation', null, 'stethoscope'));
  }

  function prescriptionsTab() {
    return h('div', { class: 'stack' },
      canDossierWrite ? h('div', h('button', { class: 'btn primary', onclick: () => openPrescriptionForm(p, { allergies: medical ? medical.allergies : '', onSaved: reload }) }, icon('plus', 'sm'), 'Nouvelle ordonnance')) : null,
      hiddenNote(dossier.hidden.prescriptions, 'ordonnance(s)'),
      h('section', { class: 'panel' }, dossier.prescriptions.length
        ? h('table', { class: 'table' }, h('thead', h('tr', h('th', 'N°'), h('th', 'Date'), h('th', 'Prescripteur'), h('th', 'Médicaments'), h('th', ''))),
            h('tbody', dossier.prescriptions.map((rx) => h('tr',
              h('td', { class: 'mono' }, rx.number), h('td', { class: 'nowrap' }, fmtDate(rx.createdAt)), h('td', rx.practitionerName),
              h('td', rx.items.map((it) => h('div', h('b', it.drug), h('span', { class: 'muted small' }, ` — ${it.dosage}${it.duration ? `, ${it.duration}` : ''}`)))),
              h('td', { class: 'actions' }, h('button', { class: 'btn xs', onclick: async () => { try { printPrescription(await get(`/clinic/prescriptions/${rx.id}`)); } catch (e) { errorToast(e); } } }, icon('printer', 'sm'), 'Imprimer'))))))
        : empty('Aucune ordonnance', null, 'pill')));
  }

  function examsTab() {
    return h('div', { class: 'stack' },
      canDossierWrite ? h('div', h('button', { class: 'btn primary', onclick: () => openExamForm(p, { onSaved: reload }) }, icon('plus', 'sm'), 'Demander un examen')) : null,
      hiddenNote(dossier.hidden.exams, 'examen(s)'),
      dossier.exams.length
        ? dossier.exams.map((x) => h('article', { class: 'encounter-card' },
            h('div', { class: 'ec-head' }, icon('flask', 'sm'), h('b', x.label), h('span', { class: 'muted small' }, `${x.service} · demandé par ${x.requestedBy} le ${fmtDate(x.requestedAt)}`), h('span', { class: 'grow' }), x.urgent ? badge('Urgent', 'danger') : null, badge(x.status === 'resultat' ? 'Résultat disponible' : x.status === 'en_cours' ? 'En cours' : x.status === 'annule' ? 'Annulé' : 'Demandé', x.status === 'resultat' ? 'ok' : x.status === 'annule' ? '' : 'warn')),
            h('div', { class: 'ec-body' },
              x.clinicalInfo ? h('div', { class: 'ec-section' }, h('h5', 'Renseignements'), h('p', x.clinicalInfo)) : null,
              x.result ? h('div', { class: 'ec-section' }, h('h5', `Résultat — ${x.resultBy}, ${fmtDateTime(x.resultAt)}`), h('p', x.result)) : null,
              x.conclusion ? h('div', { class: 'ec-section' }, h('h5', 'Conclusion'), h('p', x.conclusion)) : null)))
        : empty('Aucun examen', null, 'flask'));
  }

  function invoicesTab() {
    return h('section', { class: 'panel' }, invoices.length
      ? h('table', { class: 'table' }, h('thead', h('tr', h('th', 'N°'), h('th', 'Date'), h('th', { class: 'right' }, 'Total'), h('th', { class: 'right' }, 'Reste dû'), h('th', 'Statut'))),
          h('tbody', invoices.map((i) => h('tr', { class: canCash ? 'click' : '', onclick: () => canCash && go('caisse', { tab: 'factures', open: i.id }) },
            h('td', { class: 'mono' }, i.number), h('td', fmtDate(i.date)), h('td', { class: 'right num' }, money(i.total)), h('td', { class: 'right num' }, money(i.balance ?? i.total - i.paid)),
            h('td', badge(INVOICE_STATUS[i.status].label, INVOICE_STATUS[i.status].cls))))))
      : empty('Aucune facture', null, 'receipt'));
  }

  async function accessTab() {
    clear(body, h('div', { class: 'loading' }, h('span', { class: 'spinner' })));
    try {
      const r = await get(`/supervision/audit?patient=${p.id}&limit=200`);
      clear(body, h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h3', icon('history', 'sm'), 'Qui a consulté ou modifié ce dossier'), h('span', { class: 'small muted' }, `${r.items.length} événement(s)`)),
        r.items.length
          ? h('table', { class: 'table' }, h('thead', h('tr', h('th', 'Date'), h('th', 'Utilisateur'), h('th', 'Action'), h('th', 'Détail'), h('th', 'Poste'))),
              h('tbody', r.items.map((a) => h('tr', h('td', { class: 'nowrap' }, fmtDateTime(a.at)), h('td', h('b', a.user_name)), h('td', { class: 'mono small' }, a.action), h('td', a.summary), h('td', { class: 'mono small muted' }, a.ip)))))
          : empty('Aucun accès enregistré', null, 'history')));
    } catch (e) {
      clear(body, h('div', { class: 'form-error' }, e.message));
    }
  }

  const wrap = h(
    'div',
    h('div', { class: 'crumbs' }, h('a', { href: '#/patients' }, 'Patients'), icon('chevronRight', 'sm'), p.fullName),
    p.hasAllergy && medical ? h('div', { class: 'allergy-strip', role: 'alert' }, icon('alert'), `ALLERGIE : ${medical.allergies}`) : p.hasAllergy ? h('div', { class: 'allergy-strip', role: 'alert' }, icon('alert'), 'Allergie connue — voir le dossier médical') : null,
    banner,
    h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([key, label, ic, count]) =>
      h('button', { class: `tab ${key === tab ? 'on' : ''}`, dataset: { tab: key }, role: 'tab', onclick: () => renderTab(key) }, icon(ic, 'sm'), label, count ? h('span', { class: 'count' }, String(count)) : null))),
    body,
  );
  renderTab(tabs.some((t) => t[0] === tab) ? tab : 'resume');
  void relTime;
  return wrap;
}

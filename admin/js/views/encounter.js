// Consultation : constantes, observation, diagnostic, ordonnance, examens — enregistrement automatique.
import {
  h, clear, icon, get, post, patch, del, store, go, toast, errorToast, confirmDialog, field, textarea, select,
  fmtDateTime, fmtTime, badge, debounce, avatar,
} from '../core.js';
import { encounterCard, openPrescriptionForm, openExamForm, vitalsLine } from './patient.js';
import { changed, printPrescription } from '../shared.js';

const VITAL_INPUTS = [
  ['taSys', 'TA systolique', 'mmHg'],
  ['taDia', 'TA diastolique', 'mmHg'],
  ['pouls', 'Pouls', 'bpm'],
  ['temperature', 'Température', '°C'],
  ['spo2', 'SpO₂', '%'],
  ['frequenceResp', 'Fréq. resp.', '/min'],
  ['poids', 'Poids', 'kg'],
  ['taille', 'Taille', 'cm'],
  ['glycemie', 'Glycémie', 'g/L'],
];

const SECTIONS = [
  ['motif', 'Motif de consultation', 2],
  ['histoire', 'Histoire de la maladie / interrogatoire', 4],
  ['examen', 'Examen clinique', 4],
  ['diagnostic', 'Diagnostic / hypothèses', 2],
  ['conduite', 'Conduite à tenir', 3],
  ['notes', 'Notes', 2],
];

export default async function encounterView({ route }) {
  const id = route.parts[1];
  let enc = await get(`/clinic/encounters/${id}`);
  const dossier = await get(`/clinic/patients/${enc.patientId}/dossier`);
  const p = dossier.patient;
  const med = dossier.medical;
  const meta = store.meta;
  const editable = enc.status === 'brouillon' && store.can('dossier', 'ecriture') && (enc.practitionerId === store.me.user.id || ['direction', 'superviseur'].includes(store.me.user.role));
  const saveState = h('span', { class: 'small muted' }, editable ? 'Enregistrement automatique' : '');
  const prescriptions = dossier.prescriptions.filter((rx) => rx.encounterId === enc.id);
  const exams = dossier.exams.filter((x) => x.encounterId === enc.id);

  const vitals = {};
  const texts = {};
  const service = select([{ value: '', label: 'Service…' }, ...meta.services.map((s) => ({ value: s, label: s }))], enc.service || '', { disabled: !editable, 'aria-label': 'Service' });
  service.classList.add('sm');
  service.style.setProperty('width', 'auto');

  let dirty = false;
  const save = debounce(async () => {
    if (!editable) return;
    const payload = { service: service.value, vitals: {} };
    for (const [k, el] of Object.entries(vitals)) payload.vitals[k] = el.value;
    for (const [k, el] of Object.entries(texts)) payload[k] = el.value;
    try {
      enc = await patch(`/clinic/encounters/${id}`, payload);
      dirty = false;
      saveState.textContent = `Enregistré à ${fmtTime(new Date().toISOString())}`;
    } catch (e) {
      saveState.textContent = 'Échec de l’enregistrement';
      errorToast(e);
    }
  }, 900);
  const touch = () => {
    dirty = true;
    saveState.textContent = 'Modifications en cours…';
    save();
  };
  service.addEventListener('change', touch);

  function vitalsBlock() {
    if (!editable) return vitalsLine(enc.vitals) || h('div', { class: 'muted small' }, 'Aucune constante relevée.');
    return h('div', { class: 'vitals' }, VITAL_INPUTS.map(([k, label, unit]) => {
      const inp = h('input', { inputmode: 'decimal', value: enc.vitals[k] || '', 'aria-label': label, placeholder: '—' });
      inp.addEventListener('input', touch);
      vitals[k] = inp;
      return h('div', { class: 'vital' }, h('label', label), inp, h('span', { class: 'unit' }, unit));
    }));
  }

  function sectionsBlock() {
    if (!editable) return encounterCard(enc);
    return h('div', { class: 'stack' }, SECTIONS.map(([k, label, rows]) => {
      const ta = textarea({ value: enc[k] || '', rows });
      ta.addEventListener('input', touch);
      texts[k] = ta;
      return field(label, ta);
    }));
  }

  const actionsBar = h('div', { class: 'row wrap' });
  if (store.can('dossier', 'ecriture')) {
    actionsBar.append(
      h('button', { class: 'btn', onclick: () => openPrescriptionForm(p, { encounterId: enc.id, service: enc.service, allergies: med.allergies, onSaved: () => go(`consultation/${id}`) }) }, icon('pill', 'sm'), 'Ordonnance'),
      h('button', { class: 'btn', onclick: () => openExamForm(p, { encounterId: enc.id, onSaved: () => go(`consultation/${id}`) }) }, icon('flask', 'sm'), 'Demander un examen'),
    );
  }
  if (editable) {
    actionsBar.append(
      h('span', { class: 'grow' }),
      h('button', { class: 'btn danger', onclick: async () => {
        if (!(await confirmDialog({ title: 'Supprimer le brouillon', message: 'Ce brouillon de consultation sera définitivement supprimé.', confirmLabel: 'Supprimer', danger: true }))) return;
        try {
          await del(`/clinic/encounters/${id}`);
          changed();
          go(`patient/${p.id}`, { tab: 'consultations' });
        } catch (e) { errorToast(e); }
      } }, icon('trash', 'sm'), 'Supprimer'),
      h('button', { class: 'btn primary', onclick: async () => {
        if (dirty) await save.flush?.();
        const ok = await confirmDialog({ title: 'Valider la consultation', message: 'Une fois validée, la consultation est verrouillée : elle ne pourra plus être modifiée, seulement complétée par un ajout daté. Le rendez-vous passe en « Vu » (à encaisser).', confirmLabel: 'Valider et verrouiller' });
        if (!ok) return;
        try {
          const payload = { service: service.value, vitals: {} };
          for (const [k, el] of Object.entries(vitals)) payload.vitals[k] = el.value;
          for (const [k, el] of Object.entries(texts)) payload[k] = el.value;
          await patch(`/clinic/encounters/${id}`, payload);
          await post(`/clinic/encounters/${id}/validate`);
          toast('Consultation validée.');
          changed();
          go(`patient/${p.id}`, { tab: 'consultations' });
        } catch (e) { errorToast(e); }
      } }, icon('lock', 'sm'), 'Valider et verrouiller'),
    );
  }

  let addendumBlock = null;
  if (!editable && enc.status === 'valide' && store.can('dossier', 'ecriture')) {
    const ta = textarea({ rows: 3, placeholder: 'Complément daté et signé (résultat reçu, évolution, correction…)' });
    addendumBlock = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('edit', 'sm'), 'Ajouter un complément')), h('div', { class: 'panel-body stack' }, ta,
      h('div', h('button', { class: 'btn primary sm', onclick: async () => {
        if (!ta.value.trim()) return;
        try {
          await post(`/clinic/encounters/${id}/addendum`, { text: ta.value });
          toast('Complément ajouté.');
          go(`consultation/${id}`);
        } catch (e) { errorToast(e); }
      } }, 'Ajouter'))));
  }

  const previous = dossier.encounters.filter((e) => e.id !== enc.id).slice(0, 4);

  const wrap = h(
    'div',
    h('div', { class: 'crumbs' }, h('a', { href: '#/patients' }, 'Patients'), icon('chevronRight', 'sm'), h('a', { href: `#/patient/${p.id}` }, p.fullName), icon('chevronRight', 'sm'), 'Consultation'),
    p.hasAllergy ? h('div', { class: 'allergy-strip', role: 'alert' }, icon('alert'), `ALLERGIE : ${med.allergies}`) : null,
    h('div', { class: 'patient-banner' },
      avatar(p.fullName, p.sex === 'F' ? '#be185d' : '#1f5286', 'lg'),
      h('div', { class: 'grow' },
        h('div', { class: 'row wrap' }, h('h1', p.fullName), h('span', { class: 'mono muted' }, p.code)),
        h('div', { class: 'facts' }, p.age !== null ? h('span', `${p.age} ans`) : null, p.sex ? h('span', p.sex === 'F' ? 'Femme' : 'Homme') : null, med.bloodGroup ? h('span', `Groupe ${med.bloodGroup}`) : null, p.insurer ? h('span', `${p.insurer} ${p.coverageRate}%`) : null)),
      h('div', { class: 'row wrap' },
        service,
        enc.status === 'valide' ? badge(`Validée le ${fmtDateTime(enc.validatedAt)}`, 'ok') : badge('Brouillon', 'warn'),
        saveState)),
    h('div', { class: 'layout-2 wide-side' },
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('activity', 'sm'), 'Constantes')), h('div', { class: 'panel-body' }, vitalsBlock())),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('stethoscope', 'sm'), 'Observation'), h('span', { class: 'secure-note' }, icon('lock', 'sm'), 'Chiffré')), h('div', { class: 'panel-body' }, sectionsBlock())),
        addendumBlock,
        actionsBar),
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('heart', 'sm'), 'Antécédents')),
          h('div', { class: 'panel-body stack tight' },
            [['allergies', 'Allergies'], ['antecedentsMedicaux', 'Médicaux'], ['antecedentsChirurgicaux', 'Chirurgicaux'], ['traitements', 'Traitements en cours'], ['gynecoObstetrique', 'Gynéco-obstétrique']]
              .filter(([k]) => med[k])
              .map(([k, label]) => h('div', { class: `med-block ${k === 'allergies' && p.hasAllergy ? 'alert' : ''}` }, h('h4', label), h('p', med[k]))),
            !med.allergies && !med.antecedentsMedicaux && !med.traitements ? h('div', { class: 'small muted' }, 'Aucun antécédent renseigné. ', h('a', { href: `#/patient/${p.id}?tab=medical` }, 'Compléter')) : null)),
        prescriptions.length || exams.length
          ? h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('file', 'sm'), 'Prescriptions de cette consultation')),
              h('div', { class: 'panel-body stack tight' },
                prescriptions.map((rx) => h('div', { class: 'row' }, icon('pill', 'sm'), h('span', { class: 'grow' }, `${rx.number} · ${rx.items.length} médicament(s)`), h('button', { class: 'btn xs', onclick: async () => printPrescription(await get(`/clinic/prescriptions/${rx.id}`)) }, icon('printer', 'sm')))),
                exams.map((x) => h('div', { class: 'row' }, icon('flask', 'sm'), h('span', { class: 'grow' }, x.label), badge(x.status === 'resultat' ? 'Résultat' : 'En attente', x.status === 'resultat' ? 'ok' : 'warn')))))
          : null,
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('history', 'sm'), 'Consultations précédentes')),
          h('div', { class: 'panel-body stack tight' }, previous.length
            ? previous.map((e) => h('a', { href: `#/consultation/${e.id}`, class: 'med-block', style: { display: 'block', color: 'inherit' } },
                h('h4', `${fmtDateTime(e.createdAt)} · ${e.service || ''}`), h('p', e.diagnostic || e.motif || '—'), h('div', { class: 'tiny muted' }, e.practitionerName)))
            : h('div', { class: 'small muted' }, 'Première consultation enregistrée.'))))),
  );
  window.addEventListener('beforeunload', (e) => {
    if (dirty) e.preventDefault();
  });
  void clear;
  return wrap;
}

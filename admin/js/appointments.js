// Actions sur un rendez-vous (agenda, demandes du site).
import { h, post, patch, store, go, toast, errorToast, confirmDialog, showMenu, modal } from './core.js';
import { openAppointmentForm, patientPicker, changed } from './shared.js';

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
  if (!['annule', 'termine', 'absent'].includes(a.status) && (write || store.can('dossier', 'ecriture'))) {
    items.push({ label: 'Commencer la consultation', icon: 'stethoscope', onClick: () => startConsultation(a).then(after) });
  }
  if (store.can('caisse', 'ecriture') && !['annule', 'absent'].includes(a.status)) {
    items.push({ label: 'Facturer (passage patient)', icon: 'receipt', onClick: () => go('passage', { rdv: a.id, ...(a.patientId ? { patient: a.patientId } : {}) }) });
  }
  if (write) {
    items.push({ label: 'Modifier', icon: 'edit', onClick: () => openAppointmentForm({}, { appointment: a, onSaved: after }) });
    if (a.status === 'demande') items.push({ label: 'Confirmer', icon: 'check', onClick: async () => { if (await setStatus(a, 'confirme')) after(); } });
    if (['confirme', 'demande', 'arrive'].includes(a.status)) items.push({ label: 'Absent', icon: 'ban', onClick: async () => { if (await setStatus(a, 'absent')) after(); } });
    if (a.status === 'en_consultation') items.push({ label: 'Terminer la visite', icon: 'check', onClick: async () => { if (await setStatus(a, 'termine')) after(); } });
    if (!['annule', 'termine'].includes(a.status)) items.push('-', { label: 'Annuler le rendez-vous', icon: 'x', danger: true, onClick: () => cancelAppointment(a, after) });
  }
  if (a.phone) items.push('-', { label: `Appeler ${a.phone}`, icon: 'phone', onClick: () => { location.href = `tel:${a.phone.replace(/\s/g, '')}`; } });
  showMenu(anchor, items);
}

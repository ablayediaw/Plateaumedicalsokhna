// Demandes reçues via le site public : rendez-vous en ligne et devis optique.
import { h, icon, get, patch, post, store, go, toast, errorToast, fmtDateTime, relTime, fmtDate, badge, empty, SOURCES, confirmDialog } from '../core.js';
import { openAppointmentForm, changed, deleteButton } from '../shared.js';
import { cancelAppointment } from '../appointments.js';

const Q_STATUS = { nouveau: ['Nouveau', 'gold'], en_cours: ['En cours', 'info'], traite: ['Traité', 'ok'], archive: ['Archivé', ''] };

function waLink(phone, text) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 9) digits = `221${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export default async function requestsView({ route }) {
  const showAll = route.params.all === '1';
  const r = await get(`/clinic/requests${showAll ? '?all=1' : ''}`);
  const write = store.can('demandes', 'ecriture');
  const agendaWrite = store.can('agenda', 'ecriture');
  const reload = () => go('demandes', { ...route.params, n: Date.now() });
  const clinicName = store.meta.clinic.name;

  const rdvPanel = h('section', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h3', icon('calendar', 'sm'), 'Demandes de rendez-vous en ligne'), badge(String(r.appointments.length), r.appointments.length ? 'gold' : '')),
    r.appointments.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Reçue'), h('th', 'Patient'), h('th', 'Service souhaité'), h('th', 'Date souhaitée'), h('th', 'Message'), h('th', ''))),
          h('tbody', r.appointments.map((a) => h('tr',
            h('td', { class: 'nowrap', title: fmtDateTime(a.createdAt) }, relTime(a.createdAt), h('div', { class: 'cell-sub' }, SOURCES[a.source] || a.source)),
            h('td', h('div', { class: 'cell-main' }, a.name), h('div', { class: 'cell-sub' }, a.phone)),
            h('td', a.service || h('span', { class: 'faint' }, 'Non précisé')),
            h('td', { class: 'nowrap' }, a.date ? fmtDate(a.date, { weekday: true }) : h('span', { class: 'faint' }, 'Libre')),
            h('td', { class: 'small', style: { 'max-width': '280px' } }, a.reason || ''),
            h('td', { class: 'actions' },
              h('div', { class: 'row', style: { 'justify-content': 'flex-end', gap: '6px' } },
                h('a', { class: 'btn xs', href: waLink(a.phone, `Bonjour ${a.name}, ici ${clinicName}. Nous avons bien reçu votre demande de rendez-vous${a.service ? ` en ${a.service}` : ''}.`), target: '_blank', rel: 'noopener noreferrer', title: 'Répondre sur WhatsApp' }, icon('whatsapp', 'sm')),
                h('a', { class: 'btn xs', href: `tel:${String(a.phone).replace(/\s/g, '')}`, title: 'Appeler' }, icon('phone', 'sm')),
                agendaWrite ? h('button', { class: 'btn xs primary', onclick: () => openAppointmentForm({}, { appointment: a, onSaved: async (saved) => {
                  try {
                    if (saved.date) {
                      await post(`/clinic/appointments/${a.id}/status`, { status: 'confirme' });
                      toast('Rendez-vous confirmé et ajouté à l’agenda.');
                      changed();
                    }
                  } catch (e) { errorToast(e); }
                  reload();
                } }) }, icon('check', 'sm'), 'Planifier') : null,
                agendaWrite ? h('button', { class: 'btn xs', title: 'Refuser / annuler', onclick: () => cancelAppointment(a, reload) }, icon('x', 'sm')) : null,
                deleteButton('appointment', a.id, `la demande de ${a.name}`, reload, { cls: 'btn xs ghost danger-text', label: '' }))))))))
      : empty('Aucune demande de rendez-vous en attente', 'Les demandes faites sur le site apparaissent ici automatiquement.', 'calendar'),
  );

  const quotesPanel = h('section', { class: 'panel mt-l' },
    h('div', { class: 'panel-head' }, h('h3', icon('eye', 'sm'), 'Devis optique (ordonnances envoyées)'),
      h('a', { class: 'btn xs ghost', href: showAll ? '#/demandes' : '#/demandes?all=1' }, showAll ? 'Masquer les archivés' : 'Voir les archivés')),
    r.quotes.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Reçue'), h('th', 'Client'), h('th', 'Fichier joint'), h('th', 'Statut'), h('th', ''))),
          h('tbody', r.quotes.map((q) => h('tr', { class: q.status === 'archive' ? 'dim' : '' },
            h('td', { class: 'nowrap', title: fmtDateTime(q.createdAt) }, relTime(q.createdAt)),
            h('td', h('div', { class: 'cell-main' }, q.name), h('div', { class: 'cell-sub' }, [q.phone, q.email].filter(Boolean).join(' · '))),
            h('td', { class: 'small' }, q.fileName || h('span', { class: 'faint' }, '—'), h('div', { class: 'tiny muted' }, 'Le fichier est reçu par e-mail.')),
            h('td', badge(...Q_STATUS[q.status]), q.handledBy ? h('div', { class: 'tiny muted' }, `${q.handledBy}`) : null),
            h('td', { class: 'actions' }, h('div', { class: 'row', style: { 'justify-content': 'flex-end', gap: '6px' } },
              h('a', { class: 'btn xs', href: waLink(q.phone, `Bonjour ${q.name}, ici PMS Optique. Nous avons bien reçu votre ordonnance et préparons votre devis.`), target: '_blank', rel: 'noopener noreferrer' }, icon('whatsapp', 'sm')),
              write && q.status === 'nouveau' ? h('button', { class: 'btn xs', onclick: () => setQ(q, 'en_cours') }, 'Prendre en charge') : null,
              write && q.status !== 'traite' && q.status !== 'archive' ? h('button', { class: 'btn xs primary', onclick: () => setQ(q, 'traite') }, icon('check', 'sm'), 'Traité') : null,
              write && q.status !== 'archive' ? h('button', { class: 'btn xs ghost', title: 'Archiver', onclick: () => setQ(q, 'archive') }, icon('archive', 'sm')) : null,
              deleteButton('request', q.id, `la demande de ${q.name}`, reload, { cls: 'btn xs ghost danger-text', label: '' }))))))))
      : empty('Aucune demande de devis', null, 'eye'),
  );

  async function setQ(q, status) {
    try {
      let notes;
      if (status === 'traite') {
        notes = await confirmDialog({ title: 'Demande traitée', message: `Marquer la demande de ${q.name} comme traitée ?`, confirmLabel: 'Valider', input: { label: 'Note (facultatif)', placeholder: 'Ex. : devis envoyé, montant…' } });
        if (notes === null) return;
      }
      await patch(`/clinic/requests/${q.id}`, { status, ...(notes ? { notes } : {}) });
      changed();
      reload();
    } catch (e) {
      errorToast(e);
    }
  }

  return h('div',
    h('div', { class: 'page-head' }, h('div', h('h1', 'Demandes du site'), h('div', { class: 'sub' }, 'Tout ce que les patients envoient depuis le site public arrive ici.'))),
    rdvPanel,
    quotesPanel);
}

// Examens : liste de travail du laboratoire et de l'imagerie, saisie des résultats.
import { h, clear, icon, get, patch, store, go, drawer, toast, errorToast, field, textarea, fmtDateTime, relTime, badge, empty } from '../core.js';
import { changed } from '../shared.js';

const STATUS_LABEL = { demande: ['Demandé', 'warn'], en_cours: ['En cours', 'info'], resultat: ['Résultat disponible', 'ok'], annule: ['Annulé', ''] };

export default async function examsView({ route }) {
  const status = route.params.status || 'ouverts';
  const items = (await get(`/clinic/exams?status=${status}`)).items;
  const write = store.can('dossier', 'ecriture');

  function openResult(x) {
    const result = textarea({ rows: 8, value: x.result, placeholder: 'Résultats détaillés (valeurs, unités, normes)…' });
    const conclusion = textarea({ rows: 3, value: x.conclusion, placeholder: 'Conclusion / interprétation' });
    const layer = drawer({
      title: x.label,
      subtitle: `${x.patientName} · ${x.patientCode} · demandé par ${x.requestedBy}`,
      body: h('div', { class: 'stack' },
        x.urgent ? h('div', { class: 'allergy-strip', style: { margin: '0' } }, icon('alert', 'sm'), 'Examen urgent') : null,
        x.clinicalInfo ? h('div', { class: 'med-block' }, h('h4', 'Renseignements cliniques'), h('p', x.clinicalInfo)) : null,
        field('Résultat', result),
        field('Conclusion', conclusion),
        h('div', { class: 'small muted' }, 'Le résultat est chiffré et apparaît immédiatement dans le dossier du patient.')),
      foot: [
        h('button', { class: 'btn', onclick: () => go(`patient/${x.patientId}`, { tab: 'examens' }) }, icon('folder', 'sm'), 'Dossier'),
        x.status === 'demande' ? h('button', { class: 'btn', onclick: async () => { try { await patch(`/clinic/exams/${x.id}`, { status: 'en_cours' }); layer.close(); changed(); go('examens', { status }); } catch (e) { errorToast(e); } } }, 'Marquer « en cours »') : null,
        h('button', { class: 'btn primary', onclick: async () => {
          try {
            await patch(`/clinic/exams/${x.id}`, { result: result.value, conclusion: conclusion.value });
            toast('Résultat enregistré.');
            layer.close();
            changed();
            go('examens', { status });
          } catch (e) { errorToast(e); }
        } }, icon('check', 'sm'), 'Enregistrer le résultat'),
      ],
    });
  }

  return h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Examens & résultats'), h('div', { class: 'sub' }, 'Demandes de biologie et d’imagerie de vos services.')),
      h('div', { class: 'seg' }, [['ouverts', 'À traiter'], ['resultat', 'Résultats rendus'], ['tous', 'Tous']].map(([k, l]) => h('button', { class: k === status ? 'on' : '', onclick: () => go('examens', { status: k }) }, l)))),
    h('section', { class: 'panel' }, items.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Examen'), h('th', 'Patient'), h('th', 'Service'), h('th', 'Demandé'), h('th', 'Statut'), h('th', ''))),
          h('tbody', items.map((x) => h('tr', { class: 'click', onclick: () => (write ? openResult(x) : go(`patient/${x.patientId}`, { tab: 'examens' })) },
            h('td', h('div', { class: 'cell-main' }, x.label, x.urgent ? h('span', { class: 'badge danger', style: { 'margin-left': '6px' } }, 'Urgent') : null), x.clinicalInfo ? h('div', { class: 'cell-sub' }, x.clinicalInfo.slice(0, 90)) : null),
            h('td', h('div', { class: 'cell-main' }, x.patientName), h('div', { class: 'cell-sub mono' }, x.patientCode)),
            h('td', x.service),
            h('td', { class: 'nowrap', title: fmtDateTime(x.requestedAt) }, relTime(x.requestedAt), h('div', { class: 'cell-sub' }, x.requestedBy)),
            h('td', badge(...(STATUS_LABEL[x.status] || [x.status, '']))),
            h('td', { class: 'actions' }, write ? h('span', { class: 'btn xs' }, x.status === 'resultat' ? 'Modifier' : 'Saisir le résultat') : icon('chevronRight', 'sm')))))))
      : empty(status === 'ouverts' ? 'Aucun examen en attente' : 'Aucun examen', 'Les demandes faites pendant les consultations apparaissent ici.', 'flask')),
  );
  void clear;
}

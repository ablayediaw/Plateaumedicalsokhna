// Corbeille & suppression : suppression par période, restauration, effacement définitif (superviseur).
// Chaque action demande le code de suppression : le mot de passe du superviseur.
import { h, clear, icon, get, post, store, modal, toast, field, input, select, formError, fmtDateTime, badge, empty, todayYmd, addDays, loading } from '../core.js';
import { changed, selection } from '../shared.js';

function askCode({ title, message, actionLabel, danger = true, run }) {
  const code = input({ type: 'password', autocomplete: 'off', placeholder: 'Mot de passe du superviseur' });
  const reason = input({ placeholder: 'Ex : données de test, doublons…' });
  const err = formError();
  modal({
    title,
    body: h('div', { class: 'stack' },
      message ? h('div', { class: `form-note ${danger ? 'gold' : ''}` }, message) : null,
      err.el,
      run.length > 1 ? field('Motif', reason) : null,
      field('Code de suppression', code, { required: true, hint: 'Le mot de passe du superviseur' })),
    actions: [
      { label: 'Annuler' },
      { label: actionLabel, cls: danger ? 'danger' : 'primary', onClick: async () => {
        err.hide();
        if (!code.value) {
          err.show('Saisissez le code.');
          return false;
        }
        try {
          await run(code.value, reason.value);
          return true;
        } catch (e) {
          err.show(e.message);
          code.value = '';
          return false;
        }
      } },
    ],
  });
  setTimeout(() => code.focus(), 40);
}

export default async function trashView({ refresh }) {
  const write = store.can('suppression', 'ecriture');
  const sup = store.me.supervisor;
  const data = await get('/clinic/trash');

  /* --- Suppression par période --- */
  const kindSel = select([{ value: 'tout', label: 'Tout (rendez-vous, factures, dépenses, demandes, hospitalisations, patients)' }, ...Object.entries(data.periodKinds).map(([value, label]) => ({ value, label }))], 'invoices');
  const from = input({ type: 'date', value: addDays(todayYmd(), -30) });
  const to = input({ type: 'date', value: todayYmd() });
  const previewBox = h('div');
  const err = formError();
  const goBtn = h('button', { class: 'btn danger', type: 'button', disabled: true }, icon('trash', 'sm'), 'Supprimer cette période');
  let lastPreview = null;
  async function preview() {
    err.hide();
    goBtn.disabled = true;
    clear(previewBox, loading());
    try {
      lastPreview = await post('/clinic/delete/period/preview', { kind: kindSel.value, from: from.value, to: to.value });
      const parts = Object.entries(lastPreview.counts).filter(([, n]) => n).map(([k, n]) => h('li', h('b', String(n)), ' ', lastPreview.labels[k].toLowerCase()));
      clear(previewBox, parts.length
        ? h('div', { class: 'estimate' }, h('div', { class: 'strong' }, 'Sera mis à la corbeille :'), h('ul', { class: 'plain-list' }, parts), h('div', { class: 'tiny muted' }, `${lastPreview.rows} ligne(s) au total, dépendances comprises (paiements, consultations…).`))
        : h('div', { class: 'small muted' }, 'Rien à supprimer sur cette période.'));
      goBtn.disabled = !parts.length;
    } catch (e) {
      clear(previewBox);
      err.show(e.message);
    }
  }
  [kindSel, from, to].forEach((el) => el.addEventListener('change', () => { goBtn.disabled = true; clear(previewBox); }));
  goBtn.addEventListener('click', () => askCode({
    title: 'Supprimer toute la période',
    message: `Du ${from.value} au ${to.value}. Tout part à la corbeille en un seul lot, restaurable en un clic.`,
    actionLabel: 'Supprimer',
    run: async (code, reason) => {
      const out = await post('/clinic/delete/period', { kind: kindSel.value, from: from.value, to: to.value, code, reason });
      toast(`${out.items} élément(s) mis à la corbeille.`);
      changed();
      refresh();
    },
  }));

  const periodPanel = write
    ? h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h3', icon('calendar', 'sm'), 'Supprimer sur une période')),
        h('div', { class: 'panel-body stack' },
          err.el,
          h('div', { class: 'form-grid' }, field('Quoi', kindSel), field('Du', from), field('Au', to)),
          h('div', { class: 'row wrap' }, h('button', { class: 'btn', type: 'button', onclick: preview }, icon('eye', 'sm'), 'Voir ce qui sera supprimé'), goBtn),
          previewBox))
    : null;

  /* --- Corbeille --- */
  const sel = write ? selection({
    onDone: () => refresh(),
    actions: [
      { label: 'Restaurer la sélection', icon: 'refresh', cls: 'primary', run: (ids, done) => askCode({
        title: `Restaurer ${ids.length} élément(s)`,
        message: 'Tout revient à l’identique (mêmes numéros). Les éléments déjà restaurés sont ignorés.',
        actionLabel: 'Restaurer',
        danger: false,
        run: async (code) => {
          const out = await post('/clinic/trash/restore-many', { ids, code });
          toast(`${out.entries} élément(s) restauré(s)${out.errors.length ? ` · ${out.errors.length} ignoré(s)` : ''}.`);
          changed();
          done();
        },
      }) },
      sup ? { label: 'Effacer définitivement', icon: 'trash', cls: 'danger', run: (ids, done) => askCode({
        title: `Effacer définitivement ${ids.length} élément(s)`,
        message: 'Cette fois, c’est irréversible : ces éléments ne pourront plus être restaurés.',
        actionLabel: 'Effacer définitivement',
        run: async (code) => {
          const out = await post('/clinic/trash/purge-many', { ids, code });
          toast(`${out.purged} élément(s) effacé(s) définitivement.`);
          done();
        },
      }) } : null,
    ].filter(Boolean),
  }) : null;
  const rows = data.items.map((t) => h('tr', { class: t.restoredAt ? 'dim' : '' },
    sel ? sel.cell(t.id) : null,
    h('td', { class: 'nowrap small' }, fmtDateTime(t.deletedAt), h('div', { class: 'tiny muted' }, t.deletedBy)),
    h('td', h('div', { class: 'cell-main' }, t.label), h('div', { class: 'cell-sub' }, t.summary), t.reason ? h('div', { class: 'tiny muted' }, `Motif : ${t.reason}`) : null),
    h('td', { class: 'center' }, String(t.items)),
    h('td', t.restoredAt ? badge(`Restauré · ${t.restoredBy || ''}`, 'ok') : badge('Dans la corbeille', 'gold')),
    h('td', { class: 'actions' }, h('div', { class: 'row', style: { 'justify-content': 'flex-end', gap: '6px' } },
      write && !t.restoredAt ? h('button', { class: 'btn xs primary', onclick: () => askCode({
        title: 'Restaurer',
        message: `${t.label} — ${t.summary}. Tout revient à l’identique (mêmes numéros).`,
        actionLabel: 'Restaurer',
        danger: false,
        run: async (code) => {
          await post(`/clinic/trash/${t.id}/restore`, { code });
          toast('Restauré.');
          changed();
          refresh();
        },
      }) }, icon('refresh', 'sm'), 'Restaurer') : null,
      sup ? h('button', { class: 'btn xs ghost danger-text', title: 'Effacer définitivement', onclick: () => askCode({
        title: 'Effacer définitivement',
        message: `${t.label} — ${t.summary}. Cette fois, c’est irréversible : l’élément ne pourra plus être restauré.`,
        actionLabel: 'Effacer définitivement',
        run: async (code) => {
          await post(`/clinic/trash/${t.id}/purge`, { code });
          toast('Effacé définitivement.');
          refresh();
        },
      }) }, icon('trash', 'sm')) : null))));

  return h('div',
    h('div', { class: 'page-head' }, h('div', h('h1', 'Corbeille & suppression'), h('div', { class: 'sub' }, 'Tout ce qui est supprimé arrive ici et peut être restauré. Chaque action demande le code du superviseur.'))),
    periodPanel,
    h('section', { class: 'panel mt-l' },
      h('div', { class: 'panel-head' }, h('h3', icon('trash', 'sm'), `Corbeille (${data.items.filter((t) => !t.restoredAt).length})`)),
      data.items.length
        ? h('div', sel ? sel.bar : null, h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', h('tr', sel ? sel.headCell() : null, h('th', 'Supprimé le'), h('th', 'Quoi'), h('th', { class: 'center' }, 'Lignes'), h('th', 'État'), h('th', ''))), h('tbody', rows))))
        : empty('La corbeille est vide', 'Les éléments supprimés apparaîtront ici.', 'trash')));
}

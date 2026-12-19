// Confidentialité : le superviseur choisit, personne par personne, ce que chacun voit dans l'espace clinique.
// Le même écran s'ouvre depuis le menu « Confidentialité », depuis Paramètres et depuis Supervision.
import { h, clear, icon, get, patch, toast, errorToast, store, loading } from '../core.js';

const LEVELS = [
  ['aucun', 'Masqué', 'Ne voit pas ce module'],
  ['lecture', 'Lecture', 'Peut consulter sans modifier'],
  ['ecriture', 'Complet', 'Peut consulter et modifier'],
];

export async function privacyPanel(body) {
  clear(body, loading());
  const [{ items }, meta] = await Promise.all([get('/supervision/users'), get('/supervision/meta')]);
  const users = items.filter((u) => u.status !== 'archive');
  const team = users.filter((u) => u.role !== 'superviseur');
  const finance = meta.modules.find((m) => m.key === 'finances');

  async function save(u, permissions, msg) {
    try {
      const out = await patch(`/supervision/users/${u.id}`, { permissions });
      Object.assign(u, out.user);
      toast(msg);
      return true;
    } catch (e) {
      errorToast(e);
      return false;
    }
  }

  /* --- 1. La partie Finance --- */
  const finList = h('div', { class: 'priv-list' });
  function paintFinance() {
    clear(finList, team.map((u) => {
      const on = (u.permissions.finances || 'aucun') !== 'aucun';
      const sw = h('button', { class: `switch ${on ? 'on' : ''}`, role: 'switch', 'aria-checked': String(on), 'aria-label': `Finance visible pour ${u.name}` });
      sw.addEventListener('click', async () => {
        sw.disabled = true;
        const next = { ...u.permissions, finances: on ? 'aucun' : 'ecriture' };
        if (await save(u, next, on ? `${u.name} ne voit plus la Finance.` : `${u.name} voit maintenant la Finance.`)) {
          paintFinance();
          paintMatrix();
        }
        sw.disabled = false;
      });
      return h('div', { class: `priv-row ${on ? 'on' : ''}` },
        h('div', { class: 'grow' }, h('b', u.name), h('div', { class: 'small muted' }, `${u.title || u.roleLabel}${u.status !== 'actif' ? ' · compte suspendu' : ''}`)),
        h('span', { class: `small ${on ? 'ok-text' : 'muted'}` }, on ? 'Voit la Finance' : 'Masquée'),
        sw);
    }));
  }

  /* --- 2. Tout ce que chacun voit --- */
  const matrixWrap = h('div', { class: 'table-wrap' });
  function paintMatrix() {
    clear(matrixWrap, h('table', { class: 'table priv-table' },
      h('thead', h('tr', h('th', 'Personne'), meta.modules.map((m) => h('th', { class: 'center', title: m.hint }, m.label)))),
      h('tbody', users.map((u) => h('tr', { class: u.status !== 'actif' ? 'dim' : '' },
        h('td', h('div', { class: 'cell-main' }, u.name), h('div', { class: 'cell-sub' }, u.roleLabel)),
        meta.modules.map((m) => {
          if (u.role === 'superviseur') return h('td', { class: 'center' }, h('span', { class: 'lvl l2 locked', title: 'Le superviseur voit tout' }, 'Complet'));
          const cur = u.permissions[m.key] || 'aucun';
          const idx = LEVELS.findIndex(([k]) => k === cur);
          const btn = h('button', { class: `lvl l${idx}`, type: 'button', title: `${LEVELS[idx][2]} — cliquez pour changer` }, LEVELS[idx][1]);
          btn.addEventListener('click', async () => {
            btn.disabled = true;
            const nextLevel = LEVELS[(idx + 1) % LEVELS.length];
            if (await save(u, { ...u.permissions, [m.key]: nextLevel[0] }, `${u.name} · ${m.label} : ${nextLevel[1]}`)) {
              paintMatrix();
              paintFinance();
            }
            btn.disabled = false;
          });
          return h('td', { class: 'center' }, btn);
        }))))));
  }

  paintFinance();
  paintMatrix();
  clear(body,
    h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h3', icon('wallet', 'sm'), 'Qui voit la partie Finance ?')),
      h('div', { class: 'panel-body stack' },
        h('p', { class: 'small muted' }, `${finance ? finance.hint : 'Recettes, dépenses, rapports'} : tableau de bord financier, Dépenses & Charges, Bilan financier et exports. Le superviseur la voit toujours. Le changement s’applique tout de suite, sans que la personne ait à se reconnecter.`),
        finList)),
    h('section', { class: 'panel mt-l' },
      h('div', { class: 'panel-head' }, h('h3', icon('grid', 'sm'), 'Ce que chaque personne voit')),
      h('div', { class: 'panel-body stack' },
        h('div', { class: 'row wrap small muted' }, 'Cliquez sur une case pour passer de', LEVELS.map(([k, l]) => h('span', { class: `lvl l${LEVELS.findIndex(([x]) => x === k)} static` }, l)), '(dans cet ordre). Un module « Masqué » disparaît du menu de la personne.'),
        matrixWrap)));
}

export default async function privacyView() {
  const body = h('div');
  const wrap = h('div',
    h('div', { class: 'page-head' }, h('div', h('h1', 'Confidentialité'), h('div', { class: 'sub' }, 'Choisissez ce que chaque membre de l’équipe peut voir ou modifier.'))),
    body);
  if (!store.me.supervisor) {
    body.append(h('div', { class: 'denied' }, icon('lock'), h('h2', 'Réservé au superviseur')));
    return wrap;
  }
  await privacyPanel(body);
  return wrap;
}

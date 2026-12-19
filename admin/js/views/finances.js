// Finances : recettes, dépenses, résultat, créances d'assurance, export comptable.
import {
  h, clear, icon, get, post, store, go, setParams, drawer, toast, errorToast, confirmDialog, field, input, select,
  money, fmtDate, todayYmd, badge, empty, download, formError,
} from '../core.js';
import { changed, deleteButton } from '../shared.js';

function monthLabel(m) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function shiftMonth(m, n) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
}
function delta(cur, prev) {
  if (!prev) return null;
  const pct = Math.round(((cur - prev) / prev) * 100);
  return h('div', { class: `k-foot ${pct >= 0 ? 'up' : 'down'}` }, `${pct >= 0 ? '+' : ''}${pct} % vs mois précédent`);
}

export default async function financesView({ route }) {
  const month = route.params.month || todayYmd().slice(0, 7);
  const tab = route.params.tab || 'synthese';
  const body = h('div');
  const wrap = h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Finances'), h('div', { class: 'sub' }, `Mois de ${monthLabel(month)}`)),
      h('div', { class: 'row wrap' },
        h('div', { class: 'btn-group' },
          h('button', { class: 'btn sm', 'aria-label': 'Mois précédent', onclick: () => go('finances', { ...route.params, month: shiftMonth(month, -1) }) }, icon('chevronLeft', 'sm')),
          h('button', { class: 'btn sm', onclick: () => go('finances', { ...route.params, month: todayYmd().slice(0, 7) }) }, 'Ce mois'),
          h('button', { class: 'btn sm', 'aria-label': 'Mois suivant', onclick: () => go('finances', { ...route.params, month: shiftMonth(month, 1) }) }, icon('chevronRight', 'sm'))),
        h('button', { class: 'btn', onclick: () => download(`/clinic/finances/export.csv?month=${month}`) }, icon('download', 'sm'), 'Export comptable (CSV)'))),
    h('div', { class: 'tabs' }, [['synthese', 'Synthèse', 'chart'], ['depenses', 'Dépenses', 'wallet']].map(([k, l, ic]) => h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => go('finances', { month, tab: k }) }, icon(ic, 'sm'), l))),
    body,
  );
  if (tab === 'depenses') await expenses(body, month, route.params);
  else await summary(body, month);
  return wrap;
}

async function summary(body, month) {
  const s = await get(`/clinic/finances/summary?month=${month}`);
  const [y, mo] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const byDay = new Map(s.byDay.map((d) => [d.day, d.total]));
  const series = Array.from({ length: days }, (_x, i) => {
    const d = `${month}-${String(i + 1).padStart(2, '0')}`;
    return { d, v: byDay.get(d) || 0 };
  });
  const max = Math.max(1, ...series.map((x) => x.v));
  const maxSvc = Math.max(1, ...s.topServices.map((x) => x.total));
  const maxExp = Math.max(1, ...s.expensesByCategory.map((x) => x.total));
  clear(
    body,
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--ok)' } }, h('div', { class: 'k-label' }, icon('wallet', 'sm'), 'Recettes encaissées'), h('div', { class: 'k-value' }, money(s.revenue)), delta(s.revenue, s.previous.revenue)),
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--danger)' } }, h('div', { class: 'k-label' }, icon('receipt', 'sm'), 'Dépenses'), h('div', { class: 'k-value' }, money(s.expenses)), delta(s.expenses, s.previous.expenses)),
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--navy)' } }, h('div', { class: 'k-label' }, icon('chart', 'sm'), 'Résultat'), h('div', { class: 'k-value', style: { color: s.net >= 0 ? 'var(--ok)' : 'var(--danger)' } }, money(s.net))),
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--st-caisse)' } }, h('div', { class: 'k-label' }, icon('file', 'sm'), 'Facturé'), h('div', { class: 'k-value' }, money(s.invoices.total)), h('div', { class: 'k-foot' }, `${s.invoices.n} factures · remises ${money(s.invoices.discount)}`)),
      h('div', { class: 'kpi accent link', style: { '--kpi-color': 'var(--warn)' }, onclick: () => go('caisse', { tab: 'factures', status: 'ouvertes' }) }, h('div', { class: 'k-label' }, icon('alert', 'sm'), 'Impayés (toutes périodes)'), h('div', { class: 'k-value' }, money(s.unpaid.total)), h('div', { class: 'k-foot' }, `${s.unpaid.n} facture(s)`))),
    h('section', { class: 'panel mb' },
      h('div', { class: 'panel-head' }, h('h3', icon('chart', 'sm'), 'Encaissements par jour')),
      h('div', { class: 'panel-body' },
        h('div', { class: 'bars' }, series.map((x) => h('div', { class: `b ${x.d === todayYmd() ? 'today' : ''}`, style: { height: `${Math.round((x.v / max) * 100)}%` }, title: `${fmtDate(x.d)} : ${money(x.v)}` }))),
        h('div', { class: 'bars-x' }, series.map((x, i) => h('span', (i + 1) % 5 === 1 ? String(i + 1) : ''))))),
    h('div', { class: 'cols-3' },
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Par moyen de paiement')), h('div', { class: 'panel-body' }, s.byMethod.length
        ? s.byMethod.map((m) => h('div', { class: 'hbar' }, h('span', m.label), h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: `${Math.round((m.total / Math.max(1, s.revenue)) * 100)}%` } })), h('b', { class: 'num right' }, money(m.total))))
        : h('div', { class: 'small muted' }, 'Aucun encaissement.'))),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Actes les plus facturés')), h('div', { class: 'panel-body' }, s.topServices.length
        ? s.topServices.map((m) => h('div', { class: 'hbar' }, h('span', { title: `${m.qty} acte(s)` }, m.label), h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: `${Math.round((m.total / maxSvc) * 100)}%`, background: 'var(--st-consult)' } })), h('b', { class: 'num right' }, money(m.total))))
        : h('div', { class: 'small muted' }, 'Aucune facture.'))),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Dépenses par catégorie')), h('div', { class: 'panel-body' }, s.expensesByCategory.length
        ? s.expensesByCategory.map((m) => h('div', { class: 'hbar' }, h('span', m.category), h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: `${Math.round((m.total / maxExp) * 100)}%`, background: 'var(--danger)' } })), h('b', { class: 'num right' }, money(m.total))))
        : h('div', { class: 'small muted' }, 'Aucune dépense.')))),
    s.insurance.length
      ? h('section', { class: 'panel mt-l' }, h('div', { class: 'panel-head' }, h('h3', icon('shield', 'sm'), 'Créances assurances / IPM du mois'), h('span', { class: 'small muted' }, 'Montants à réclamer aux organismes')),
          h('table', { class: 'table' }, h('tbody', s.insurance.map((x) => h('tr', h('td', x.insurer || 'Non précisé'), h('td', { class: 'muted' }, `${x.n} facture(s)`), h('td', { class: 'right num strong' }, money(x.total)))))))
      : null,
  );
}

async function expenses(body, month, params) {
  const meta = store.meta;
  const items = (await get(`/clinic/expenses?month=${month}`)).items;
  const write = store.can('finances', 'ecriture');
  const reload = () => go('finances', { month, tab: 'depenses', n: Date.now() });

  function openForm() {
    const err = formError();
    const label = input({ placeholder: 'Ex. : achat de réactifs' });
    const amount = input({ type: 'number', min: 1 });
    const category = select(meta.expenseCategories, meta.expenseCategories[0]);
    const date = input({ type: 'date', value: todayYmd() });
    const method = select(Object.entries(meta.paymentMethods).map(([value, l]) => ({ value, label: l })), 'especes');
    const supplier = input({ placeholder: 'Facultatif' });
    const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Enregistrer');
    const layer = drawer({ title: 'Nouvelle dépense', body: h('div', { class: 'stack' }, err.el, field('Libellé', label, { required: true }), h('div', { class: 'grid-2' }, field('Montant (FCFA)', amount, { required: true }), field('Date', date), field('Catégorie', category), field('Payé par', method)), field('Fournisseur', supplier)), foot: [h('button', { class: 'btn', onclick: () => layer.close() }, 'Annuler'), save] });
    save.addEventListener('click', async () => {
      err.hide();
      try {
        await post('/clinic/expenses', { label: label.value, amount: amount.value, category: category.value, date: date.value, method: method.value, supplier: supplier.value });
        toast('Dépense enregistrée.');
        layer.close();
        changed();
        reload();
      } catch (e) {
        err.show(e.message);
      }
    });
  }

  if (params.add && write) {
    setParams({ add: '' });
    setTimeout(openForm, 50);
  }
  const total = items.filter((e) => !e.cancelled).reduce((s, e) => s + e.amount, 0);
  clear(
    body,
    h('div', { class: 'row wrap mb' }, h('span', { class: 'small muted grow' }, `${items.length} dépense(s) · total ${money(total)}`), write ? h('button', { class: 'btn primary', onclick: openForm }, icon('plus', 'sm'), 'Nouvelle dépense') : null),
    h('section', { class: 'panel' }, items.length
      ? h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Date'), h('th', 'Libellé'), h('th', 'Catégorie'), h('th', 'Payé par'), h('th', 'Saisi par'), h('th', { class: 'right' }, 'Montant'), h('th', ''))),
          h('tbody', items.map((e) => h('tr', { class: e.cancelled ? 'dim' : '' },
            h('td', { class: 'nowrap' }, fmtDate(e.date)), h('td', h('div', { class: 'cell-main' }, e.label), e.supplier ? h('div', { class: 'cell-sub' }, e.supplier) : null),
            h('td', e.category), h('td', e.methodLabel), h('td', { class: 'small muted' }, e.createdBy), h('td', { class: 'right num strong' }, money(e.amount)),
            h('td', { class: 'actions' }, e.cancelled ? badge('Annulée') : write ? h('button', { class: 'btn xs danger', onclick: async () => {
              if (!(await confirmDialog({ title: 'Annuler la dépense', message: `${e.label} — ${money(e.amount)}. L’annulation reste visible dans l’historique.`, confirmLabel: 'Annuler la dépense', danger: true }))) return;
              try { await post(`/clinic/expenses/${e.id}/cancel`); toast('Dépense annulée.'); reload(); } catch (er) { errorToast(er); }
            } }, 'Annuler') : null, deleteButton('expense', e.id, `la dépense « ${e.label} »`, reload, { cls: 'btn xs ghost danger-text', label: '' }))))))
      : empty('Aucune dépense ce mois-ci', null, 'wallet')),
  );
}

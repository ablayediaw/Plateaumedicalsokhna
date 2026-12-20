// Bilan & finances : bilan par mois, par année ou sur une période libre, courbes d'évolution,
// téléchargement Excel (classeur complet) ou PDF (rapport imprimable avec les courbes), dépenses.
import {
  h, clear, icon, get, post, store, go, setParams, drawer, toast, errorToast, confirmDialog, field, input, select,
  money, num, fmtDate, todayYmd, badge, empty, download, formError,
} from '../core.js';
import { changed, deleteButton, printNodes, docHead, selection } from '../shared.js';
import { lineChart, donut, shortMonth, monthLabel, shiftMonth, SERIES, compact } from './fin-board.js';

const MODES = [['mois', 'Mois'], ['annee', 'Année'], ['periode', 'Période']];

const lastDayOf = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`;
};
const frDate = (d) => fmtDate(d);

/** Période demandée dans l'adresse (#/finances?mode=…) → { mode, from, to, label }. */
function readPeriod(params) {
  const today = todayYmd();
  const mode = MODES.some(([k]) => k === params.mode) ? params.mode : 'mois';
  if (mode === 'annee') {
    const y = /^\d{4}$/.test(params.year || '') ? params.year : today.slice(0, 4);
    const to = y === today.slice(0, 4) ? today : `${y}-12-31`;
    return { mode, year: y, from: `${y}-01-01`, to, label: `Année ${y}` };
  }
  if (mode === 'periode') {
    let from = /^\d{4}-\d{2}-\d{2}$/.test(params.from || '') ? params.from : `${today.slice(0, 7)}-01`;
    let to = /^\d{4}-\d{2}-\d{2}$/.test(params.to || '') ? params.to : today;
    if (to < from) [from, to] = [to, from];
    return { mode, from, to, label: `Du ${frDate(from)} au ${frDate(to)}` };
  }
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month || '') ? params.month : today.slice(0, 7);
  const to = m === today.slice(0, 7) ? today : lastDayOf(m);
  const label = monthLabel(m);
  return { mode, month: m, from: `${m}-01`, to, label: label.charAt(0).toUpperCase() + label.slice(1) };
}

function pctDelta(cur, prev, { invert = false } = {}) {
  if (!prev) return null;
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  const good = invert ? pct <= 0 : pct >= 0;
  return h('span', { class: `delta ${good ? 'up' : 'down'}` }, `${pct >= 0 ? '▲ +' : '▼ '}${pct} %`);
}

export default async function financesView({ route }) {
  const tab = route.params.tab === 'depenses' ? 'depenses' : 'bilan';
  const per = readPeriod(route.params);
  const nav = (patch) => go('finances', { ...route.params, ...patch });
  const body = h('div');

  /* ---- Sélecteur de période ---- */
  const modeSeg = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Type de période' },
    MODES.map(([k, l]) => h('button', { class: per.mode === k ? 'on' : '', role: 'tab', 'aria-selected': String(per.mode === k), onclick: () => nav({ mode: k }) }, l)));
  let control;
  if (per.mode === 'annee') {
    const y = Number(per.year);
    const nowY = Number(todayYmd().slice(0, 4));
    control = h('div', { class: 'period-step' },
      h('button', { class: 'icon-btn', 'aria-label': 'Année précédente', onclick: () => nav({ year: String(y - 1) }) }, icon('chevronLeft', 'sm')),
      h('b', String(y)),
      h('button', { class: 'icon-btn', 'aria-label': 'Année suivante', disabled: y >= nowY ? true : null, onclick: () => y < nowY && nav({ year: String(y + 1) }) }, icon('chevronRight', 'sm')));
  } else if (per.mode === 'periode') {
    const fromIn = input({ type: 'date', value: per.from, max: todayYmd(), 'aria-label': 'Du' });
    const toIn = input({ type: 'date', value: per.to, max: todayYmd(), 'aria-label': 'Au' });
    const apply = () => fromIn.value && toIn.value && nav({ from: fromIn.value, to: toIn.value });
    fromIn.addEventListener('change', apply);
    toIn.addEventListener('change', apply);
    control = h('div', { class: 'period-range' }, h('span', 'Du'), fromIn, h('span', 'au'), toIn);
  } else {
    const isCurrent = per.month === todayYmd().slice(0, 7);
    control = h('div', { class: 'period-step' },
      h('button', { class: 'icon-btn', 'aria-label': 'Mois précédent', onclick: () => nav({ month: shiftMonth(per.month, -1) }) }, icon('chevronLeft', 'sm')),
      h('b', per.label),
      h('button', { class: 'icon-btn', 'aria-label': 'Mois suivant', disabled: isCurrent ? true : null, onclick: () => !isCurrent && nav({ month: shiftMonth(per.month, 1) }) }, icon('chevronRight', 'sm')));
  }
  const qs = `from=${per.from}&to=${per.to}`;
  let report = null;
  const pdfBtn = h('button', { class: 'btn', title: 'Ouvre le rapport avec les courbes : choisissez « Enregistrer au format PDF »', onclick: () => report && printReport(report, per) }, icon('file', 'sm'), 'PDF');
  const xlsBtn = h('button', { class: 'btn', title: 'Classeur Excel : synthèse, évolution, pôles, paiements, factures, dépenses', onclick: () => download(`/clinic/finances/report.xlsx?${qs}`) }, icon('download', 'sm'), 'Excel');

  const wrap = h('div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Bilan & finances'), h('div', { class: 'sub' }, per.mode === 'periode' ? per.label : per.to === todayYmd() ? `${per.label} · arrêté au ${frDate(per.to)}` : per.label)),
      h('div', { class: 'row wrap' }, xlsBtn, pdfBtn)),
    h('div', { class: 'period-bar' }, modeSeg, control),
    h('div', { class: 'tabs' }, [['bilan', 'Bilan', 'chart'], ['depenses', 'Dépenses', 'wallet']].map(([k, l, ic]) =>
      h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => nav({ tab: k }) }, icon(ic, 'sm'), l))),
    body);

  if (tab === 'depenses') {
    await expenses(body, per, route.params);
    report = await get(`/clinic/finances/report?${qs}`).catch(() => null);
  } else {
    report = await get(`/clinic/finances/report?${qs}`);
    renderReport(body, report);
  }
  return wrap;
}

/* ------------------------------------------------------------------ */
/* Bilan à l'écran                                                     */
/* ------------------------------------------------------------------ */

function bucketLabel(r) {
  return r.period.unit === 'day' ? (p) => String(Number(p.key.slice(8))) : (p) => shortMonth(p.key) + (r.series.length > 12 ? ` ${p.key.slice(2, 4)}` : '');
}
function bucketLong(r) {
  return r.period.unit === 'day' ? (p) => fmtDate(p.key, { weekday: true }) : (p) => monthLabel(p.key);
}

function bars(rows, { label, value, color = 'var(--blue)', total }) {
  const max = Math.max(1, ...rows.map(value));
  return rows.map((x) => h('div', { class: 'hbar' },
    h('span', { title: label(x) }, label(x)),
    h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: `${Math.round((value(x) / max) * 100)}%`, background: color } })),
    h('b', { class: 'num right' }, money(value(x)), total ? h('small', ` · ${Math.round((value(x) / Math.max(1, total)) * 100)} %`) : null)));
}

function renderReport(body, r) {
  const t = r.totals;
  const pv = r.previous;
  const hasData = t.revenue || t.expenses || t.billed;
  const big = (cls, label, value, foot, delta) =>
    h('div', { class: `kpi accent ${cls}` }, h('div', { class: 'k-label' }, label), h('div', { class: 'k-value' }, value), h('div', { class: 'k-foot' }, delta || null, foot ? h('span', foot) : null));
  const small = (label, value) => h('div', { class: 'mini-stat' }, h('span', label), h('b', value));

  clear(body,
    h('div', { class: 'kpis kpis-4' },
      big('k-rev', 'Recettes encaissées', money(t.revenue), 'vs période précédente', pctDelta(t.revenue, pv.revenue)),
      big('k-exp', 'Dépenses', money(t.expenses), 'vs période précédente', pctDelta(t.expenses, pv.expenses, { invert: true })),
      big(t.net >= 0 ? 'k-net' : 'k-neg', 'Résultat net', money(t.net), `marge ${t.margin} %`),
      big('k-bill', 'Facturé', money(t.billed), `${num(t.invoices)} facture(s) · recouvré ${t.recovery} %`)),
    h('div', { class: 'mini-stats' },
      small('Passages', num(t.passages)),
      small('Patients', num(t.patients)),
      small('Actes', num(t.actes)),
      small('Panier moyen', money(t.basket)),
      small('Recette moyenne / jour', money(t.dailyAverage)),
      small('Reste à encaisser', money(t.unpaid))),
    !hasData
      ? h('section', { class: 'panel mt-l' }, empty('Aucun mouvement sur cette période', 'Les courbes et le bilan se remplissent à chaque encaissement et chaque dépense.', 'chart'))
      : [
          h('section', { class: 'panel mt-l' },
            h('div', { class: 'panel-head' }, h('h3', icon('trend', 'sm'), r.period.unit === 'day' ? 'Évolution jour par jour' : 'Évolution mois par mois'),
              r.best ? h('span', { class: 'small muted' }, `Meilleur ${r.period.unit === 'day' ? 'jour' : 'mois'} : ${bucketLong(r)(r.best)} · ${money(r.best.revenue)}`) : null),
            h('div', { class: 'panel-body' },
              h('div', { class: 'chart-legend' }, SERIES.map((sr) => h('span', h('i', { style: { '--c': sr.color } }), sr.label))),
              lineChart(r.series, bucketLabel(r), bucketLong(r)))),
          h('div', { class: 'cols-2 mt-l' },
            h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Chiffre d’affaires par pôle')),
              h('div', { class: 'panel-body' }, r.poles.length ? donut(r.poles) : h('div', { class: 'small muted' }, 'Aucune facture.'))),
            h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Encaissements par moyen de paiement')),
              h('div', { class: 'panel-body' }, r.byMethod.length ? bars(r.byMethod, { label: (x) => x.label, value: (x) => x.total, total: t.revenue, color: 'var(--ok)' }) : h('div', { class: 'small muted' }, 'Aucun encaissement.')))),
          h('div', { class: 'cols-2 mt-l' },
            h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Actes les plus facturés')),
              r.services.length
                ? h('table', { class: 'table' }, h('thead', h('tr', h('th', 'Acte'), h('th', { class: 'right' }, 'Qté'), h('th', { class: 'right' }, 'Montant'))),
                    h('tbody', r.services.slice(0, 10).map((x) => h('tr', h('td', h('div', { class: 'cell-main' }, x.label), h('div', { class: 'cell-sub' }, x.pole)), h('td', { class: 'right num' }, num(x.qty)), h('td', { class: 'right num strong' }, money(x.total))))))
                : h('div', { class: 'panel-body small muted' }, 'Aucune facture.')),
            h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Dépenses par catégorie')),
              h('div', { class: 'panel-body' }, r.expensesByCategory.length ? bars(r.expensesByCategory, { label: (x) => x.category, value: (x) => x.total, total: t.expenses, color: 'var(--danger)' }) : h('div', { class: 'small muted' }, 'Aucune dépense.')))),
          r.insurers.length
            ? h('section', { class: 'panel mt-l' }, h('div', { class: 'panel-head' }, h('h3', icon('shield', 'sm'), 'Créances assurances / IPM'), h('span', { class: 'small muted' }, 'Montants à réclamer aux organismes')),
                h('table', { class: 'table' }, h('tbody', r.insurers.map((x) => h('tr', h('td', x.insurer), h('td', { class: 'muted' }, `${x.n} facture(s)`), h('td', { class: 'right num strong' }, money(x.total)))))))
            : null,
        ],
  );
}

/* ------------------------------------------------------------------ */
/* Rapport PDF (impression A4 avec courbes)                            */
/* ------------------------------------------------------------------ */

function printReport(r, per) {
  const t = r.totals;
  const pv = r.previous;
  const box = (label, value, foot, cls = '') => h('div', { class: `rep-kpi ${cls}` }, h('span', label), h('b', value), foot ? h('small', foot) : null);
  const evo = (cur, prev) => (prev ? `${cur >= prev ? '+' : ''}${Math.round(((cur - prev) / Math.abs(prev)) * 100)} % vs période préc.` : '');
  const table = (heads, rows, aligns = []) => h('table', { class: 'rep-table' },
    h('thead', h('tr', heads.map((x, i) => h('th', { class: aligns[i] === 'r' ? 'right' : '' }, x)))),
    h('tbody', rows.map((row) => h('tr', row.map((c, i) => h('td', { class: aligns[i] === 'r' ? 'right' : '' }, c))))));
  const poleTotal = r.poles.reduce((a, x) => a + x.total, 0) || 1;
  const chart = lineChart(r.series, bucketLabel(r), bucketLong(r));
  const long = bucketLong(r);
  printNodes(
    h('div', { class: 'doc report' },
      docHead(r.clinic),
      h('div', { class: 'rep-title' }, h('h1', 'Bilan financier'), h('div', h('b', per.label), h('div', { class: 'small' }, `Du ${frDate(r.period.from)} au ${frDate(r.period.to)} · ${r.period.days} jour(s) · édité le ${fmtDate(todayYmd(), { long: true })}`))),
      h('div', { class: 'rep-kpis' },
        box('Recettes encaissées', money(t.revenue), evo(t.revenue, pv.revenue), 'is-pos'),
        box('Dépenses', money(t.expenses), evo(t.expenses, pv.expenses), 'is-neg'),
        box('Résultat net', money(t.net), `Marge ${t.margin} %`, t.net >= 0 ? 'is-pos' : 'is-neg'),
        box('Facturé', money(t.billed), `Recouvrement ${t.recovery} %`)),
      h('div', { class: 'rep-mini' },
        [['Factures', num(t.invoices)], ['Passages', num(t.passages)], ['Patients', num(t.patients)], ['Actes', num(t.actes)], ['Panier moyen', money(t.basket)], ['Reste à encaisser', money(t.unpaid)]]
          .map(([l, v]) => h('div', h('span', l), h('b', v)))),
      h('h2', r.period.unit === 'day' ? 'Évolution jour par jour' : 'Évolution mois par mois'),
      h('div', { class: 'chart-legend' }, SERIES.map((sr) => h('span', h('i', { style: { '--c': sr.color } }), sr.label))),
      chart,
      h('div', { class: 'rep-cols' },
        h('div', h('h2', 'Chiffre d’affaires par pôle'), r.poles.length
          ? table(['Pôle', 'Actes', 'Montant', 'Part'], r.poles.map((x) => [x.pole, num(x.qty), money(x.total), `${Math.round((x.total / poleTotal) * 100)} %`]), ['', 'r', 'r', 'r'])
          : h('p', { class: 'small' }, 'Aucune facture.')),
        h('div', h('h2', 'Moyens de paiement'), r.byMethod.length
          ? table(['Moyen', 'Opérations', 'Montant'], r.byMethod.map((x) => [x.label, num(x.n), money(x.total)]), ['', 'r', 'r'])
          : h('p', { class: 'small' }, 'Aucun encaissement.'))),
      h('div', { class: 'rep-cols' },
        h('div', h('h2', 'Actes les plus facturés'), r.services.length
          ? table(['Acte', 'Qté', 'Montant'], r.services.slice(0, 12).map((x) => [x.label, num(x.qty), money(x.total)]), ['', 'r', 'r'])
          : h('p', { class: 'small' }, 'Aucune facture.')),
        h('div', h('h2', 'Dépenses par catégorie'), r.expensesByCategory.length
          ? table(['Catégorie', 'Nombre', 'Montant'], r.expensesByCategory.map((x) => [x.category, num(x.n), money(x.total)]), ['', 'r', 'r'])
          : h('p', { class: 'small' }, 'Aucune dépense.'),
          r.insurers.length ? [h('h2', 'Créances assurances / IPM'), table(['Assurance', 'Factures', 'À réclamer'], r.insurers.map((x) => [x.insurer, num(x.n), money(x.total)]), ['', 'r', 'r'])] : null)),
      h('div', { class: 'page-break' }),
      h('h2', `Détail ${r.period.unit === 'day' ? 'jour par jour' : 'mois par mois'}`),
      table([r.period.unit === 'day' ? 'Jour' : 'Mois', 'Recettes', 'Dépenses', 'Résultat', 'Cumul'],
        [...r.series.map((x) => [long(x), money(x.revenue), money(x.expenses), money(x.net), money(x.cumul)]),
          [h('b', 'Total'), h('b', money(t.revenue)), h('b', money(t.expenses)), h('b', money(t.net)), '']],
        ['', 'r', 'r', 'r', 'r']),
      h('div', { class: 'foot' }, `${r.clinic.name} · ${r.clinic.address || ''}${r.clinic.ninea ? ` · NINEA ${r.clinic.ninea}` : ''} · montants en FCFA (${compact(t.revenue)} encaissés)`)),
  );
}

/* ------------------------------------------------------------------ */
/* Dépenses                                                            */
/* ------------------------------------------------------------------ */

async function expenses(body, per, params) {
  const meta = await store.loadMeta();
  const items = (await get(`/clinic/expenses?from=${per.from}&to=${per.to}`)).items;
  const write = store.can('finances', 'ecriture');
  const reload = () => go('finances', { ...params, tab: 'depenses', n: Date.now() });

  function openForm() {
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
        reload();
      } catch (e) {
        err.show(e.message);
      } finally {
        save.disabled = false;
      }
    });
  }

  if (params.add && write) {
    setParams({ add: '' });
    setTimeout(openForm, 50);
  }
  const total = items.filter((e) => !e.cancelled).reduce((s, e) => s + e.amount, 0);
  const sel = selection({ kind: 'expense', noun: (n) => `${n} dépense(s)`, onDone: reload });
  clear(
    body,
    h('div', { class: 'row wrap mb' }, h('span', { class: 'small muted grow' }, `${items.length} dépense(s) · total ${money(total)}`), write ? h('button', { class: 'btn primary', onclick: openForm }, icon('plus', 'sm'), 'Nouvelle dépense') : null),
    h('section', { class: 'panel' }, items.length
      ? [sel.bar, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', sel.headCell(), h('th', 'Date'), h('th', 'Libellé'), h('th', 'Catégorie'), h('th', 'Payé par'), h('th', { class: 'right' }, 'Montant'), h('th', ''))),
          h('tbody', items.map((e) => h('tr', { class: e.cancelled ? 'dim' : '' },
            sel.cell(e.id), h('td', { class: 'nowrap' }, fmtDate(e.date)), h('td', h('div', { class: 'cell-main' }, e.label), e.supplier ? h('div', { class: 'cell-sub' }, e.supplier) : null),
            h('td', e.category), h('td', e.methodLabel), h('td', { class: 'right num strong' }, money(e.amount)),
            h('td', { class: 'actions' }, e.cancelled ? badge('Annulée') : write ? h('button', { class: 'btn xs danger', onclick: async () => {
              if (!(await confirmDialog({ title: 'Annuler la dépense', message: `${e.label} — ${money(e.amount)}. L’annulation reste visible dans l’historique.`, confirmLabel: 'Annuler la dépense', danger: true }))) return;
              try { await post(`/clinic/expenses/${e.id}/cancel`); toast('Dépense annulée.'); reload(); } catch (er) { errorToast(er); }
            } }, 'Annuler') : null, deleteButton('expense', e.id, `la dépense « ${e.label} »`, reload, { cls: 'btn xs ghost danger-text', label: '' })))))))]
      : empty('Aucune dépense sur cette période', write ? 'Cliquez sur « Nouvelle dépense » pour en ajouter une.' : null, 'wallet')),
  );
}

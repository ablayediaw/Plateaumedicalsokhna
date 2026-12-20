'use strict';
// Bilan financier → classeur Excel (un onglet par sujet).

const { workbook } = require('./xlsx');

const STATUS = { payee: 'Payée', partielle: 'Partielle', impayee: 'Impayée', annulee: 'Annulée' };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const fr = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
const excelDate = (d) => (d ? { v: Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86400000 + 25569, s: 'date' } : '');
const money = (n) => ({ v: Number(n) || 0, s: 'money' });
const moneyB = (n) => ({ v: Number(n) || 0, s: 'moneyBold' });
const pct = (n) => ({ v: Number(n) || 0, s: 'pct' });
const head = (...labels) => labels.map((v) => ({ v, s: 'head' }));
const evo = (cur, prev) => (prev ? pct(Math.round(((cur - prev) / Math.abs(prev)) * 100)) : '');

function keyLabel(key, unit) {
  if (unit === 'day') return excelDate(key);
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Libellé lisible de la période (ex. « décembre 2026 », « année 2026 », « du 01/03/2026 au 15/04/2026 »). */
function periodLabel({ from, to }) {
  const [fy, fm] = from.split('-').map(Number);
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (from.endsWith('-01-01') && to === `${fy}-12-31`) return `année ${fy}`;
  if (from.endsWith('-01') && to.slice(0, 7) === from.slice(0, 7) && Number(to.slice(8)) === lastDay(fy, fm)) return `${MONTHS[fm - 1]} ${fy}`;
  return `du ${fr(from)} au ${fr(to)}`;
}

function buildFinanceWorkbook(r, clinic = {}) {
  const t = r.totals;
  const pv = r.previous;
  const label = periodLabel(r.period);
  const title = (text) => [{ v: text, s: 'title' }];
  const note = (text) => [{ v: text, s: 'note' }];
  const totalCell = (rows, i) => rows.reduce((a, x) => a + (Number(x[i]) || 0), 0);

  const synthese = {
    name: 'Synthèse',
    columns: [{ width: 38 }, { width: 20 }, { width: 22 }, { width: 13 }],
    rows: [
      title(`Bilan financier — ${label}`),
      note(`${clinic.name || 'Plateau Médical SOKHNA'} · période du ${fr(r.period.from)} au ${fr(r.period.to)} (${r.period.days} jour${r.period.days > 1 ? 's' : ''}) · comparée au ${fr(r.period.previous.from)} – ${fr(r.period.previous.to)}`),
      [],
      head('Indicateur', 'Période', 'Période précédente', 'Évolution'),
      ['Recettes encaissées', moneyB(t.revenue), money(pv.revenue), evo(t.revenue, pv.revenue)],
      ['Dépenses', moneyB(t.expenses), money(pv.expenses), evo(t.expenses, pv.expenses)],
      ['Résultat net (recettes − dépenses)', moneyB(t.net), money(pv.net), evo(t.net, pv.net)],
      ['Marge nette', pct(t.margin)],
      [],
      ['Montant facturé (net patients)', money(t.billed), money(pv.billed), evo(t.billed, pv.billed)],
      ['Montant brut des actes', money(t.gross)],
      ['Remises accordées', money(t.discount)],
      ['Part prise en charge par les assurances', money(t.insurance)],
      ['Taux de recouvrement (encaissé / facturé)', pct(t.recovery)],
      ['Reste à encaisser sur la période', money(t.unpaid), `${t.unpaidCount} facture(s)`],
      [],
      ['Factures émises', t.invoices, pv.invoices, evo(t.invoices, pv.invoices)],
      ['Patients différents', t.patients],
      ['Actes réalisés', t.actes],
      ['Panier moyen par passage', money(t.basket)],
      ['Recette moyenne par jour', money(t.dailyAverage)],
      r.best ? [`Meilleur ${r.period.unit === 'day' ? 'jour' : 'mois'} (recettes)`, r.period.unit === 'day' ? fr(r.best.key) : keyLabel(r.best.key, 'month'), money(r.best.revenue)] : [],
      [],
      note(`Document généré le ${fr(new Date().toISOString().slice(0, 10))} depuis l’espace clinique. Montants en FCFA.`),
    ],
  };

  const evoRows = r.series.map((x) => [keyLabel(x.key, r.period.unit), money(x.revenue), money(x.expenses), money(x.net), money(x.cumul)]);
  const evolution = {
    name: 'Évolution',
    freeze: 1,
    columns: [{ width: 18 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 18 }],
    rows: [
      head(r.period.unit === 'day' ? 'Jour' : 'Mois', 'Recettes', 'Dépenses', 'Résultat', 'Résultat cumulé'),
      ...evoRows,
      [{ v: 'Total', s: 'bold' }, moneyB(t.revenue), moneyB(t.expenses), moneyB(t.net), ''],
    ],
  };

  const poleTotal = r.poles.reduce((a, x) => a + x.total, 0) || 1;
  const poles = {
    name: 'Par pôle',
    freeze: 1,
    columns: [{ width: 30 }, { width: 10 }, { width: 18 }, { width: 10 }],
    rows: [
      head('Pôle / service', 'Actes', 'Montant facturé', 'Part'),
      ...r.poles.map((x) => [x.pole, x.qty, money(x.total), pct(Math.round((x.total / poleTotal) * 100))]),
      [{ v: 'Total', s: 'bold' }, totalCell(r.poles.map((x) => [0, x.qty]), 1), moneyB(r.poles.reduce((a, x) => a + x.total, 0)), ''],
    ],
  };

  const actes = {
    name: 'Actes les plus facturés',
    freeze: 1,
    columns: [{ width: 42 }, { width: 22 }, { width: 10 }, { width: 18 }],
    rows: [head('Acte', 'Pôle', 'Quantité', 'Montant'), ...r.services.map((x) => [x.label, x.pole, x.qty, money(x.total)])],
  };

  const payTotal = t.revenue || 1;
  const paiements = {
    name: 'Moyens de paiement',
    freeze: 1,
    columns: [{ width: 26 }, { width: 13 }, { width: 18 }, { width: 10 }],
    rows: [
      head('Moyen de paiement', 'Opérations', 'Montant', 'Part'),
      ...r.byMethod.map((x) => [x.label, x.n, money(x.total), pct(Math.round((x.total / payTotal) * 100))]),
      [{ v: 'Total', s: 'bold' }, r.byMethod.reduce((a, x) => a + x.n, 0), moneyB(t.revenue), ''],
    ],
  };

  const expTotal = t.expenses || 1;
  const depCat = {
    name: 'Dépenses par catégorie',
    freeze: 1,
    columns: [{ width: 30 }, { width: 12 }, { width: 18 }, { width: 10 }],
    rows: [
      head('Catégorie', 'Nombre', 'Montant', 'Part'),
      ...r.expensesByCategory.map((x) => [x.category, x.n, money(x.total), pct(Math.round((x.total / expTotal) * 100))]),
      [{ v: 'Total', s: 'bold' }, r.expensesByCategory.reduce((a, x) => a + x.n, 0), moneyB(t.expenses), ''],
    ],
  };

  const assurances = {
    name: 'Assurances',
    freeze: 1,
    columns: [{ width: 30 }, { width: 12 }, { width: 22 }],
    rows: [
      head('Assurance / IPM', 'Factures', 'Montant à réclamer'),
      ...r.insurers.map((x) => [x.insurer, x.n, money(x.total)]),
      [{ v: 'Total', s: 'bold' }, r.insurers.reduce((a, x) => a + x.n, 0), moneyB(r.insurers.reduce((a, x) => a + x.total, 0))],
    ],
  };

  const d = r.details || { invoices: [], payments: [], expenses: [] };
  const factures = {
    name: 'Factures',
    freeze: 1,
    columns: [{ width: 12 }, { width: 18 }, { width: 26 }, { width: 46 }, { width: 13 }, { width: 11 }, { width: 18 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 11 }],
    rows: [
      head('Date', 'N° facture', 'Patient', 'Actes', 'Brut', 'Remise', 'Assurance', 'Part assurance', 'Net patient', 'Encaissé', 'Reste dû', 'Statut'),
      ...d.invoices.map((i) => [
        excelDate(i.date), i.number, i.patient_name, i.acts, money(i.subtotal), money(i.discount),
        i.insurer ? `${i.insurer}${i.insurance_rate ? ` (${i.insurance_rate} %)` : ''}` : '', money(i.insurance_amount),
        money(i.total), money(i.paid), money(i.status === 'annulee' ? 0 : i.total - i.paid), STATUS[i.status] || i.status,
      ]),
    ],
  };

  const encaissements = {
    name: 'Encaissements',
    freeze: 1,
    columns: [{ width: 12 }, { width: 8 }, { width: 18 }, { width: 26 }, { width: 20 }, { width: 18 }, { width: 14 }, { width: 10 }],
    rows: [
      head('Date', 'Heure', 'N° facture', 'Patient', 'Moyen', 'Référence', 'Montant', 'État'),
      ...d.payments.map((p) => [excelDate(p.at), p.at ? p.at.slice(11, 16) : '', p.number, p.patient_name, p.methodLabel, p.reference || '', money(p.amount), p.cancelled ? 'Annulé' : '']),
    ],
  };

  const depenses = {
    name: 'Dépenses',
    freeze: 1,
    columns: [{ width: 12 }, { width: 22 }, { width: 36 }, { width: 22 }, { width: 18 }, { width: 14 }, { width: 10 }],
    rows: [
      head('Date', 'Catégorie', 'Libellé', 'Fournisseur', 'Payé par', 'Montant', 'État'),
      ...d.expenses.map((e) => [excelDate(e.date), e.category, e.label, e.supplier || '', e.methodLabel, money(e.amount), e.cancelled_at ? 'Annulée' : '']),
    ],
  };

  return workbook([synthese, evolution, poles, actes, paiements, depCat, assurances, factures, encaissements, depenses], {
    title: `Bilan financier — ${label}`,
    author: clinic.name || 'Plateau Médical SOKHNA',
  });
}

function reportFileName(period) {
  return `Bilan-PMS-${period.from}_au_${period.to}.xlsx`;
}

module.exports = { buildFinanceWorkbook, periodLabel, reportFileName };

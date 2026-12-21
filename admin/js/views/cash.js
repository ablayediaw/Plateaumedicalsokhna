// Factures & caisse : liste des factures, encaissements, reçus et clôture du jour.
// (La création d'une facture se fait dans « Passage patient ».)
import {
  h, clear, icon, get, post, store, go, setParams, drawer, toast, errorToast, confirmDialog, input,
  money, num, fmtDate, fmtDateTime, todayYmd, addDays, badge, empty, INVOICE_STATUS,
} from '../core.js';
import { printReceipt, printInvoiceA4, printClose, changed, deleteButton, selection, openExpenseForm, canAddExpense } from '../shared.js';

export default async function cashView({ route }) {
  if (route.params.tab === 'nouvelle') return go('passage', route.params.patient ? { patient: route.params.patient } : {});
  const tab = route.params.tab === 'cloture' ? 'cloture' : 'factures';
  const body = h('div');
  const wrap = h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Factures & caisse'), h('div', { class: 'sub' }, 'Toutes les factures, les reçus, les impayés et la clôture du jour.')),
      h('div', { class: 'row wrap' },
        canAddExpense() ? h('button', { class: 'btn lg', onclick: () => openExpenseForm() }, icon('wallet', 'sm'), 'Nouvelle dépense') : null,
        store.can('caisse', 'ecriture') ? h('button', { class: 'btn primary lg', onclick: () => go('passage') }, icon('plus', 'sm'), 'Passage patient') : null)),
    h('div', { class: 'tabs' }, [['factures', 'Factures', 'receipt'], ['cloture', 'Clôture du jour', 'lock']].map(([k, l, ic]) =>
      h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => go('caisse', { tab: k }) }, icon(ic, 'sm'), l))),
    body,
  );
  if (tab === 'cloture') await closing(body, route.params);
  else await invoicesList(body, route.params);
  return wrap;
}

export async function openInvoice(id, after) {
  let inv;
  try {
    inv = await get(`/clinic/invoices/${id}`);
  } catch (e) {
    return errorToast(e);
  }
  const meta = store.meta;
  const write = store.can('caisse', 'ecriture');
  const st = INVOICE_STATUS[inv.status];
  const payAmount = input({ type: 'number', min: 1, max: inv.balance, value: inv.balance, class: 'input sm' });
  const payMethod = h('select', { class: 'input sm' }, Object.entries(meta.paymentMethods).map(([k, v]) => h('option', { value: k }, v)));
  const payRef = input({ class: 'input sm', placeholder: 'Référence' });
  const layer = drawer({
    title: inv.number,
    subtitle: `${inv.patientName}${inv.patientCode ? ` · ${inv.patientCode}` : ''} · ${fmtDate(inv.date, { long: true })}`,
    wide: false,
    body: h('div', { class: 'stack gap-l' },
      h('div', { class: 'row' }, badge(st.label, st.cls), h('span', { class: 'small muted' }, `Créée par ${inv.createdBy} — ${fmtDateTime(inv.createdAt)}`)),
      inv.status === 'annulee' ? h('div', { class: 'form-error' }, `Annulée par ${inv.cancelledBy} le ${fmtDateTime(inv.cancelledAt)} — motif : ${inv.cancelledReason}`) : null,
      h('table', { class: 'table' }, h('thead', h('tr', h('th', 'Acte'), h('th', { class: 'right' }, 'Qté'), h('th', { class: 'right' }, 'Montant'))),
        h('tbody', inv.items.map((it) => h('tr', h('td', it.label, h('div', { class: 'cell-sub' }, `${it.code} · ${money(it.unitPrice)}`)), h('td', { class: 'right' }, String(it.qty)), h('td', { class: 'right num' }, money(it.amount)))))),
      h('div', { class: 'totals' },
        h('div', { class: 'line' }, h('span', 'Sous-total'), h('span', { class: 'num' }, money(inv.subtotal))),
        inv.discount ? h('div', { class: 'line' }, h('span', 'Remise'), h('span', { class: 'num' }, `− ${money(inv.discount)}`)) : null,
        inv.insuranceAmount ? h('div', { class: 'line' }, h('span', `${inv.insurer} (${inv.insuranceRate}%)`), h('span', { class: 'num' }, `− ${money(inv.insuranceAmount)}`)) : null,
        h('div', { class: 'line grand' }, h('span', 'Net patient'), h('span', { class: 'num' }, money(inv.total))),
        h('div', { class: 'line' }, h('span', 'Encaissé'), h('span', { class: 'num' }, money(inv.paid))),
        h('div', { class: 'line' }, h('b', 'Reste dû'), h('b', { class: 'num', style: { color: inv.balance ? 'var(--danger)' : 'var(--ok)' } }, money(inv.balance)))),
      inv.payments.length ? h('div', h('div', { class: 'label-like mb' }, 'Paiements'), h('div', { class: 'stack tight' }, inv.payments.map((p) => h('div', { class: `row ${p.cancelled ? 'faint' : ''}` }, icon('wallet', 'sm'), h('span', { class: 'grow' }, `${p.methodLabel}${p.reference ? ` · ${p.reference}` : ''}`, h('div', { class: 'tiny muted' }, `${fmtDateTime(p.at)} · ${p.by}`)), h('b', { class: 'num' }, money(p.amount)))))) : null,
      write && inv.balance > 0 && inv.status !== 'annulee'
        ? h('div', { class: 'panel' }, h('div', { class: 'panel-body stack tight' }, h('div', { class: 'label-like' }, 'Encaisser le reste'), h('div', { class: 'grid-3' }, payAmount, payMethod, payRef),
            h('div', h('button', { class: 'btn primary sm', onclick: async () => {
              try {
                await post(`/clinic/invoices/${inv.id}/payments`, { amount: Number(payAmount.value), method: payMethod.value, reference: payRef.value });
                toast('Paiement enregistré.');
                layer.close();
                changed();
                openInvoice(inv.id, after);
                if (after) after();
              } catch (e) { errorToast(e); }
            } }, icon('check', 'sm'), 'Encaisser'))))
        : null),
    foot: [
      write && inv.status !== 'annulee' ? h('button', { class: 'btn danger', onclick: async () => {
        const reason = await confirmDialog({ title: `Annuler ${inv.number}`, message: 'L’annulation est définitive et tracée. Les paiements associés seront annulés.', confirmLabel: 'Annuler la facture', danger: true, input: { label: 'Motif (obligatoire)', required: true } });
        if (!reason) return;
        try {
          await post(`/clinic/invoices/${inv.id}/cancel`, { reason });
          toast('Facture annulée.');
          layer.close();
          changed();
          if (after) after();
        } catch (e) { errorToast(e); }
      } }, 'Annuler la facture') : null,
      deleteButton('invoice', inv.id, `la facture ${inv.number}`, () => { layer.close(); if (after) after(); }, { cls: 'btn ghost danger-text' }),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn', onclick: () => printInvoiceA4(inv) }, icon('file', 'sm'), 'A4'),
      h('button', { class: 'btn primary', onclick: () => printReceipt(inv) }, icon('printer', 'sm'), 'Reçu'),
    ],
  });
}

async function invoicesList(body, params) {
  const status = params.status || '';
  const date = params.date || '';
  const q = params.q || '';
  const items = (await get(`/clinic/invoices?${new URLSearchParams({ status, date, q, from: date ? '' : addDays(todayYmd(), -60) })}`)).items;
  const statusSel = h('select', { class: 'input sm', style: { width: 'auto' } }, [['', 'Tous les statuts'], ['ouvertes', 'Impayées / partielles'], ['payee', 'Payées'], ['annulee', 'Annulées']].map(([v, l]) => h('option', { value: v, selected: v === status }, l)));
  statusSel.addEventListener('change', () => go('caisse', { ...params, tab: 'factures', status: statusSel.value }));
  const dateIn = h('input', { type: 'date', class: 'input sm', value: date, style: { width: 'auto' } });
  dateIn.addEventListener('change', () => go('caisse', { ...params, tab: 'factures', date: dateIn.value }));
  const search = h('input', { class: 'input sm', placeholder: 'N° ou nom du patient', value: q, style: { width: '220px' } });
  search.addEventListener('change', () => go('caisse', { ...params, tab: 'factures', q: search.value }));
  const total = items.filter((i) => i.status !== 'annulee').reduce((s, i) => s + i.total, 0);
  const due = items.filter((i) => i.status !== 'annulee').reduce((s, i) => s + i.balance, 0);
  const sel = selection({ kind: 'invoice', noun: (n) => `${n} facture(s) et leurs paiements`, onDone: () => go('caisse', { ...params, tab: 'factures', n: Date.now() }) });
  clear(
    body,
    h('div', { class: 'row wrap mb' }, statusSel, dateIn, search, h('span', { class: 'grow' }), h('span', { class: 'small muted' }, `${items.length} facture(s) · ${money(total)} facturés · ${money(due)} restant dus`)),
    h('section', { class: 'panel' }, items.length
      ? [sel.bar, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', sel.headCell(), h('th', 'N°'), h('th', 'Date'), h('th', 'Patient'), h('th', 'Actes'), h('th', { class: 'right' }, 'Net'), h('th', { class: 'right' }, 'Reste dû'), h('th', 'Statut'))),
          h('tbody', items.map((i) => h('tr', { class: `click ${i.status === 'annulee' ? 'dim' : ''}`, onclick: () => openInvoice(i.id, () => go('caisse', { ...params, tab: 'factures', open: '' })) },
            sel.cell(i.id), h('td', { class: 'mono' }, i.number), h('td', { class: 'nowrap' }, fmtDate(i.date)), h('td', h('div', { class: 'cell-main' }, i.patientName), i.patientCode ? h('div', { class: 'cell-sub mono' }, i.patientCode) : null),
            h('td', { class: 'small' }, i.items.map((it) => it.label).join(', ')), h('td', { class: 'right num' }, money(i.total)), h('td', { class: 'right num' }, i.balance ? money(i.balance) : '—'),
            h('td', badge(INVOICE_STATUS[i.status].label, INVOICE_STATUS[i.status].cls)))))))]
      : empty('Aucune facture', 'Modifiez les filtres ou créez une facture.', 'receipt')),
  );
  if (params.open) {
    setParams({ open: '' });
    openInvoice(params.open);
  }
}

/* ------------------------------------------------------------------ */
/* Clôture                                                             */
/* ------------------------------------------------------------------ */

async function closing(body, params) {
  const date = params.date || todayYmd();
  const c = await get(`/clinic/cash/close?date=${date}`);
  const dateIn = h('input', { type: 'date', class: 'input sm', value: date, style: { width: 'auto' } });
  dateIn.addEventListener('change', () => go('caisse', { tab: 'cloture', date: dateIn.value }));
  clear(
    body,
    h('div', { class: 'row wrap mb' }, dateIn, h('span', { class: 'grow' }), h('button', { class: 'btn', onclick: () => printClose(c) }, icon('printer', 'sm'), 'Imprimer la clôture')),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--st-caisse)' } }, h('div', { class: 'k-label' }, 'Total encaissé'), h('div', { class: 'k-value' }, money(c.total))),
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--ok)' } }, h('div', { class: 'k-label' }, 'Espèces attendues en caisse'), h('div', { class: 'k-value' }, money(c.cashExpected)), h('div', { class: 'k-foot' }, 'encaissements espèces − dépenses espèces')),
      h('div', { class: 'kpi accent' }, h('div', { class: 'k-label' }, 'Factures du jour'), h('div', { class: 'k-value' }, String(c.invoices.n)), h('div', { class: 'k-foot' }, `${money(c.invoices.total)} facturés`)),
      h('div', { class: 'kpi accent', style: { '--kpi-color': 'var(--danger)' } }, h('div', { class: 'k-label' }, 'Reste dû (factures du jour)'), h('div', { class: 'k-value' }, money(c.invoices.due)))),
    h('div', { class: 'layout-split' },
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Par moyen de paiement')), c.byMethod.length
        ? h('table', { class: 'table' }, h('tbody', c.byMethod.map((m) => h('tr', h('td', m.label), h('td', { class: 'right muted' }, `${m.n} op.`), h('td', { class: 'right num strong' }, money(m.total))))))
        : empty('Aucun encaissement', null, 'wallet')),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', 'Par caissier')), c.byCashier.length
        ? h('table', { class: 'table' }, h('tbody', c.byCashier.map((m) => h('tr', h('td', m.by_name), h('td', { class: 'right muted' }, `${m.n} op.`), h('td', { class: 'right num strong' }, money(m.total))))))
        : empty('Aucun encaissement', null, 'users'))),
    c.cancelled.length ? h('section', { class: 'panel mt-l' }, h('div', { class: 'panel-head' }, h('h3', icon('alert', 'sm'), 'Annulations du jour')), h('table', { class: 'table' }, h('tbody', c.cancelled.map((x) => h('tr', h('td', { class: 'mono' }, x.number), h('td', x.patient_name), h('td', { class: 'num' }, money(x.total)), h('td', x.cancelled_reason), h('td', { class: 'muted' }, x.cancelled_by)))))) : null,
  );
  void num;
}

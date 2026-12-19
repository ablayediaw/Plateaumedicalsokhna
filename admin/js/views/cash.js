// Caisse : facturation rapide (tarifs officiels), encaissements multi-moyens, reçus, clôture du jour.
import {
  h, clear, icon, get, post, store, go, setParams, modal, drawer, toast, errorToast, confirmDialog, field, input,
  money, num, fmtDate, fmtDateTime, todayYmd, addDays, badge, empty, INVOICE_STATUS, debounce,
} from '../core.js';
import { patientPicker, printReceipt, printInvoiceA4, printClose, changed, deleteButton } from '../shared.js';

const QUICK_METHODS = ['especes', 'wave', 'orange_money', 'ipm_assurance', 'carte', 'free_money', 'virement', 'cheque'];

export default async function cashView({ route }) {
  const tab = route.params.tab || (store.can('caisse', 'ecriture') ? 'nouvelle' : 'factures');
  const body = h('div');
  const tabs = [
    store.can('caisse', 'ecriture') && ['nouvelle', 'Nouvelle facture', 'plus'],
    ['factures', 'Factures', 'receipt'],
    ['cloture', 'Clôture du jour', 'lock'],
  ].filter(Boolean);
  const wrap = h(
    'div',
    h('div', { class: 'page-head' }, h('div', h('h1', 'Caisse'), h('div', { class: 'sub' }, 'Facturation selon les tarifs officiels, encaissements et reçus.'))),
    h('div', { class: 'tabs' }, tabs.map(([k, l, ic]) => h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => go('caisse', { tab: k }) }, icon(ic, 'sm'), l))),
    body,
  );
  if (tab === 'nouvelle') await pos(body, route.params);
  else if (tab === 'cloture') await closing(body, route.params);
  else await invoicesList(body, route.params);
  return wrap;
}

/* ------------------------------------------------------------------ */
/* Nouvelle facture                                                    */
/* ------------------------------------------------------------------ */

async function pos(body, params) {
  const meta = await store.loadMeta();
  const tariffs = meta.tariffs.filter((t) => t.active);
  let patient = null;
  let appointment = null;
  const lines = [];
  let method = 'especes';

  const linesEl = h('div', { class: 'ticket-lines' });
  const totalsEl = h('div', { class: 'totals' });
  const discount = input({ type: 'number', min: 0, value: 0, class: 'input sm' });
  const insurer = input({ class: 'input sm', placeholder: 'Aucune', list: 'pos-insurers' });
  const rate = input({ type: 'number', min: 0, max: 100, value: 0, class: 'input sm' });
  const received = input({ type: 'number', min: 0, class: 'input', placeholder: 'Montant reçu' });
  const reference = input({ class: 'input sm', placeholder: 'Réf. transaction (Wave, OM…)' });
  const changeEl = h('div', { class: 'small' });
  const methodsEl = h('div', { class: 'methods' });
  const submit = h('button', { class: 'btn primary block lg' }, icon('check', 'sm'), 'Valider la facture');
  const deferred = h('input', { type: 'checkbox' });

  function compute() {
    const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    const disc = Math.min(subtotal, Math.max(0, Number(discount.value) || 0));
    const r = Math.min(100, Math.max(0, Number(rate.value) || 0));
    const ins = Math.round(((subtotal - disc) * r) / 100);
    return { subtotal, disc, r, ins, total: subtotal - disc - ins };
  }

  function paintLines() {
    clear(linesEl, lines.length ? lines.map((l, i) => {
      const qty = h('input', { class: 'input', type: 'number', min: 1, value: l.qty, 'aria-label': 'Quantité' });
      qty.addEventListener('input', () => { l.qty = Math.max(1, Number(qty.value) || 1); paintTotals(); });
      const price = h('input', { class: 'input', type: 'number', min: 0, value: l.unitPrice, 'aria-label': 'Prix unitaire' });
      price.addEventListener('input', () => { l.unitPrice = Math.max(0, Number(price.value) || 0); paintTotals(); });
      return h('div', { class: 'ticket-line' }, h('div', h('b', l.label), h('div', { class: 'tiny muted' }, l.code)), qty, price, h('button', { class: 'icon-btn', style: { width: '26px', height: '26px' }, 'aria-label': 'Retirer', onclick: () => { lines.splice(i, 1); paintLines(); } }, icon('x', 'sm')));
    }) : h('div', { class: 'small muted', style: { padding: '14px 0' } }, 'Cliquez sur les actes à facturer.'));
    paintTotals();
  }

  function paintTotals() {
    const c = compute();
    clear(totalsEl,
      h('div', { class: 'line' }, h('span', 'Sous-total'), h('span', { class: 'num' }, money(c.subtotal))),
      c.disc ? h('div', { class: 'line' }, h('span', 'Remise'), h('span', { class: 'num' }, `− ${money(c.disc)}`)) : null,
      c.ins ? h('div', { class: 'line' }, h('span', `Part ${insurer.value || 'assurance'} (${c.r}%)`), h('span', { class: 'num' }, `− ${money(c.ins)}`)) : null,
      h('div', { class: 'line grand' }, h('span', 'Net patient'), h('span', { class: 'num' }, money(c.total))));
    if (!received.dataset.touched) received.value = c.total;
    const got = Number(received.value) || 0;
    changeEl.textContent = method === 'especes' && got > c.total ? `Monnaie à rendre : ${money(got - c.total)}` : got < c.total && got > 0 ? `Paiement partiel : reste ${money(c.total - got)}` : '';
    changeEl.style.setProperty('color', got < c.total && got > 0 ? 'var(--warn)' : 'var(--ok)');
    submit.disabled = !lines.length;
  }

  function paintMethods() {
    clear(methodsEl, QUICK_METHODS.map((m) => h('button', { type: 'button', class: `method ${m === method ? 'on' : ''}`, onclick: () => { method = m; paintMethods(); paintTotals(); } }, meta.paymentMethods[m])));
  }

  function addTariff(t) {
    const existing = lines.find((l) => l.tariffId === t.id);
    if (existing) existing.qty += 1;
    else lines.push({ tariffId: t.id, code: t.code, label: t.name, qty: 1, unitPrice: t.price });
    paintLines();
  }

  [discount, rate, insurer].forEach((el) => el.addEventListener('input', paintTotals));
  received.addEventListener('input', () => { received.dataset.touched = '1'; paintTotals(); });

  const freeName = input({ class: 'input', placeholder: 'Ou nom du client (sans fiche, ex. optique)' });
  const picker = patientPicker({
    onPick: (p) => {
      patient = p;
      freeName.classList.toggle('hidden', Boolean(p));
      insurer.value = p ? p.insurer || '' : '';
      rate.value = p ? p.coverageRate || 0 : 0;
      paintTotals();
    },
  });

  // Pré-remplissage depuis le parcours du jour.
  if (params.patient) {
    try {
      picker.set(await get(`/clinic/patients/${params.patient}`));
    } catch { /* fiche inaccessible */ }
  }
  if (params.rdv) {
    try {
      const list = (await get(`/clinic/appointments?patientId=${params.patient || ''}`)).items;
      appointment = list.find((a) => a.id === params.rdv) || null;
      if (appointment && appointment.service) {
        const t = tariffs.find((x) => x.name === appointment.service);
        if (t) addTariff(t);
      }
    } catch { /* ignore */ }
  }

  const search = input({ placeholder: 'Filtrer les actes…', class: 'input' });
  const grid = h('div', { class: 'stack' });
  function paintGrid() {
    const q = search.value.trim().toLowerCase();
    const cats = [...new Set(tariffs.map((t) => t.category))];
    clear(grid, cats.map((c) => {
      const list = tariffs.filter((t) => t.category === c && (!q || t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q)));
      if (!list.length) return null;
      return h('div', h('div', { class: 'label-like mb' }, c), h('div', { class: 'tariff-grid' }, list.map((t) => h('button', { class: 'tariff', type: 'button', onclick: () => addTariff(t) }, h('b', t.name), h('span', money(t.price)), h('span', { class: 'cat' }, t.code)))));
    }));
  }
  search.addEventListener('input', debounce(paintGrid, 120));
  const freeLabel = input({ class: 'input sm', placeholder: 'Acte libre (ex. pansement)' });
  const freePrice = input({ class: 'input sm', type: 'number', min: 0, placeholder: 'Prix' });

  submit.addEventListener('click', async () => {
    const c = compute();
    if (!patient && !freeName.value.trim()) return toast('Choisissez le patient ou saisissez un nom.', 'err');
    const amount = deferred.checked ? 0 : Math.min(c.total, Number(received.value) || 0);
    submit.disabled = true;
    try {
      const inv = await post('/clinic/invoices', {
        patientId: patient ? patient.id : null,
        patientName: patient ? patient.fullName : freeName.value,
        appointmentId: appointment ? appointment.id : params.rdv || null,
        items: lines.map((l) => (l.tariffId ? { tariffId: l.tariffId, qty: l.qty, unitPrice: l.unitPrice } : { label: l.label, qty: l.qty, unitPrice: l.unitPrice })),
        discount: c.disc,
        insurer: insurer.value,
        insuranceRate: c.r,
        payment: amount > 0 ? { amount, method, reference: reference.value } : null,
      });
      changed();
      done(inv);
    } catch (e) {
      errorToast(e);
    } finally {
      submit.disabled = false;
    }
  });

  function done(inv) {
    modal({
      title: `Facture ${inv.number} enregistrée`,
      body: h('div', { class: 'stack' },
        h('div', { class: 'row between' }, h('span', 'Net patient'), h('b', { class: 'num' }, money(inv.total))),
        h('div', { class: 'row between' }, h('span', 'Encaissé'), h('b', { class: 'num' }, money(inv.paid))),
        inv.balance ? h('div', { class: 'row between' }, h('span', 'Reste dû'), h('b', { class: 'num', style: { color: 'var(--danger)' } }, money(inv.balance))) : h('div', badge('Facture soldée', 'ok'))),
      actions: [
        { label: 'Reçu (ticket)', icon: 'printer', onClick: () => { printReceipt(inv); return false; } },
        { label: 'Facture A4', icon: 'file', onClick: () => { printInvoiceA4(inv); return false; } },
        { label: 'Nouvelle facture', cls: 'primary', onClick: () => { go('caisse', { tab: 'nouvelle', n: Date.now() }); return true; } },
      ],
    });
  }

  paintGrid();
  paintMethods();
  paintLines();
  clear(
    body,
    h('div', { class: 'pos' },
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h3', icon('grid', 'sm'), 'Actes & tarifs'), h('div', { class: 'input-icon', style: { width: '260px' } }, icon('search', 'sm'), search)),
        h('div', { class: 'panel-body' }, grid,
          h('div', { class: 'mt-l' }, h('div', { class: 'label-like mb' }, 'Acte hors catalogue'),
            h('div', { class: 'row' }, freeLabel, h('div', { style: { width: '120px' } }, freePrice), h('button', { class: 'btn sm', type: 'button', onclick: () => {
              if (!freeLabel.value.trim()) return;
              lines.push({ tariffId: null, code: 'LIBRE', label: freeLabel.value.trim(), qty: 1, unitPrice: Number(freePrice.value) || 0 });
              freeLabel.value = '';
              freePrice.value = '';
              paintLines();
            } }, icon('plus', 'sm'), 'Ajouter'))))),
      h('aside', { class: 'panel ticket' },
        h('div', { class: 'panel-head' }, h('h3', icon('receipt', 'sm'), 'Facture'), appointment ? badge(`RDV ${appointment.service || ''}`, 'violet') : null),
        h('div', { class: 'panel-body stack' },
          picker.el,
          freeName,
          linesEl,
          h('div', { class: 'grid-3' }, field('Remise', discount), field('Assurance', insurer), field('Taux %', rate)),
          h('datalist', { id: 'pos-insurers' }, (meta.clinic.insurers || []).map((i) => h('option', { value: i }))),
          totalsEl,
          h('div', { class: 'label-like' }, 'Moyen de paiement'),
          methodsEl,
          h('div', { class: 'grid-2' }, received, reference),
          changeEl,
          h('label', { class: 'check small' }, deferred, 'Facturer sans encaisser maintenant (paiement différé)')),
        h('div', { class: 'panel-foot' }, submit))),
  );
}

/* ------------------------------------------------------------------ */
/* Liste des factures                                                  */
/* ------------------------------------------------------------------ */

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
  clear(
    body,
    h('div', { class: 'row wrap mb' }, statusSel, dateIn, search, h('span', { class: 'grow' }), h('span', { class: 'small muted' }, `${items.length} facture(s) · ${money(total)} facturés · ${money(due)} restant dus`)),
    h('section', { class: 'panel' }, items.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'N°'), h('th', 'Date'), h('th', 'Patient'), h('th', 'Actes'), h('th', { class: 'right' }, 'Net'), h('th', { class: 'right' }, 'Reste dû'), h('th', 'Statut'))),
          h('tbody', items.map((i) => h('tr', { class: `click ${i.status === 'annulee' ? 'dim' : ''}`, onclick: () => openInvoice(i.id, () => go('caisse', { ...params, tab: 'factures', open: '' })) },
            h('td', { class: 'mono' }, i.number), h('td', { class: 'nowrap' }, fmtDate(i.date)), h('td', h('div', { class: 'cell-main' }, i.patientName), i.patientCode ? h('div', { class: 'cell-sub mono' }, i.patientCode) : null),
            h('td', { class: 'small' }, i.items.map((it) => it.label).join(', ')), h('td', { class: 'right num' }, money(i.total)), h('td', { class: 'right num' }, i.balance ? money(i.balance) : '—'),
            h('td', badge(INVOICE_STATUS[i.status].label, INVOICE_STATUS[i.status].cls)))))))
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

// Passage patient : une seule page continue — patient, services, assurance (facultative), paiement —
// avec un récapitulatif toujours visible et un seul bouton « Valider le passage ».
import {
  h, clear, icon, get, post, patch, store, go, modal, toast, errorToast, field, input, money, badge, debounce, formError,
} from '../core.js';
import { patientPicker, printReceipt, printInvoiceA4, changed } from '../shared.js';

const METHODS = ['especes', 'wave', 'orange_money', 'free_money', 'carte', 'ipm_assurance', 'virement', 'cheque'];

export default async function passageView({ route }) {
  const meta = await store.loadMeta(true);
  const tariffs = meta.tariffs.filter((t) => t.active);
  const catalog = meta.insurerCatalog || [];
  const canCreatePatient = store.can('patients', 'ecriture');
  const canQueue = store.can('agenda', 'ecriture');

  const state = {
    mode: canCreatePatient ? 'nouveau' : 'existant',
    patient: null, // fiche existante choisie (ou créée à la validation)
    draft: { lastName: '', firstName: '', phone: '', sex: '', birthDate: '', address: '' },
    lines: [],
    insured: false,
    insurer: '',
    rate: 0,
    cardNumber: '',
    saveInsurance: true,
    discount: 0,
    method: 'especes',
    received: 0,
    receivedTouched: false, // tant que la caissière n'a pas tapé de montant, il suit le total
    reference: '',
    deferred: false,
    queue: canQueue,
    appointmentId: route.params.rdv || null,
    busy: false,
  };

  // Pré-remplissage depuis la file active (rendez-vous) ou une fiche patient.
  if (route.params.patient) {
    try {
      state.patient = await get(`/clinic/patients/${route.params.patient}`);
      state.mode = 'existant';
    } catch { /* fiche inaccessible */ }
  }
  if (state.patient && state.patient.insurer) applyPatientInsurance(state.patient);
  if (route.params.rdv && route.params.patient) {
    try {
      const a = (await get(`/clinic/appointments?patientId=${route.params.patient}`)).items.find((x) => x.id === route.params.rdv);
      const t = a && a.service ? tariffs.find((x) => x.name === a.service) : null;
      if (t) state.lines.push({ tariffId: t.id, label: t.name, category: t.category, qty: 1, unitPrice: t.price });
    } catch { /* ignore */ }
  }

  function applyPatientInsurance(p) {
    if (!p || !p.insurer) return;
    state.insured = true;
    state.insurer = p.insurer;
    state.rate = p.coverageRate || 0;
    state.cardNumber = p.insuranceNumber || '';
  }

  /* ---------- Calculs ---------- */
  const calc = () => {
    const subtotal = state.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    const disc = Math.min(subtotal, Math.max(0, Number(state.discount) || 0));
    const r = state.insured ? Math.min(100, Math.max(0, Number(state.rate) || 0)) : 0;
    const ins = Math.round(((subtotal - disc) * r) / 100);
    return { subtotal, disc, r, ins, total: subtotal - disc - ins };
  };
  const patientName = () =>
    state.patient ? state.patient.fullName : [state.draft.lastName.trim().toUpperCase(), state.draft.firstName.trim()].filter(Boolean).join(' ');

  const section = (n, title, opts = {}) => {
    const body = h('div', { class: 'stack' });
    const head = h('div', { class: 'step-head' }, h('div', { class: 'sec-title' }, h('span', { class: 'sec-no' }, String(n)), h('h2', title, opts.optional ? h('small', ' · facultatif') : null)), opts.right || null);
    const el = h('section', { class: 'fin-card step-card', id: `passage-${n}` }, head, body);
    return { el, body, head };
  };

  /* ================= 1. Patient ================= */
  const s1 = section(1, 'Le patient');
  const err = formError();
  const patientBox = h('div');
  const seg = h('div', { class: 'seg' });
  s1.head.append(seg);
  function paintSeg() {
    clear(seg,
      canCreatePatient ? h('button', { type: 'button', class: state.mode === 'nouveau' ? 'on' : '', onclick: () => { state.mode = 'nouveau'; state.patient = null; paintPatient(); refreshAll(); } }, icon('userPlus', 'sm'), ' Nouveau patient') : null,
      h('button', { type: 'button', class: state.mode === 'existant' ? 'on' : '', onclick: () => { state.mode = 'existant'; paintPatient(); refreshAll(); } }, icon('search', 'sm'), ' Patient déjà venu'));
  }
  function paintPatient() {
    paintSeg();
    if (state.mode === 'existant') {
      const picker = patientPicker({
        allowCreate: false,
        onPick: (p) => {
          state.patient = p;
          if (p && p.insurer) {
            applyPatientInsurance(p);
            paintInsurance();
          }
          refreshAll();
        },
      });
      if (state.patient) picker.set(state.patient);
      clear(patientBox, h('div', { class: 'stack' }, picker.el, h('div', { class: 'small muted' }, 'Tapez le nom, le téléphone ou le numéro de dossier (PMS-…).')));
      return;
    }
    const d = state.draft;
    const bind = (key, props = {}) => {
      const el = input({ value: d[key], autocomplete: 'off', ...props });
      el.addEventListener('input', () => { d[key] = el.value; paintSummary(); });
      return el;
    };
    const sexSeg = h('div', { class: 'seg' }, [['F', 'Femme'], ['M', 'Homme']].map(([v, l]) =>
      h('button', { type: 'button', class: d.sex === v ? 'on' : '', onclick: (e) => { d.sex = d.sex === v ? '' : v; [...e.currentTarget.parentNode.children].forEach((b) => b.classList.remove('on')); if (d.sex) e.currentTarget.classList.add('on'); } }, l)));
    clear(patientBox, h('div', { class: 'form-grid' },
      field('Nom', bind('lastName', { placeholder: 'Ex : NDIAYE' }), { required: true }),
      field('Prénom', bind('firstName', { placeholder: 'Ex : Aminata' }), { required: true }),
      field('Téléphone', bind('phone', { type: 'tel', placeholder: 'Ex : 77 123 45 67', inputmode: 'tel' }), { required: true }),
      field('Sexe', sexSeg),
      field('Date de naissance', bind('birthDate', { type: 'date' })),
      field('Quartier / adresse', bind('address', { placeholder: 'Almadies 2, Rufisque, Keur Massar…' }))));
  }
  s1.body.append(patientBox);
  paintPatient();

  /* ================= 2. Services ================= */
  const hospBtn = store.can('hospitalisation', 'ecriture')
    ? h('button', { class: 'btn sm', type: 'button', onclick: () => {
        if (!state.patient) return toast('Choisissez d’abord un patient déjà enregistré, ou validez le passage pour créer sa fiche.', 'err');
        go('hospitalisation', { admit: state.patient.id });
      } }, icon('bed', 'sm'), 'Hospitaliser')
    : null;
  const s2 = section(2, 'Les services demandés', { right: hospBtn });
  const cats = [...new Set(tariffs.map((t) => t.category))];
  let cat = '';
  const search = input({ placeholder: 'Rechercher un service (échographie, radio, consultation…)', class: 'input' });
  const chips = h('div', { class: 'chips' });
  const grid = h('div', { class: 'tariff-grid' });
  const picked = h('div', { class: 'picked' });
  const qtyOf = (t) => (state.lines.find((l) => l.tariffId === t.id) || { qty: 0 }).qty;
  function paintChips() {
    clear(chips, [['', 'Tous les pôles'], ...cats.map((c) => [c, c])].map(([v, l]) => h('button', { type: 'button', class: `chip ${cat === v ? 'on' : ''}`, onclick: () => { cat = v; paintChips(); paintGrid(); } }, l)));
  }
  function paintGrid() {
    const q = search.value.trim().toLowerCase();
    const list = tariffs.filter((t) => (!cat || t.category === cat) && (!q || `${t.name} ${t.code} ${t.category}`.toLowerCase().includes(q)));
    clear(grid, list.length ? list.map((t) => {
      const n = qtyOf(t);
      return h('button', { type: 'button', class: `tariff ${n ? 'on' : ''}`, 'aria-pressed': String(Boolean(n)), onclick: () => toggleTariff(t) },
        h('b', t.name), h('span', money(t.price)), h('span', { class: 'cat' }, t.category), n ? h('span', { class: 'tick' }, icon('check', 'sm')) : null);
    }) : h('div', { class: 'muted small' }, 'Aucun service ne correspond. Ajoutez-le comme acte libre ci-dessous.'));
  }
  function paintPicked() {
    clear(picked, state.lines.length ? state.lines.map((l, i) => {
      const qty = h('input', { class: 'input', type: 'number', min: 1, value: l.qty, 'aria-label': `Quantité ${l.label}` });
      qty.addEventListener('input', () => { l.qty = Math.max(1, Number(qty.value) || 1); refreshAll(); });
      const price = h('input', { class: 'input', type: 'number', min: 0, value: l.unitPrice, 'aria-label': `Prix ${l.label}` });
      price.addEventListener('input', () => { l.unitPrice = Math.max(0, Number(price.value) || 0); refreshAll(); });
      return h('div', { class: 'ticket-line' }, h('div', h('b', l.label), h('div', { class: 'tiny muted' }, l.tariffId ? l.category : 'Acte libre')), qty, price,
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Retirer ${l.label}`, onclick: () => { state.lines.splice(i, 1); paintPicked(); paintGrid(); refreshAll(); } }, icon('x', 'sm')));
    }) : h('div', { class: 'small muted' }, 'Touchez les services demandés par le patient : ils s’ajoutent ici.'));
  }
  function toggleTariff(t) {
    const i = state.lines.findIndex((l) => l.tariffId === t.id);
    if (i >= 0) state.lines.splice(i, 1);
    else state.lines.push({ tariffId: t.id, label: t.name, category: t.category, qty: 1, unitPrice: t.price });
    paintGrid();
    paintPicked();
    refreshAll();
  }
  search.addEventListener('input', debounce(paintGrid, 100));
  const freeLabel = input({ placeholder: 'Acte hors grille (ex. pansement)' });
  const freePrice = input({ type: 'number', min: 0, placeholder: 'Prix FCFA' });
  const addFree = () => {
    if (!freeLabel.value.trim()) return;
    state.lines.push({ tariffId: null, label: freeLabel.value.trim(), category: 'Autre', qty: 1, unitPrice: Number(freePrice.value) || 0 });
    freeLabel.value = '';
    freePrice.value = '';
    paintPicked();
    refreshAll();
  };
  freePrice.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addFree(); } });
  s2.body.append(
    h('div', { class: 'input-icon' }, icon('search', 'sm'), search),
    chips, grid,
    h('div', { class: 'row wrap' }, h('div', { class: 'grow' }, freeLabel), h('div', { class: 'w-140' }, freePrice), h('button', { class: 'btn', type: 'button', onclick: addFree }, icon('plus', 'sm'), 'Ajouter')),
    h('div', { class: 'section-title' }, 'Services retenus'),
    picked);
  paintChips();
  paintGrid();
  paintPicked();

  /* ================= 3. Assurance ================= */
  const s3 = section(3, 'Assurance / prise en charge', { optional: true });
  const insBox = h('div', { class: 'stack' });
  const insCheck = h('input', { type: 'checkbox' });
  insCheck.addEventListener('change', () => { state.insured = insCheck.checked; paintInsurance(); refreshAll(); });
  s3.body.append(h('label', { class: 'check big' }, insCheck, h('span', 'Le patient est assuré ou a une prise en charge (IPM, mutuelle, assurance…)')), insBox);
  function paintInsurance() {
    insCheck.checked = state.insured;
    if (!state.insured) return clear(insBox);
    const rateIn = input({ type: 'number', min: 0, max: 100, value: state.rate });
    rateIn.addEventListener('input', () => { state.rate = Number(rateIn.value) || 0; refreshAll(); });
    const nameIn = input({ value: state.insurer, placeholder: 'Nom de l’organisme' });
    nameIn.addEventListener('input', () => { state.insurer = nameIn.value; paintCards(); refreshAll(); });
    const cardIn = input({ value: state.cardNumber, placeholder: 'N° de carte, matricule ou bon de prise en charge' });
    cardIn.addEventListener('input', () => { state.cardNumber = cardIn.value; paintSummary(); });
    const cards = h('div', { class: 'insurer-grid' });
    function paintCards() {
      clear(cards, catalog.map((c) => h('button', { type: 'button', class: `insurer ${state.insurer === c.name ? 'on' : ''}`, onclick: () => {
        state.insurer = c.name;
        state.rate = c.rate;
        nameIn.value = c.name;
        rateIn.value = c.rate;
        paintCards();
        refreshAll();
      } }, h('b', c.name), h('span', { class: 'rate' }, `${c.rate} %`), h('span', { class: 'note' }, c.note))));
    }
    paintCards();
    clear(insBox,
      h('div', { class: 'form-note' }, icon('info', 'sm'), ' Taux indicatifs : chaque IPM, mutuelle ou contrat fixe son propre taux. Vérifiez la carte ou le bon de prise en charge et corrigez le taux si besoin.'),
      cards,
      h('div', { class: 'form-grid' },
        field('Organisme (ou saisie manuelle)', nameIn, { required: true }),
        field('Taux de prise en charge (%)', rateIn, { hint: 'Part payée par l’organisme' }),
        field('N° de carte / prise en charge', cardIn)),
      store.can('patients', 'ecriture')
        ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.saveInsurance ? true : null, onchange: (e) => { state.saveInsurance = e.target.checked; } }), h('span', 'Enregistrer cette assurance sur la fiche du patient pour ses prochains passages'))
        : null);
  }
  paintInsurance();

  /* ================= 4. Paiement ================= */
  const s4 = section(4, 'Paiement');
  const bigTotal = h('b');
  const receivedIn = input({ type: 'number', min: 0, value: 0 });
  const discountIn = input({ type: 'number', min: 0, value: 0 });
  const refIn = input({ placeholder: 'Réf. transaction Wave / Orange Money…' });
  const info = h('div', { class: 'small strong' });
  const methods = h('div', { class: 'methods' });
  function paintMethods() {
    clear(methods, METHODS.map((m) => h('button', { type: 'button', class: `method ${m === state.method ? 'on' : ''}`, onclick: () => { state.method = m; paintMethods(); refreshAll(); } }, meta.paymentMethods[m])));
  }
  discountIn.addEventListener('input', () => { state.discount = Number(discountIn.value) || 0; refreshAll(); });
  receivedIn.addEventListener('input', () => { state.received = Number(receivedIn.value) || 0; state.receivedTouched = true; refreshAll(); });
  refIn.addEventListener('input', () => { state.reference = refIn.value; });
  const deferredCheck = h('input', { type: 'checkbox' });
  deferredCheck.addEventListener('change', () => { state.deferred = deferredCheck.checked; refreshAll(); });
  const queueCheck = h('input', { type: 'checkbox', checked: state.queue ? true : null });
  queueCheck.addEventListener('change', () => { state.queue = queueCheck.checked; });
  const validateBtn = h('button', { class: 'btn primary lg block', type: 'button', onclick: () => submit() }, icon('check', 'sm'), 'Valider le passage');
  paintMethods();
  s4.body.append(
    h('div', { class: 'big-total' }, h('span', 'À payer par le patient'), bigTotal),
    h('div', { class: 'section-title' }, 'Moyen de paiement'),
    methods,
    h('div', { class: 'form-grid' }, field('Montant reçu (FCFA)', receivedIn), field('Remise (FCFA)', discountIn), field('Référence', refIn)),
    info,
    h('label', { class: 'check' }, deferredCheck, h('span', 'Paiement différé (le patient paiera plus tard)')),
    canQueue && !state.appointmentId ? h('label', { class: 'check' }, queueCheck, h('span', 'Ajouter le patient à la file active (salle d’attente)')) : null,
    err.el,
    validateBtn);

  /* ================= Récapitulatif ================= */
  const summary = h('aside', { class: 'fin-card passage-summary' });
  const sideBtn = h('button', { class: 'btn primary lg block', type: 'button', onclick: () => submit() }, icon('check', 'sm'), 'Valider le passage');
  function paintSummary() {
    const c = calc();
    clear(summary,
      h('h3', icon('receipt', 'sm'), 'Récapitulatif'),
      h('div', { class: 'sum-block' }, h('div', { class: 'sum-k' }, 'Patient'),
        patientName() ? h('div', h('b', patientName()), h('div', { class: 'small muted' }, state.patient ? `${state.patient.code} · ${state.patient.phone}` : state.draft.phone || 'Nouveau patient')) : h('div', { class: 'faint small' }, 'À renseigner')),
      h('div', { class: 'sum-block' }, h('div', { class: 'sum-k' }, `Services (${state.lines.length})`),
        state.lines.length
          ? h('div', { class: 'sum-lines' }, state.lines.map((l) => h('div', { class: 'row between' }, h('span', `${l.qty > 1 ? `${l.qty} × ` : ''}${l.label}`), h('span', { class: 'num' }, money(l.qty * l.unitPrice)))))
          : h('div', { class: 'faint small' }, 'Aucun service choisi')),
      h('div', { class: 'sum-block' }, h('div', { class: 'sum-k' }, 'Assurance'),
        state.insured && state.insurer ? h('div', h('b', state.insurer), h('div', { class: 'small muted' }, `Prise en charge ${c.r} %${state.cardNumber ? ` · n° ${state.cardNumber}` : ''}`)) : h('div', { class: 'faint small' }, 'Sans assurance')),
      h('div', { class: 'totals' },
        h('div', { class: 'line' }, h('span', 'Total des services'), h('span', { class: 'num' }, money(c.subtotal))),
        c.disc ? h('div', { class: 'line' }, h('span', 'Remise'), h('span', { class: 'num' }, `− ${money(c.disc)}`)) : null,
        c.ins ? h('div', { class: 'line' }, h('span', `Part assurance (${c.r} %)`), h('span', { class: 'num' }, `− ${money(c.ins)}`)) : null,
        h('div', { class: 'line grand' }, h('span', 'À payer'), h('span', { class: 'num' }, money(c.total)))),
      sideBtn);
  }

  function refreshAll() {
    const c = calc();
    if (!state.receivedTouched) {
      state.received = c.total;
      receivedIn.value = c.total;
    }
    bigTotal.textContent = money(c.total);
    const got = Number(state.received) || 0;
    info.textContent = !state.lines.length ? '' : state.deferred ? `Paiement différé : ${money(c.total)} restera dû.` : state.method === 'especes' && got > c.total ? `Monnaie à rendre : ${money(got - c.total)}` : got < c.total ? `Paiement partiel : il restera ${money(c.total - got)} à payer.` : 'Paiement complet.';
    info.style.setProperty('color', state.deferred || got < c.total ? 'var(--warn)' : 'var(--ok)');
    paintSummary();
  }
  refreshAll();

  /* ================= Validation ================= */
  function check() {
    err.hide();
    if (state.mode === 'existant' && !state.patient) return 'Recherchez puis sélectionnez le patient (section 1).';
    if (state.mode === 'nouveau' && !state.patient) {
      const d = state.draft;
      if (!d.lastName.trim() || !d.firstName.trim() || !d.phone.trim()) return 'Section 1 : le nom, le prénom et le téléphone sont obligatoires.';
    }
    if (!state.lines.length) return 'Section 2 : choisissez au moins un service.';
    if (state.insured && !state.insurer.trim()) return 'Section 3 : choisissez l’assurance, ou décochez « Le patient est assuré ».';
    return null;
  }

  async function ensurePatient(force = false) {
    if (state.patient) return true;
    try {
      state.patient = await post('/clinic/patients', { ...state.draft, force });
      changed();
      return true;
    } catch (e) {
      if (e.status === 409 && e.body && e.body.duplicates) {
        return new Promise((resolve) => {
          let done = false;
          const finish = (v) => { if (!done) { done = true; resolve(v); } };
          const layer = modal({
            title: 'Ce patient semble déjà enregistré',
            onClose: () => finish(false),
            body: h('div', { class: 'stack' },
              h('p', { class: 'muted' }, 'Une fiche existe avec le même téléphone ou le même nom. Utilisez-la pour garder un seul dossier par patient.'),
              ...e.body.duplicates.map((p) => h('button', { class: 'pick-row', type: 'button', onclick: () => { state.patient = p; state.mode = 'existant'; finish(true); layer.close(); } },
                icon('user'), h('div', { class: 'grow' }, h('b', p.fullName), h('div', { class: 'small muted' }, `${p.code} · ${p.phone}`)), h('span', { class: 'btn sm primary' }, 'Utiliser cette fiche')))),
            actions: [
              { label: 'Annuler', onClick: () => { finish(false); return true; } },
              { label: 'Créer une nouvelle fiche', onClick: async () => { finish(await ensurePatient(true)); return true; } },
            ],
          });
        });
      }
      errorToast(e);
      return false;
    }
  }

  async function submit() {
    if (state.busy) return;
    const problem = check();
    if (problem) {
      err.show(problem);
      toast(problem, 'err');
      return;
    }
    state.busy = true;
    [validateBtn, sideBtn].forEach((b) => { b.disabled = true; });
    try {
      if (!(await ensurePatient())) return;
      paintPatient();
      const c = calc();
      const amount = state.deferred ? 0 : Math.min(c.total, Number(state.received) || 0);
      if (state.insured && state.saveInsurance && store.can('patients', 'ecriture')
        && (state.patient.insurer !== state.insurer || state.patient.coverageRate !== c.r || (state.cardNumber && state.patient.insuranceNumber !== state.cardNumber))) {
        try {
          await patch(`/clinic/patients/${state.patient.id}`, { insurer: state.insurer, coverageRate: c.r, insuranceNumber: state.cardNumber });
        } catch { /* la facture passe quand même */ }
      }
      const inv = await post('/clinic/invoices', {
        patientId: state.patient.id,
        patientName: patientName(),
        appointmentId: state.appointmentId,
        items: state.lines.map((l) => (l.tariffId ? { tariffId: l.tariffId, qty: l.qty, unitPrice: l.unitPrice } : { label: l.label, qty: l.qty, unitPrice: l.unitPrice })),
        discount: c.disc,
        insurer: state.insured ? state.insurer : '',
        insuranceRate: c.r,
        notes: state.insured && state.cardNumber ? `Prise en charge ${state.insurer} n° ${state.cardNumber}` : '',
        payment: amount > 0 ? { amount, method: state.method, reference: state.reference } : null,
      });
      if (state.queue && !state.appointmentId && canQueue) {
        const svc = state.lines.map((l) => meta.services.find((s) => s.toLowerCase() === l.label.toLowerCase())).find(Boolean);
        try {
          await post('/clinic/appointments', { patientId: state.patient.id, walkIn: true, service: svc || undefined, reason: state.lines.map((l) => l.label).join(', ') });
        } catch { /* file active facultative */ }
      }
      changed();
      modal({
        title: `Passage enregistré · ${inv.number}`,
        body: h('div', { class: 'stack' },
          h('div', { class: 'row between' }, h('span', 'Patient'), h('b', inv.patientName)),
          h('div', { class: 'row between' }, h('span', 'À payer'), h('b', { class: 'num' }, money(inv.total))),
          h('div', { class: 'row between' }, h('span', 'Encaissé'), h('b', { class: 'num' }, money(inv.paid))),
          inv.balance ? h('div', { class: 'row between' }, h('span', 'Reste dû'), h('b', { class: 'num', style: { color: 'var(--danger)' } }, money(inv.balance))) : h('div', badge('Passage soldé', 'ok'))),
        actions: [
          { label: 'Reçu (ticket)', icon: 'printer', onClick: () => { printReceipt(inv); return false; } },
          { label: 'Facture A4', icon: 'file', onClick: () => { printInvoiceA4(inv); return false; } },
          { label: 'Nouveau passage', cls: 'primary', onClick: () => { go('passage', { n: Date.now() }); return true; } },
        ],
      });
    } catch (e) {
      errorToast(e);
    } finally {
      state.busy = false;
      [validateBtn, sideBtn].forEach((b) => { b.disabled = false; });
    }
  }

  return h('div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Passage patient'), h('div', { class: 'sub' }, 'Remplissez la page de haut en bas, puis validez une seule fois.')),
      h('button', { class: 'btn ghost', onclick: () => go('caisse', { tab: 'factures' }) }, icon('receipt', 'sm'), 'Factures du jour')),
    h('div', { class: 'passage' }, h('div', { class: 'passage-flow' }, s1.el, s2.el, s3.el, s4.el), summary));
}

// Hospitalisation : patients admis, durée prévue, fin de séjour, montant par jour.
// Chaque jour passé dans la clinique est ajouté automatiquement à la facture du séjour.
import {
  h, clear, icon, get, post, patch, store, go, setParams, drawer, modal, toast, errorToast, field, input, select, textarea,
  money, fmtDate, todayYmd, addDays, badge, empty, formError,
} from '../core.js';
import { patientPicker, changed, deleteButton } from '../shared.js';

const dayDiff = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export default async function hospitalisationView({ route, refresh }) {
  const status = route.params.status || 'en_cours';
  const write = store.can('hospitalisation', 'ecriture');
  const seeMoney = store.can('finances'); // recettes globales : réservées aux personnes qui voient la Finance
  const [data, meta] = await Promise.all([get(`/clinic/hospitalizations?status=${status}`), store.loadMeta()]);
  const st = data.stats;

  const kpi = (label, value, ic, color, foot) =>
    h('div', { class: 'kpi accent', style: { '--kpi-color': color } }, h('div', { class: 'k-label' }, icon(ic, 'sm'), label), h('div', { class: 'k-value' }, value), foot ? h('div', { class: 'k-foot' }, foot) : null);

  const list = h('div', { class: 'stay-list' });
  const items = data.items;
  if (!items.length) {
    list.append(empty(status === 'en_cours' ? 'Aucun patient hospitalisé' : 'Aucun séjour', write && status === 'en_cours' ? 'Cliquez sur « Admettre un patient » pour enregistrer une hospitalisation.' : null, 'bed'));
  }
  for (const s of items) list.append(stayCard(s));

  function stayCard(s) {
    const pct = s.status === 'en_cours' ? Math.min(100, Math.round((s.days / s.plannedDays) * 100)) : 100;
    const flags = [];
    if (s.status === 'sortie') flags.push(badge(`Sorti le ${fmtDate(s.dischargedOn)}`, 'ok'));
    if (s.status === 'annulee') flags.push(badge('Annulé', 'danger'));
    if (s.overdue) flags.push(badge(`Fin prévue dépassée de ${-s.daysLeft} j`, 'danger'));
    else if (s.status === 'en_cours' && s.daysLeft === 0) flags.push(badge('Sortie prévue aujourd’hui', 'gold'));
    else if (s.status === 'en_cours') flags.push(badge(`${s.daysLeft} jour${s.daysLeft > 1 ? 's' : ''} restant${s.daysLeft > 1 ? 's' : ''}`, 'navy'));
    const bar = h('div', { class: 'stay-bar' }, h('span', { style: { width: `${pct}%` } }));
    bar.classList.toggle('over', s.overdue);
    return h('article', { class: `fin-card stay ${s.status}` },
      h('div', { class: 'stay-head' },
        h('div', { class: 'stay-who' },
          h('div', { class: 'stay-ic' }, icon('bed')),
          h('div',
            h('a', { class: 'stay-name', href: `#/patient/${s.patientId}` }, s.patientName),
            h('div', { class: 'small muted' }, [s.number, s.patientCode, s.service, s.room ? `Chambre ${s.room}` : ''].filter(Boolean).join(' · ')))),
        h('div', { class: 'row wrap' }, flags)),
      h('div', { class: 'stay-grid' },
        h('div', h('div', { class: 'sum-k' }, 'Entrée'), h('b', fmtDate(s.admittedOn, { weekday: true }))),
        h('div', h('div', { class: 'sum-k' }, s.status === 'sortie' ? 'Sortie' : 'Fin prévue'), h('b', fmtDate(s.status === 'sortie' ? s.dischargedOn : s.plannedEnd, { weekday: true }))),
        h('div', h('div', { class: 'sum-k' }, 'Durée'), h('b', `Jour ${s.days}${s.status === 'en_cours' ? ` sur ${s.plannedDays}` : ''}`)),
        h('div', h('div', { class: 'sum-k' }, 'Tarif journalier'), h('b', money(s.dailyRate))),
        h('div', h('div', { class: 'sum-k' }, 'Facturé à ce jour'), h('b', { class: 'num' }, money(s.amount)), s.insuranceRate ? h('div', { class: 'tiny muted' }, `${s.insurer} ${s.insuranceRate} %`) : null),
        h('div', h('div', { class: 'sum-k' }, 'Part patient'), h('b', { class: 'num' }, money(s.due)), h('div', { class: `tiny ${s.paid >= s.due ? 'ok-text' : 'warn-text'}` }, `Payé : ${money(s.paid)}`))),
      bar,
      s.reason ? h('div', { class: 'small muted' }, `Motif : ${s.reason}`) : null,
      h('div', { class: 'row wrap stay-actions' },
        write && s.status === 'en_cours' ? h('button', { class: 'btn sm', onclick: () => extend(s) }, icon('calendar', 'sm'), 'Prolonger / modifier') : null,
        write && s.status === 'en_cours' ? h('button', { class: 'btn sm primary', onclick: () => discharge(s) }, icon('door', 'sm'), 'Sortie du patient') : null,
        store.can('caisse') && s.invoiceId ? h('button', { class: 'btn sm', onclick: () => go('caisse', { tab: 'factures', open: s.invoiceId }) }, icon('receipt', 'sm'), `Facture ${s.invoiceNumber || ''}`) : null,
        write && s.status === 'en_cours' ? h('button', { class: 'btn sm ghost danger-text', onclick: () => cancel(s) }, 'Annuler l’admission') : null,
        deleteButton('hospitalization', s.id, `le séjour ${s.number}`, refresh)));
  }

  function extend(s) {
    const err = formError();
    const end = input({ type: 'date', value: s.plannedEnd, min: s.admittedOn });
    const rate = input({ type: 'number', min: 1, value: s.dailyRate });
    const room = input({ value: s.room });
    const notes = textarea({ rows: 3 });
    notes.value = s.notes || '';
    const est = h('div', { class: 'form-note' });
    const paintEst = () => {
      const days = Math.max(1, dayDiff(s.admittedOn, end.value || s.plannedEnd) + 1);
      est.textContent = `Séjour prévu : ${days} jour(s) × ${money(Number(rate.value) || 0)} = ${money(days * (Number(rate.value) || 0))}`;
    };
    [end, rate].forEach((el) => el.addEventListener('input', paintEst));
    paintEst();
    const quick = h('div', { class: 'row wrap' }, [1, 2, 3, 7].map((n) => h('button', { class: 'btn xs', type: 'button', onclick: () => { end.value = addDays(end.value || s.plannedEnd, n); paintEst(); } }, `+${n} j`)));
    const save = h('button', { class: 'btn primary' }, 'Enregistrer');
    const d = drawer({
      title: `Séjour de ${s.patientName}`,
      subtitle: `${s.number} · entrée le ${fmtDate(s.admittedOn)}`,
      body: h('div', { class: 'stack' }, err.el,
        field('Nouvelle date de fin prévue', end), quick,
        field('Montant par jour (FCFA)', rate, { hint: 'Le nouveau tarif s’applique à tout le séjour.' }),
        field('Chambre / lit', room),
        field('Notes', notes), est),
      foot: [h('button', { class: 'btn', onclick: () => d.close() }, 'Fermer'), save],
    });
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        await patch(`/clinic/hospitalizations/${s.id}`, { plannedEnd: end.value, dailyRate: Number(rate.value), room: room.value, notes: notes.value });
        changed();
        toast('Séjour mis à jour.');
        d.close();
        refresh();
      } catch (e) {
        err.show(e.message);
      } finally {
        save.disabled = false;
      }
    });
  }

  function discharge(s) {
    const date = input({ type: 'date', value: todayYmd(), min: s.admittedOn });
    const skip = h('input', { type: 'checkbox' });
    const est = h('div', { class: 'form-note' });
    const paint = () => {
      const days = Math.max(1, dayDiff(s.admittedOn, date.value || todayYmd()) + (skip.checked ? 0 : 1));
      est.textContent = `${days} jour(s) facturé(s) × ${money(s.dailyRate)} = ${money(days * s.dailyRate)}${s.insuranceRate ? ` (dont ${s.insuranceRate} % pris en charge par ${s.insurer})` : ''}`;
    };
    date.addEventListener('input', paint);
    skip.addEventListener('change', paint);
    paint();
    modal({
      title: `Sortie de ${s.patientName}`,
      body: h('div', { class: 'stack' },
        field('Date de sortie', date),
        h('label', { class: 'check' }, skip, h('span', 'Ne pas facturer le jour de sortie')),
        est,
        h('div', { class: 'small muted' }, 'La facture du séjour est arrêtée à cette date. Le reste dû s’encaisse depuis la facture.')),
      actions: [
        { label: 'Annuler' },
        { label: 'Confirmer la sortie', cls: 'primary', onClick: async () => {
          try {
            const out = await post(`/clinic/hospitalizations/${s.id}/discharge`, { date: date.value, skipLastDay: skip.checked });
            changed();
            toast(`Sortie enregistrée : ${out.days} jour(s), ${money(out.amount)}.`);
            refresh();
            return true;
          } catch (e) {
            errorToast(e);
            return false;
          }
        } },
      ],
    });
  }

  function cancel(s) {
    const why = input({ placeholder: 'Ex : admission saisie par erreur' });
    modal({
      title: 'Annuler cette admission ?',
      body: h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'La facture du séjour sera annulée. Cette action est tracée dans le journal.'), field('Motif', why, { required: true })),
      actions: [
        { label: 'Retour' },
        { label: 'Annuler l’admission', cls: 'danger', onClick: async () => {
          try {
            await post(`/clinic/hospitalizations/${s.id}/cancel`, { reason: why.value });
            changed();
            refresh();
            return true;
          } catch (e) {
            errorToast(e);
            return false;
          }
        } },
      ],
    });
  }

  async function admit(prefillPatientId) {
    const err = formError();
    let patient = null;
    const picker = patientPicker({
      onPick: (p) => {
        patient = p;
        if (p && p.insurer) {
          insured.checked = true;
          insurerIn.value = p.insurer;
          rateIn.value = p.coverageRate || 0;
        }
        paintIns();
        paintEst();
      },
    });
    const service = select(['', ...meta.services].map((x) => ({ value: x, label: x || '— Choisir —' })), '');
    const room = input({ placeholder: 'Ex : 12 ou Lit B' });
    const reason = input({ placeholder: 'Ex : surveillance post-opératoire' });
    const from = input({ type: 'date', value: todayYmd() });
    const duration = input({ type: 'number', min: 1, max: 365, value: 3 });
    const until = input({ type: 'date', value: addDays(todayYmd(), 2) });
    const daily = input({ type: 'number', min: 1, placeholder: 'Ex : 25000' });
    const practitioner = select([{ value: '', label: '— Aucun —' }, ...meta.practitioners.map((p) => ({ value: p.id, label: p.name }))], '');
    const insured = h('input', { type: 'checkbox' });
    const insurerIn = input({ placeholder: 'Organisme', list: 'hosp-insurers' });
    const rateIn = input({ type: 'number', min: 0, max: 100, value: 0 });
    const datalist = h('datalist', { id: 'hosp-insurers' }, (meta.insurerCatalog || []).map((c) => h('option', { value: c.name })));
    insurerIn.addEventListener('change', () => {
      const c = (meta.insurerCatalog || []).find((x) => x.name === insurerIn.value);
      if (c) rateIn.value = c.rate;
      paintEst();
    });
    const insBox = h('div', { class: 'form-grid' }, field('Assurance', insurerIn), field('Taux de prise en charge (%)', rateIn), datalist);
    const paintIns = () => insBox.classList.toggle('hidden', !insured.checked);
    const deposit = input({ type: 'number', min: 0, placeholder: '0' });
    const method = select(Object.entries(meta.paymentMethods).map(([value, label]) => ({ value, label })), 'especes');
    const est = h('div', { class: 'estimate' });
    let lock = false;
    const syncFromDuration = () => {
      if (lock) return;
      lock = true;
      until.value = addDays(from.value || todayYmd(), Math.max(1, Number(duration.value) || 1) - 1);
      lock = false;
      paintEst();
    };
    const syncFromEnd = () => {
      if (lock) return;
      lock = true;
      duration.value = Math.max(1, dayDiff(from.value || todayYmd(), until.value) + 1);
      lock = false;
      paintEst();
    };
    function paintEst() {
      const days = Math.max(1, Number(duration.value) || 1);
      const rate = Number(daily.value) || 0;
      const total = days * rate;
      const r = insured.checked ? Math.min(100, Number(rateIn.value) || 0) : 0;
      const ins = Math.round((total * r) / 100);
      clear(est,
        h('div', { class: 'row between' }, h('span', `${days} jour(s) × ${money(rate)}`), h('b', money(total))),
        r ? h('div', { class: 'row between' }, h('span', `Part ${insurerIn.value || 'assurance'} (${r} %)`), h('span', `− ${money(ins)}`)) : null,
        h('div', { class: 'row between grand' }, h('span', 'Part patient prévue'), h('b', money(total - ins))),
        h('div', { class: 'tiny muted' }, 'Le jour d’entrée compte comme jour 1. Si le patient reste plus longtemps, chaque jour supplémentaire s’ajoute automatiquement à sa facture.'));
    }
    from.addEventListener('input', syncFromDuration);
    duration.addEventListener('input', syncFromDuration);
    until.addEventListener('input', syncFromEnd);
    [daily, rateIn].forEach((el) => el.addEventListener('input', paintEst));
    insured.addEventListener('change', () => { paintIns(); paintEst(); });
    paintIns();
    paintEst();
    if (prefillPatientId) {
      try {
        picker.set(await get(`/clinic/patients/${prefillPatientId}`));
      } catch { /* fiche inaccessible */ }
    }
    const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Admettre le patient');
    const d = drawer({
      title: 'Admettre un patient',
      subtitle: 'Hospitalisation avec facturation automatique par jour',
      wide: true,
      body: h('div', { class: 'stack' }, err.el,
        field('Patient', picker.el, { required: true }),
        h('div', { class: 'form-grid' }, field('Service', service), field('Chambre / lit', room), field('Médecin responsable', practitioner), field('Motif', reason)),
        h('div', { class: 'section-title' }, 'Durée du séjour'),
        h('div', { class: 'form-grid' }, field('Date d’entrée', from), field('Durée prévue (jours)', duration), field('Fin prévue le', until), field('Montant par jour (FCFA)', daily, { required: true })),
        h('label', { class: 'check' }, insured, h('span', 'Le patient a une assurance / prise en charge')),
        insBox,
        h('div', { class: 'form-grid' }, field('Avance versée (FCFA)', deposit, { hint: 'Facultatif' }), field('Moyen de paiement', method)),
        est),
      foot: [h('button', { class: 'btn', onclick: () => d.close() }, 'Annuler'), save],
    });
    save.addEventListener('click', async () => {
      err.hide();
      if (!patient) return err.show('Choisissez le patient (ou créez sa fiche depuis la recherche).');
      if (!(Number(daily.value) > 0)) return err.show('Indiquez le montant par jour.');
      save.disabled = true;
      try {
        const out = await post('/clinic/hospitalizations', {
          patientId: patient.id,
          service: service.value,
          room: room.value,
          reason: reason.value,
          practitionerId: practitioner.value,
          admittedOn: from.value,
          plannedEnd: until.value,
          dailyRate: Number(daily.value),
          insurer: insured.checked ? insurerIn.value : '',
          insuranceRate: insured.checked ? Number(rateIn.value) || 0 : 0,
          deposit: Number(deposit.value) > 0 ? { amount: Number(deposit.value), method: method.value } : null,
        });
        changed();
        toast(`${out.patientName} est hospitalisé(e) — séjour ${out.number}.`);
        d.close();
        go('hospitalisation', { status: 'en_cours' });
      } catch (e) {
        err.show(e.message);
      } finally {
        save.disabled = false;
      }
    });
  }

  if (route.params.admit && write) {
    const pre = route.params.admit === 'new' ? undefined : route.params.admit;
    setParams({ admit: '' });
    setTimeout(() => admit(pre), 50);
  }

  return h('div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Hospitalisation'), h('div', { class: 'sub' }, 'Patients admis, durée de séjour et facturation automatique par jour.')),
      write ? h('button', { class: 'btn primary lg', onclick: () => admit() }, icon('plus', 'sm'), 'Admettre un patient') : null),
    h('div', { class: 'kpis' },
      kpi('Patients hospitalisés', String(st.active), 'bed', 'var(--st-venir)'),
      kpi('Sorties prévues aujourd’hui', String(st.endingToday), 'door', 'var(--st-attente)'),
      kpi('Fin prévue dépassée', String(st.overdue), 'alert', 'var(--danger)', st.overdue ? 'Toujours facturés chaque jour' : null),
      seeMoney ? kpi('Recette journalière', money(st.dailyTotal), 'wallet', 'var(--st-sorti)', 'Ajoutée chaque jour aux factures') : null,
      seeMoney ? kpi('Facturé sur les séjours en cours', money(st.accrued), 'receipt', 'var(--st-caisse)') : null),
    h('div', { class: 'tabs' }, [['en_cours', 'En cours'], ['sortie', 'Sortis'], ['tous', 'Tous']].map(([k, l]) =>
      h('button', { class: `tab ${k === status ? 'on' : ''}`, onclick: () => go('hospitalisation', { status: k }) }, l))),
    list);
}

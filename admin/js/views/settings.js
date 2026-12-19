// Paramètres : informations de la clinique (en-têtes d'ordonnances et reçus), services, assurances, tarifs.
import { h, clear, icon, get, post, patch, put, store, go, drawer, toast, errorToast, field, input, textarea, select, money, badge, formError, empty } from '../core.js';

function listEditor(values, placeholder) {
  const state = [...values];
  const wrap = h('div', { class: 'stack tight' });
  const chips = h('div', { class: 'chips' });
  const add = input({ class: 'input sm', placeholder });
  function paint() {
    clear(chips, state.map((v, i) => h('span', { class: 'chip on' }, v, h('button', { type: 'button', class: 'chip-x', 'aria-label': `Retirer ${v}`, onclick: () => { state.splice(i, 1); paint(); } }, '×'))));
  }
  add.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = add.value.trim();
      if (v && !state.includes(v)) state.push(v);
      add.value = '';
      paint();
    }
  });
  paint();
  wrap.append(chips, h('div', { class: 'row' }, add, h('button', { type: 'button', class: 'btn sm', onclick: () => add.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) }, icon('plus', 'sm'), 'Ajouter')));
  return { el: wrap, get values() { return state; } };
}

export default async function settingsView({ route }) {
  const tab = route.params.tab || 'clinique';
  const write = store.can('parametres', 'ecriture');
  const body = h('div');
  const wrap = h('div',
    h('div', { class: 'page-head' }, h('div', h('h1', 'Paramètres'), h('div', { class: 'sub' }, 'Informations imprimées sur les documents, services, assurances et grille tarifaire.'))),
    h('div', { class: 'tabs' }, [['clinique', 'Clinique', 'home'], ['tarifs', 'Tarifs', 'receipt'], store.me.supervisor ? ['confidentialite', 'Confidentialité', 'lock'] : null].filter(Boolean).map(([k, l, ic]) => h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => go('parametres', { tab: k }) }, icon(ic, 'sm'), l))),
    body);
  if (tab === 'tarifs') await tariffs(body, write);
  else if (tab === 'confidentialite' && store.me.supervisor) await (await import('./privacy.js')).privacyPanel(body);
  else await clinicInfo(body, write);
  return wrap;
}

async function clinicInfo(body, write) {
  const c = (await store.loadMeta(true)).clinic;
  const err = formError();
  const f = {
    name: input({ value: c.name }),
    tagline: input({ value: c.tagline }),
    address: input({ value: c.address }),
    phones: input({ value: (c.phones || []).join(' / '), placeholder: '33 000 00 00 / 77 000 00 00' }),
    email: input({ type: 'email', value: c.email }),
    ninea: input({ value: c.ninea }),
    receiptFooter: textarea({ value: c.receiptFooter, rows: 2 }),
    receiptPaper: select([{ value: '80', label: 'Rouleau 80 mm (largeur imprimée 72 mm) — recommandé' }, { value: '58', label: 'Rouleau 58 mm (avec le guide 58 mm de l’imprimante)' }], c.receiptPaper || '80'),
  };
  if (!write) Object.values(f).forEach((el) => { el.disabled = true; });
  const services = listEditor(c.services, 'Nouveau service puis Entrée');
  const insurers = listEditor(c.insurers || [], 'Nouvel organisme puis Entrée');
  const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Enregistrer');
  save.addEventListener('click', async () => {
    err.hide();
    try {
      await put('/clinic/settings/clinic', {
        name: f.name.value, tagline: f.tagline.value, address: f.address.value,
        phones: f.phones.value.split(/[\/,;]/).map((s) => s.trim()).filter(Boolean),
        email: f.email.value, ninea: f.ninea.value, receiptFooter: f.receiptFooter.value, receiptPaper: f.receiptPaper.value,
        services: services.values, insurers: insurers.values,
      });
      await store.loadMeta(true);
      toast('Paramètres enregistrés.');
    } catch (e) {
      err.show(e.message);
    }
  });
  clear(body,
    err.el,
    h('div', { class: 'layout-split' },
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('home', 'sm'), 'Identité de la clinique')),
        h('div', { class: 'panel-body stack' }, field('Nom', f.name), field('Sous-titre', f.tagline), field('Adresse', f.address), h('div', { class: 'grid-2' }, field('Téléphones', f.phones), field('E-mail', f.email)), field('NINEA / RC', f.ninea), field('Pied de reçu', f.receiptFooter), field('Papier du reçu (imprimante Epson TM-T20II)', f.receiptPaper, { hint: 'Dans la fenêtre d’impression, choisissez l’imprimante Epson, marges « Aucune », échelle 100 %.' }))),
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('stethoscope', 'sm'), 'Services médicaux')), h('div', { class: 'panel-body' }, services.el, h('div', { class: 'hint mt' }, 'Utilisés dans l’agenda, les consultations et pour limiter les accès par service.'))),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('shield', 'sm'), 'Assurances & IPM')), h('div', { class: 'panel-body' }, insurers.el)))),
    write ? h('div', { class: 'row mt-l', style: { 'justify-content': 'flex-end' } }, save) : null);
}

async function tariffs(body, write) {
  const { items } = await get('/clinic/tariffs');
  const cats = [...new Set(items.map((t) => t.category))];
  function edit(t) {
    const err = formError();
    const code = input({ value: t ? t.code : '', placeholder: 'Ex. : CONS-PED', disabled: Boolean(t) });
    const name = input({ value: t ? t.name : '' });
    const category = input({ value: t ? t.category : 'Consultations', list: 'tariff-cats' });
    const price = input({ type: 'number', min: 0, value: t ? t.price : '' });
    const active = h('input', { type: 'checkbox', checked: t ? t.active : true });
    const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Enregistrer');
    const layer = drawer({
      title: t ? `Tarif ${t.code}` : 'Nouveau tarif',
      body: h('div', { class: 'stack' }, err.el, field('Code', code), field('Libellé', name, { required: true }), field('Catégorie', category), h('datalist', { id: 'tariff-cats' }, cats.map((c) => h('option', { value: c }))), field('Prix (FCFA)', price, { required: true }), h('label', { class: 'check' }, active, 'Actif (proposé en caisse)'), h('div', { class: 'hint' }, 'Les factures déjà émises ne sont pas modifiées. Chaque changement de prix est tracé.')),
      foot: [h('button', { class: 'btn', onclick: () => layer.close() }, 'Annuler'), save],
    });
    save.addEventListener('click', async () => {
      err.hide();
      try {
        const payload = { code: code.value, name: name.value, category: category.value, price: price.value, active: active.checked };
        if (t) await patch(`/clinic/tariffs/${t.id}`, payload);
        else await post('/clinic/tariffs', payload);
        await store.loadMeta(true);
        toast('Tarif enregistré.');
        layer.close();
        go('parametres', { tab: 'tarifs', n: Date.now() });
      } catch (e) {
        err.show(e.message);
      }
    });
  }
  clear(body,
    write ? h('div', { class: 'row mb' }, h('span', { class: 'grow' }), h('button', { class: 'btn primary', onclick: () => edit(null) }, icon('plus', 'sm'), 'Nouveau tarif')) : null,
    items.length
      ? cats.map((c) => h('section', { class: 'panel mb' }, h('div', { class: 'panel-head' }, h('h3', c)),
          h('table', { class: 'table' }, h('tbody', items.filter((t) => t.category === c).map((t) => h('tr', { class: `${write ? 'click' : ''} ${t.active ? '' : 'dim'}`, onclick: () => write && edit(t) },
            h('td', { class: 'mono small', style: { width: '130px' } }, t.code), h('td', t.name), h('td', t.active ? null : badge('Inactif')), h('td', { class: 'right num strong' }, money(t.price))))))))
      : empty('Aucun tarif', null, 'receipt'));
  void errorToast;
}

// Démarrage et coquille de l'interface unique.
import {
  h, clear, icon, get, post, events, store, parseRoute, go, toast, errorToast, modal, debounce, loading,
  avatar, showMenu, fmtDate, STATUS, money,
} from './core.js';
import { renderAuth } from './auth.js';
import { openPatientForm, openAppointmentForm } from './shared.js';

const root = document.getElementById('app');

const VIEWS = {
  accueil: { load: () => import('./views/dashboard.js'), title: 'Tableau de bord clinique', sub: 'Recettes, dépenses, passages, caisse du jour et activité en temps réel' },
  parcours: { load: () => import('./views/journey.js'), title: 'File active & Alertes', sub: 'Parcours des patients du jour, de l’arrivée à la sortie', module: 'agenda' },
  agenda: { load: () => import('./views/agenda.js'), title: 'Agenda', sub: 'Rendez-vous par service et par praticien', module: 'agenda' },
  patients: { load: () => import('./views/patients.js'), title: 'Dossiers Patients', sub: 'Recherche, fiches et dossiers médicaux chiffrés', module: 'patients' },
  patient: { load: () => import('./views/patient.js'), title: 'Dossier patient', sub: 'Chaque consultation de dossier est tracée', module: 'patients' },
  consultation: { load: () => import('./views/encounter.js'), title: 'Consultation', sub: 'Enregistrement automatique', module: 'dossier' },
  examens: { load: () => import('./views/exams.js'), title: 'Examens & résultats', sub: 'Demandes en cours et saisie des résultats', module: 'dossier' },
  passage: { load: () => import('./views/passage.js'), title: 'Passage patient', sub: 'Patient, services, assurance et paiement sur une seule page', module: 'caisse' },
  hospitalisation: { load: () => import('./views/hospitalisation.js'), title: 'Hospitalisation', sub: 'Patients admis, durée de séjour et facturation automatique par jour', module: 'hospitalisation' },
  caisse: { load: () => import('./views/cash.js'), title: 'Accueil & Encaissement patient', sub: 'Identification patient, tarification exacte PMS / PMS Optique et ticket de caisse', module: 'caisse' },
  finances: { load: () => import('./views/finances.js'), title: 'Bilan financier mensuel', sub: 'Recettes, dépenses, résultat et créances d’assurance', module: 'finances' },
  demandes: { load: () => import('./views/requests.js'), title: 'Rendez-vous & PMS Optique', sub: 'Demandes reçues du site : rendez-vous et devis optique', module: 'demandes' },
  parametres: { load: () => import('./views/settings.js'), title: 'Paramètres', sub: 'Identité de la clinique, services, assurances et tarifs', module: 'parametres' },
  corbeille: { load: () => import('./views/trash.js'), title: 'Corbeille & suppression', sub: 'Éléments supprimés, restauration et suppression par période', module: 'suppression' },
  confidentialite: { load: () => import('./views/privacy.js'), title: 'Confidentialité', sub: 'Ce que chaque membre de l’équipe peut voir ou modifier', supervisor: true },
  supervision: { load: () => import('./views/supervision.js'), title: 'Supervision', sub: 'Comptes, droits, sessions actives et journal d’audit', supervisor: true },
  compte: { load: () => import('./views/account.js'), title: 'Mon compte & sécurité', sub: 'Mot de passe, double vérification et appareils' },
};
// Variantes d'écran présentées comme des entrées de menu distinctes (comme dans l'espace d'origine).
const VARIANTS = {
  depenses: { route: 'finances', tab: 'depenses', title: 'Dépenses & Charges', sub: 'Dépenses et charges de la période' },
  tarifs: { route: 'parametres', tab: 'tarifs', title: 'Grille tarifaire officielle', sub: 'Tarifs PMS et PMS Optique utilisés à l’encaissement' },
};
function navKey(r) {
  if (r.name === 'patient' || r.name === 'consultation') return 'patients';
  for (const [k, v] of Object.entries(VARIANTS)) if (r.name === v.route && r.params.tab === v.tab) return k;
  return r.name;
}

/* Mode nuit / mode jour (mémorisé sur ce poste, nuit par défaut comme l'espace d'origine). */
const THEME_KEY = 'pms-theme';
function currentTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'jour' ? 'jour' : 'nuit';
  } catch {
    return 'nuit';
  }
}
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'nuit' ? '#0b1220' : '#e9eef5');
}
applyTheme(currentTheme());

const NAV = [
  {
    label: 'Principal',
    items: [
      { route: 'accueil', label: 'Tableau de bord', icon: 'home' },
      { route: 'parcours', label: 'File active & Alertes', icon: 'bell', module: 'agenda', count: 'attente' },
      { route: 'caisse', label: 'Accueil & Facturation', icon: 'receipt', module: 'caisse', count: 'caisse' },
      { route: 'hospitalisation', label: 'Hospitalisation', icon: 'bed', module: 'hospitalisation', count: 'hosp' },
      { route: 'patients', label: 'Dossiers Patients', icon: 'users', module: 'patients' },
      { route: 'demandes', label: 'RDV & PMS Optique', icon: 'eye', module: 'demandes', count: 'demandes' },
    ],
  },
  {
    label: 'Clinique',
    items: [
      { route: 'agenda', label: 'Agenda', icon: 'calendar', module: 'agenda' },
      { route: 'examens', label: 'Examens & résultats', icon: 'flask', module: 'dossier', count: 'exams' },
    ],
  },
  {
    label: 'Finance & Tarifs',
    items: [
      { route: 'finances', key: 'depenses', params: { tab: 'depenses' }, label: 'Dépenses & Charges', icon: 'wallet', module: 'finances' },
      { route: 'finances', label: 'Bilan Financier', icon: 'chart', module: 'finances' },
      { route: 'parametres', key: 'tarifs', params: { tab: 'tarifs' }, label: 'Grille Tarifaire', icon: 'tag', module: 'parametres' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { route: 'parametres', label: 'Paramètres', icon: 'settings', module: 'parametres' },
      { route: 'confidentialite', label: 'Confidentialité', icon: 'lock', supervisor: true },
      { route: 'corbeille', label: 'Corbeille', icon: 'trash', module: 'suppression' },
      { route: 'supervision', label: 'Supervision', icon: 'shield', supervisor: true, cls: 'sup' },
    ],
  },
];

let shell = null;
let currentView = null;
let counts = {};

/* ------------------------------------------------------------------ */
/* Démarrage                                                           */
/* ------------------------------------------------------------------ */

async function boot(notice = '') {
  clear(root, h('div', { class: 'boot' }, h('img', { src: '/assets/pms/logo-light.webp', alt: 'PMS SOKHNA' })));
  try {
    const me = await get('/auth/me');
    if (me.stage !== 'active') {
      store.me = null;
      return renderAuth(root, { stage: me.stage, user: me.user }, () => boot());
    }
    store.me = me;
    await store.loadMeta(true);
    renderShell();
  } catch (e) {
    store.me = null;
    shell = null;
    if (e.status === 503) {
      clear(
        root,
        h('div', { class: 'denied' }, icon('alert'), h('h2', 'Espace clinique indisponible'), h('p', { class: 'muted' }, e.message), e.body && e.body.detail ? h('p', { class: 'small muted' }, e.body.detail) : null),
      );
      return;
    }
    renderAuth(root, { stage: 'login', notice: notice || (e.body && e.body.code === 'expired' ? e.message : '') }, () => boot());
  }
}

events.addEventListener('auth-lost', (e) => {
  if (!store.me) return;
  store.me = null;
  shell = null;
  stopIdle();
  const detail = e.detail || {};
  renderAuth(root, { stage: 'login', notice: detail.code === 'expired' ? 'Votre session a expiré après une période d’inactivité.' : 'Votre session a été fermée. Reconnectez-vous.' }, () => boot());
});

/* ------------------------------------------------------------------ */
/* Coquille                                                            */
/* ------------------------------------------------------------------ */

function allowed(item) {
  if (item.supervisor) return store.me.supervisor;
  if (item.module) return store.can(item.module);
  return true;
}

function renderShell() {
  const me = store.me;
  const nav = h('nav', { 'aria-label': 'Navigation principale' });
  const content = h('main', { class: 'content', id: 'content', tabindex: '-1' });
  const sessionPill = h('span', { class: 'session-pill', title: 'Session sécurisée' }, h('span', { class: 'dot' }), 'Session sécurisée');

  const newBtn = h('button', { class: 'btn', type: 'button', 'aria-label': 'Nouveau', title: 'Nouveau…' }, icon('plus', 'sm'), h('span', { class: 'btn-label' }, 'Nouveau'));
  const expenseBtn = store.can('finances', 'ecriture')
    ? h('button', { class: 'btn depense', type: 'button', onclick: () => go('finances', { tab: 'depenses', add: '1' }) }, icon('wallet', 'sm'), h('span', { class: 'btn-label' }, 'Dépense'))
    : null;
  const passageBtn = store.can('caisse', 'ecriture')
    ? h('button', { class: 'btn primary', type: 'button', onclick: () => go('passage') }, icon('plus', 'sm'), h('span', { class: 'btn-label' }, 'Passage patient'))
    : null;
  const pageTitle = h('div', { class: 'page-title' }, h('b'), h('span'));
  const themeSwitch = h('span', { class: `switch ${currentTheme() === 'nuit' ? 'on' : ''}`, 'aria-hidden': 'true' });
  const themeBtn = h('button', { class: 'theme-toggle', type: 'button', role: 'switch', 'aria-checked': String(currentTheme() === 'nuit') },
    h('span', { class: 'lbl' }, icon('moon', 'sm'), 'Mode nuit'), themeSwitch);
  themeBtn.addEventListener('click', () => {
    const next = currentTheme() === 'nuit' ? 'jour' : 'nuit';
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* stockage indisponible : le choix vaut pour cette page */
    }
    applyTheme(next);
    themeSwitch.classList.toggle('on', next === 'nuit');
    themeBtn.setAttribute('aria-checked', String(next === 'nuit'));
  });
  newBtn.addEventListener('click', () => {
    const items = [];
    if (store.can('agenda', 'ecriture')) {
      items.push({ label: 'Arrivée sans rendez-vous', icon: 'door', onClick: () => openAppointmentForm({ walkIn: true }) });
      items.push({ label: 'Rendez-vous', icon: 'calendar', onClick: () => openAppointmentForm({}) });
    }
    if (store.can('patients', 'ecriture')) items.push({ label: 'Fiche patient', icon: 'userPlus', onClick: () => openPatientForm() });
    if (store.can('caisse', 'ecriture')) items.push({ label: 'Facture / encaissement', icon: 'receipt', onClick: () => go('passage') });
    if (store.can('finances', 'ecriture')) items.push({ label: 'Dépense', icon: 'wallet', onClick: () => go('finances', { tab: 'depenses', add: '1' }) });
    if (!items.length) items.push({ label: 'Aucune action disponible', icon: 'info', onClick: () => {} });
    showMenu(newBtn, items);
  });

  const appEl = h(
    'div',
    { class: 'app' },
    h(
      'aside',
      { class: 'sidebar' },
      h(
        'a',
        { class: 'brand', href: '#/accueil' },
        h('img', { src: '/assets/pms/logo-square-512.png', alt: '', class: 'brand-mark' }),
        h('span', { class: 'brand-text' }, h('b', 'Plateau Médical SOKHNA'), h('span', { class: 'os' }, 'Espace Clinique & Finance')),
      ),
      store.can('caisse', 'ecriture') ? h('a', { class: 'side-cta', href: '#/passage' }, icon('plus', 'sm'), 'Passage patient', h('span', { class: 'kbd' }, 'P')) : null,
      nav,
      themeBtn,
      h(
        'div',
        { class: 'side-user' },
        avatar(me.user.name, me.user.color || (me.supervisor ? '#8a6411' : null)),
        h('a', { class: 'who', href: '#/compte' }, h('b', me.user.name), h('span', me.user.roleLabel)),
        h('button', { class: 'icon-btn', title: 'Se déconnecter', 'aria-label': 'Se déconnecter', onclick: logout }, icon('logout')),
        h('button', { class: 'side-quit', type: 'button', onclick: quitClinic }, icon('arrowLeft', 'sm'), 'Quitter l’espace clinique'),
      ),
    ),
    h(
      'div',
      { class: 'main' },
      h(
        'header',
        { class: 'topbar' },
        h('button', { class: 'icon-btn menu-btn', 'aria-label': 'Menu', onclick: () => appEl.classList.toggle('nav-open') }, icon('menu')),
        pageTitle,
        h('div', { class: 'grow' }),
        h('div', { class: 'searchbox', role: 'button', tabindex: '0', onclick: openPalette, onkeydown: (e) => e.key === 'Enter' && openPalette() },
          icon('search', 'sm'), h('span', { class: 'sb-label' }, 'Rechercher…'), h('span', { class: 'kbd' }, /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K')),
        sessionPill,
        newBtn,
        expenseBtn,
        passageBtn,
      ),
      content,
    ),
  );
  appEl.addEventListener('click', (e) => {
    if (appEl.classList.contains('nav-open') && (e.target.closest('.nav-item') || e.target === appEl)) appEl.classList.remove('nav-open');
  });
  shell = { appEl, nav, content, sessionPill, pageTitle };
  const topbarEl = appEl.querySelector('.topbar');
  window.addEventListener('scroll', () => topbarEl.classList.toggle('scrolled', window.scrollY > 8), { passive: true });
  clear(root, appEl);
  renderNav();
  route();
  startIdle(me.session.idleMinutes);
  refreshCounts();
}

function renderNav() {
  if (!shell) return;
  const r = parseRoute();
  const active = navKey(r);
  const href = (it) => `#/${it.route}${it.params ? `?${new URLSearchParams(it.params)}` : ''}`;
  clear(
    shell.nav,
    NAV.map((g) => {
      const items = g.items.filter(allowed);
      if (!items.length) return null;
      return h(
        'div',
        { class: 'nav-group' },
        h('div', { class: 'label' }, g.label),
        items.map((it) =>
          h(
            'a',
            { class: `nav-item ${it.cls || ''} ${active === (it.key || it.route) ? 'active' : ''}`, href: href(it), 'aria-current': active === (it.key || it.route) ? 'page' : null },
            h('span', { class: 'nav-ic' }, icon(it.icon, 'sm')),
            it.label,
            it.count && counts[it.count] ? h('span', { class: `count ${['attente', 'exams', 'hosp'].includes(it.count) ? 'soft' : ''}` }, String(counts[it.count])) : null,
          ),
        ),
      );
    }),
    h('div', { class: 'nav-group' }, h('div', { class: 'label' }, 'Moi'), h('a', { class: `nav-item ${active === 'compte' ? 'active' : ''}`, href: '#/compte' }, h('span', { class: 'nav-ic' }, icon('user', 'sm')), 'Mon compte & sécurité')),
  );
}

async function refreshCounts() {
  if (!store.me) return;
  try {
    const d = await get('/clinic/dashboard');
    counts = {
      attente: d.board ? d.board.stats.attente : 0,
      caisse: d.board ? d.board.columns.a_encaisser.length : 0,
      demandes: d.requests ? d.requests.appointments + d.requests.quotes : 0,
      exams: d.exams ? d.exams.length : 0,
      hosp: d.hospitalized || 0,
    };
    renderNav();
  } catch {
    /* silencieux */
  }
}
setInterval(() => {
  if (store.me && document.visibilityState === 'visible') refreshCounts();
}, 60_000);
events.addEventListener('data-changed', debounce(refreshCounts, 400));
document.addEventListener('keydown', (e) => {
  if (!store.me || e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'p' && e.key !== 'P')) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (document.querySelector('.overlay, .drawer') || !store.can('caisse', 'ecriture')) return;
  e.preventDefault();
  go('passage');
});

async function route() {
  if (!shell) return;
  const r = parseRoute();
  const def = VIEWS[r.name];
  renderNav();
  document.querySelectorAll('.drawer, .drawer-overlay, .overlay').forEach((el) => el.remove());
  if (!def) return go('accueil');
  if ((def.module && !store.can(def.module)) || (def.supervisor && !store.me.supervisor)) {
    clear(
      shell.content,
      h('div', { class: 'denied' }, icon('lock'), h('h2', 'Accès non autorisé'), h('p', { class: 'muted' }, `Votre compte n’a pas accès au module « ${def.title} ». Le superviseur peut vous l’ouvrir si nécessaire.`)),
    );
    return;
  }
  const variant = VARIANTS[navKey(r)];
  const title = variant ? variant.title : def.title;
  document.title = `${title} · PMS SOKHNA OS`;
  if (shell.pageTitle) {
    shell.pageTitle.firstChild.textContent = title;
    shell.pageTitle.lastChild.textContent = (variant ? variant.sub : def.sub) || '';
  }
  const token = {};
  currentView = token;
  clear(shell.content, loading());
  try {
    const mod = await def.load();
    if (currentView !== token) return;
    const el = await mod.default({ route: r, refresh: () => route(), refreshCounts });
    if (currentView !== token) return;
    clear(shell.content, el);
    shell.content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (e) {
    if (currentView !== token) return;
    if (e.status === 401) return;
    clear(shell.content, h('div', { class: 'denied' }, icon('alert'), h('h2', 'Impossible d’afficher cette page'), h('p', { class: 'muted' }, e.message || 'Erreur inattendue.'), h('button', { class: 'btn', onclick: () => route() }, icon('refresh', 'sm'), 'Réessayer')));
  }
}

window.addEventListener('hashchange', route);

// Ferme la session puis ramène sur le site public.
async function quitClinic() {
  try {
    await post('/auth/logout');
  } catch {
    /* déjà déconnecté */
  }
  store.me = null;
  stopIdle();
  window.location.assign('/');
}

async function logout() {
  try {
    await post('/auth/logout');
  } catch {
    /* déjà déconnecté */
  }
  store.me = null;
  shell = null;
  stopIdle();
  history.replaceState(null, '', '#/accueil');
  renderAuth(root, { stage: 'login', notice: 'Vous êtes déconnecté.' }, () => boot());
}

/* ------------------------------------------------------------------ */
/* Inactivité : avertissement puis déconnexion automatique             */
/* ------------------------------------------------------------------ */

let idleTimer = null;
let lastInput = Date.now();
let lastPing = Date.now();
let idleMinutes = 60;
let warningEl = null;

function markInput() {
  lastInput = Date.now();
  if (warningEl) {
    warningEl.remove();
    warningEl = null;
  }
}

function startIdle(minutes) {
  idleMinutes = minutes || 60;
  lastInput = Date.now();
  lastPing = Date.now();
  stopIdle();
  ['mousedown', 'keydown', 'touchstart', 'scroll'].forEach((ev) => window.addEventListener(ev, markInput, { passive: true }));
  events.addEventListener('activity', onApiActivity);
  idleTimer = setInterval(checkIdle, 15_000);
}

function onApiActivity() {
  lastPing = Date.now();
}

function stopIdle() {
  if (idleTimer) clearInterval(idleTimer);
  idleTimer = null;
  ['mousedown', 'keydown', 'touchstart', 'scroll'].forEach((ev) => window.removeEventListener(ev, markInput));
  events.removeEventListener('activity', onApiActivity);
  if (warningEl) warningEl.remove();
  warningEl = null;
}

async function checkIdle() {
  if (!store.me) return;
  const idleMs = Date.now() - lastInput;
  const limit = idleMinutes * 60_000;
  // L'utilisateur travaille (saisie d'une consultation…) : on maintient la session côté serveur.
  if (idleMs < 60_000 && Date.now() - lastPing > 4 * 60_000) {
    try {
      await get('/auth/me');
    } catch {
      /* géré par auth-lost */
    }
  }
  const left = limit - idleMs;
  if (shell) {
    shell.sessionPill.classList.toggle('warn', left < 5 * 60_000);
    shell.sessionPill.lastChild.textContent = left < 5 * 60_000 ? `Inactif · ${Math.max(0, Math.ceil(left / 60000))} min` : 'Session sécurisée';
  }
  if (left <= 0) {
    await post('/auth/logout').catch(() => {});
    store.me = null;
    shell = null;
    stopIdle();
    renderAuth(root, { stage: 'login', notice: 'Déconnexion automatique après inactivité, pour protéger les dossiers patients.' }, () => boot());
    return;
  }
  if (left < 2 * 60_000 && !warningEl) {
    warningEl = h('div', { class: 'idle-warning', role: 'alert' }, icon('clock'), 'Vous allez être déconnecté pour inactivité.', h('button', { class: 'btn sm', onclick: () => { markInput(); get('/auth/me').catch(() => {}); } }, 'Rester connecté'));
    document.body.append(warningEl);
  }
}

/* ------------------------------------------------------------------ */
/* Palette de recherche (⌘K / Ctrl+K)                                  */
/* ------------------------------------------------------------------ */

function openPalette() {
  if (!store.me) return;
  const inputEl = h('input', { class: 'p-input', placeholder: 'Nom, téléphone, n° de dossier ou de facture…', 'aria-label': 'Recherche' });
  const results = h('div', { class: 'p-results' });
  let items = [];
  let sel = 0;
  const layer = modal({ body: h('div', h('div', { class: 'p-wrap' }, icon('search'), inputEl), results), cls: 'palette' });
  layer.el.querySelector('.modal-body').style.setProperty('padding', '0');

  const actions = [
    store.can('agenda', 'ecriture') && { label: 'Arrivée sans rendez-vous', sub: 'Ajouter un patient en salle d’attente', icon: 'door', run: () => openAppointmentForm({ walkIn: true }) },
    store.can('agenda', 'ecriture') && { label: 'Nouveau rendez-vous', sub: 'Agenda', icon: 'calendar', run: () => openAppointmentForm({}) },
    store.can('patients', 'ecriture') && { label: 'Nouvelle fiche patient', sub: 'Patients', icon: 'userPlus', run: () => openPatientForm() },
    store.can('caisse', 'ecriture') && { label: 'Encaisser', sub: 'Caisse', icon: 'receipt', run: () => go('passage') },
    ...NAV.flatMap((g) => g.items).filter(allowed).map((it) => ({ label: `Aller à : ${it.label}`, sub: 'Navigation', icon: it.icon, run: () => go(it.route, it.params || {}) })),
  ].filter(Boolean);

  function paint(sections) {
    items = [];
    clear(
      results,
      sections.map(([title, list]) =>
        list.length
          ? [
              h('div', { class: 'p-section' }, title),
              list.map((it) => {
                const idx = items.length;
                items.push(it);
                return h(
                  'div',
                  { class: `p-item ${idx === sel ? 'sel' : ''}`, onclick: () => choose(idx), onmousemove: () => highlight(idx) },
                  icon(it.icon || 'chevronRight'),
                  h('div', { class: 'grow' }, h('b', it.label), it.sub ? h('span', it.sub) : null),
                  it.badge || null,
                );
              }),
            ]
          : null,
      ),
    );
    if (!items.length) results.append(h('div', { class: 'empty small' }, 'Aucun résultat'));
  }
  function highlight(i) {
    sel = i;
    results.querySelectorAll('.p-item').forEach((el, j) => el.classList.toggle('sel', j === i));
  }
  function choose(i) {
    const it = items[i];
    if (!it) return;
    layer.close();
    it.run();
  }
  const search = debounce(async (q) => {
    if (q.trim().length < 2) {
      sel = 0;
      return paint([['Actions rapides', actions]]);
    }
    try {
      const r = await get(`/clinic/search?q=${encodeURIComponent(q)}`);
      sel = 0;
      paint([
        ['Patients', r.patients.map((p) => ({ label: p.fullName, sub: `${p.code} · ${p.phone}${p.age !== null ? ` · ${p.age} ans` : ''}`, icon: 'user', badge: p.hasAllergy ? h('span', { class: 'badge allergy' }, 'Allergie') : null, run: () => go(`patient/${p.id}`) }))],
        ['Rendez-vous', r.appointments.map((a) => ({ label: a.name, sub: `${fmtDate(a.date)}${a.time ? ` ${a.time}` : ''} · ${a.service || 'Service à préciser'}`, icon: 'calendar', badge: h('span', { class: `badge ${STATUS[a.status].cls}` }, STATUS[a.status].label), run: () => go('agenda', { date: a.date, view: 'jour' }) }))],
        ['Factures', r.invoices.map((i) => ({ label: `${i.number} — ${i.patientName}`, sub: money(i.total), icon: 'receipt', run: () => go('caisse', { tab: 'factures', open: i.id }) }))],
        ['Actions', actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()))],
      ]);
    } catch (e) {
      errorToast(e);
    }
  }, 180);
  inputEl.addEventListener('input', () => search(inputEl.value));
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlight(Math.min(items.length - 1, sel + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlight(Math.max(0, sel - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(sel);
    }
  });
  paint([['Actions rapides', actions]]);
  setTimeout(() => inputEl.focus(), 20);
}

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
  }
});

events.addEventListener('toast', (e) => toast(e.detail.message, e.detail.type));

boot();

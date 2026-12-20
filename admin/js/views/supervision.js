// Supervision : comptes, droits par module et par service, sessions, connexions, journal d'audit, politique, sauvegarde.
import {
  h, clear, icon, get, post, patch, put, del, store, go, setParams, modal, drawer, toast, errorToast, confirmDialog,
  field, input, select, fmtDateTime, relTime, badge, empty, avatar, download, formError, showMenu, debounce,
} from '../core.js';

const ACTION_GROUPS = [
  ['', 'Toutes les actions'],
  ['acces.', 'Gestion des accès'],
  ['securite.', 'Sécurité'],
  ['compte.', 'Comptes (mot de passe, 2FA)'],
  ['dossier.', 'Dossier médical'],
  ['consultation.', 'Consultations'],
  ['ordonnance.', 'Ordonnances'],
  ['examen.', 'Examens'],
  ['patient.', 'Fiches patients'],
  ['agenda.', 'Agenda'],
  ['caisse.', 'Caisse'],
  ['finances.', 'Finances'],
  ['demande.', 'Demandes du site'],
  ['parametres.', 'Paramètres'],
  ['supervision.', 'Supervision'],
];

const LOGIN_REASONS = {
  ok: 'Connexion réussie',
  mot_de_passe: 'Mot de passe incorrect',
  inconnu: 'Compte inconnu',
  suspendu: 'Compte suspendu',
  verrouille: 'Compte verrouillé',
  ip_bloquee: 'Poste bloqué (trop d’essais)',
  mfa_echec: 'Code de double vérification incorrect',
  en_attente: 'Compte non activé',
  etape_password: 'Mot de passe à changer',
  etape_mfa: 'En attente du code 2FA',
  etape_mfa_setup: 'Activation 2FA en cours',
};

const STATUS_BADGE = { actif: ['Actif', 'ok'], suspendu: ['Suspendu', 'danger'], en_attente: ['En attente', 'gold'] };

let supMeta = null;

export default async function supervisionView({ route }) {
  supMeta = supMeta || (await get('/supervision/meta'));
  const tab = route.params.tab || 'apercu';
  const body = h('div');
  const tabs = [
    ['apercu', 'Vue d’ensemble', 'shield'],
    ['comptes', 'Équipe & accès', 'users'],
    ['matrice', 'Matrice des accès', 'grid'],
    ['confidentialite', 'Confidentialité', 'lock'],
    ['sessions', 'Sessions actives', 'monitor'],
    ['connexions', 'Connexions', 'key'],
    ['journal', 'Journal d’audit', 'history'],
    ['politique', 'Politique de sécurité', 'settings'],
    ['sauvegarde', 'Sauvegarde', 'download'],
    ['compte', 'Mon compte & sécurité', 'user'],
  ];
  const wrap = h(
    'div',
    h('div', { class: 'page-head' },
      h('div', h('h1', 'Supervision & mon compte'), h('div', { class: 'sub' }, 'Vous décidez qui accède à quoi, vous voyez tout ce qui se passe, et vous gérez votre propre compte.')),
      h('button', { class: 'btn primary', onclick: () => openUserEditor(null) }, icon('userPlus', 'sm'), 'Nouveau compte')),
    h('div', { class: 'tabs' }, tabs.map(([k, l, ic]) => h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => go('supervision', { tab: k }) }, icon(ic, 'sm'), l))),
    body,
  );
  const views = { apercu: overview, comptes: accounts, matrice: matrix, confidentialite: async (b) => (await import('./privacy.js')).privacyPanel(b), sessions, connexions: logins, journal: auditLog, politique: policy, sauvegarde: backup, compte: myAccount };
  await (views[tab] || overview)(body, route.params);
  return wrap;
}

/** « Mon compte & sécurité », affiché dans la Supervision pour le superviseur. */
async function myAccount(body) {
  const el = await (await import('./account.js')).default({ route: { name: 'compte', params: {} } });
  el.querySelector(':scope > .page-head')?.remove();
  clear(body, el);
}

const reloadTab = (tab, extra = {}) => go('supervision', { tab, ...extra, n: Date.now() });

/* ------------------------------------------------------------------ */
/* Vue d'ensemble                                                      */
/* ------------------------------------------------------------------ */

async function overview(body) {
  const o = await get('/supervision/overview');
  const alerts = [];
  for (const u of o.locked) alerts.push(h('div', { class: 'row' }, icon('lock', 'sm'), h('span', { class: 'grow' }, h('b', u.name), ` est verrouillé jusqu’à ${fmtDateTime(u.lockedUntil)} (trop d’échecs de connexion).`), h('button', { class: 'btn xs', onclick: async () => { await act(`/supervision/users/${u.id}/unlock`, 'Compte déverrouillé.'); reloadTab('apercu'); } }, 'Déverrouiller')));
  for (const u of o.withoutMfa) alerts.push(h('div', { class: 'row' }, icon('alert', 'sm'), h('span', { class: 'grow' }, h('b', u.name), ' doit encore activer la double vérification (elle lui sera demandée à la prochaine connexion).')));
  for (const u of o.pending) alerts.push(h('div', { class: 'row' }, icon('userPlus', 'sm'), h('span', { class: 'grow' }, h('b', u.name), ' n’a pas encore de mot de passe.'), h('button', { class: 'btn xs', onclick: () => resetPassword({ id: u.id, name: u.name }) }, 'Générer un accès')));
  if (o.failedLogins24h >= 10) alerts.push(h('div', { class: 'row' }, icon('alert', 'sm'), h('span', { class: 'grow' }, `${o.failedLogins24h} tentatives de connexion échouées en 24 h.`), h('button', { class: 'btn xs', onclick: () => go('supervision', { tab: 'connexions', failures: '1' }) }, 'Examiner')));

  clear(
    body,
    h('section', { class: 'sup-hero' },
      h('div', { class: 'shield' }, icon('shieldCheck')),
      h('div', { class: 'grow' }, h('h2', 'État de la sécurité'),
        h('div', { class: 'row wrap mt' },
          h('span', { class: `integrity ${o.integrity.ok ? 'ok' : 'bad'}` }, icon(o.integrity.ok ? 'checkCircle' : 'alert', 'sm'), o.integrity.ok ? `Journal d’audit intact (${o.integrity.checked} entrées vérifiées)` : `Journal d’audit altéré ! (rupture à l’entrée ${o.integrity.brokenAt ?? '?'})`),
          h('span', { class: 'integrity ok' }, icon('lock', 'sm'), 'Données médicales chiffrées AES-256'),
          h('span', { class: 'integrity ok' }, icon('layers', 'sm'), o.database === 'postgres' ? 'Base PostgreSQL en ligne' : 'Base locale (ordinateur)'))),
      h('div', { class: 'sup-stats' },
        h('div', { class: 'stat' }, h('b', String(o.connectedUsers)), h('span', 'personnes connectées')),
        h('div', { class: 'stat' }, h('b', String(o.activeSessions)), h('span', 'sessions ouvertes')),
        h('div', { class: 'stat' }, h('b', String(o.users.actif)), h('span', 'comptes actifs')),
        h('div', { class: 'stat' }, h('b', String(o.users.suspendu)), h('span', 'comptes suspendus')),
        h('div', { class: 'stat' }, h('b', String(o.failedLogins24h)), h('span', 'échecs de connexion (24 h)')))),
    h('div', { class: 'layout-2 wide-side' },
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('alert', 'sm'), 'Points d’attention'), badge(String(alerts.length), alerts.length ? 'warn' : 'ok')),
          h('div', { class: 'panel-body stack' }, alerts.length ? alerts : h('div', { class: 'row', style: { color: 'var(--ok-text)' } }, icon('checkCircle', 'sm'), 'Rien à signaler.'))),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('history', 'sm'), 'Derniers changements d’accès'), h('button', { class: 'btn xs ghost', onclick: () => go('supervision', { tab: 'journal', action: 'acces.' }) }, 'Tout voir')),
          o.recent.length
            ? h('table', { class: 'table' }, h('tbody', o.recent.map((r) => h('tr', h('td', { class: 'nowrap small muted' }, relTime(r.at)), h('td', h('b', r.user_name)), h('td', r.summary)))))
            : empty('Aucun changement récent', null, 'history'))),
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('zap', 'sm'), 'Actions rapides')),
          h('div', { class: 'panel-body stack tight' },
            h('button', { class: 'btn block', onclick: () => openUserEditor(null) }, icon('userPlus', 'sm'), 'Créer un compte'),
            h('button', { class: 'btn block', onclick: () => go('supervision', { tab: 'sessions' }) }, icon('monitor', 'sm'), 'Voir qui est connecté'),
            h('button', { class: 'btn block', onclick: () => go('supervision', { tab: 'matrice' }) }, icon('grid', 'sm'), 'Qui a accès à quoi ?'),
            h('button', { class: 'btn block danger', onclick: revokeAll }, icon('power', 'sm'), 'Déconnecter tout le monde'))),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('settings', 'sm'), 'Politique en vigueur')),
          h('dl', { class: 'panel-body kv', style: { margin: '0', 'grid-template-columns': '1fr auto' } },
            h('dt', 'Déconnexion après inactivité'), h('dd', `${o.policy.idleMinutes} min`),
            h('dt', 'Durée maximale d’une session'), h('dd', `${o.policy.sessionHours} h`),
            h('dt', 'Verrouillage après'), h('dd', `${o.policy.maxFailedAttempts} échecs`),
            h('dt', 'Durée du verrouillage'), h('dd', `${o.policy.lockMinutes} min`),
            h('dt', 'Double vérification obligatoire'), h('dd', o.policy.mfaRoles.map((r) => supMeta.roles.find((x) => x.key === r)?.label || r).join(', '))),
          h('div', { class: 'panel-foot' }, h('button', { class: 'btn sm', onclick: () => go('supervision', { tab: 'politique' }) }, 'Modifier'))))),
  );
}

async function act(url, message, body = {}) {
  try {
    const r = await post(url, body);
    if (message) toast(message);
    return r;
  } catch (e) {
    errorToast(e);
    return null;
  }
}

async function revokeAll() {
  const ok = await confirmDialog({ title: 'Déconnecter tout le monde', message: 'Toutes les sessions ouvertes (sauf la vôtre) seront fermées immédiatement. Chacun devra se reconnecter. À utiliser en cas de doute sur la sécurité.', confirmLabel: 'Déconnecter tout le monde', danger: true });
  if (!ok) return;
  const r = await act('/supervision/sessions/revoke-all', null);
  if (r) {
    toast(`${r.closed} session(s) fermée(s).`);
    reloadTab('sessions');
  }
}

/* ------------------------------------------------------------------ */
/* Équipe & accès                                                      */
/* ------------------------------------------------------------------ */

function accessDots(u) {
  return h('div', { class: 'access-dots', title: supMeta.modules.map((m) => `${m.label} : ${u.role === 'superviseur' ? 'écriture' : u.permissions[m.key]}`).join('\n') },
    supMeta.modules.map((m) => {
      const lv = u.role === 'superviseur' ? 'ecriture' : u.permissions[m.key];
      return h('i', { class: lv === 'ecriture' ? 'l2' : lv === 'lecture' ? 'l1' : '' });
    }));
}

function servicesLabel(u) {
  if (!u.services || u.services.includes('*')) return h('span', { class: 'muted' }, 'Tous les services');
  return h('span', { title: u.services.join(', ') }, u.services.length <= 2 ? u.services.join(', ') : `${u.services.slice(0, 2).join(', ')} +${u.services.length - 2}`);
}

async function accounts(body) {
  const { items } = await get('/supervision/users');
  const meId = store.me.user.id;
  let filter = '';
  const tbody = h('tbody');
  function paint() {
    const q = filter.toLowerCase();
    clear(tbody, items.filter((u) => !q || `${u.name} ${u.email} ${u.roleLabel} ${u.title}`.toLowerCase().includes(q)).map((u) => {
      const sw = h('button', { class: `switch ${u.status === 'actif' ? 'on' : ''}`, role: 'switch', 'aria-checked': u.status === 'actif' ? 'true' : 'false', title: u.status === 'actif' ? 'Suspendre l’accès' : 'Activer l’accès', disabled: u.id === meId });
      sw.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStatus(u);
      });
      const more = h('button', { class: 'icon-btn', 'aria-label': 'Actions' }, icon('chevronDown', 'sm'));
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        userMenu(more, u);
      });
      return h('tr', { class: `click ${u.status === 'suspendu' ? 'dim' : ''}`, onclick: () => openUserEditor(u.id) },
        h('td', h('div', { class: 'row' }, avatar(u.name, u.color || (u.role === 'superviseur' ? '#8a6411' : null)), h('div', h('div', { class: 'cell-main' }, u.name, u.id === meId ? h('span', { class: 'badge gold', style: { 'margin-left': '6px' } }, 'vous') : null), h('div', { class: 'cell-sub' }, u.email)))),
        h('td', h('div', u.roleLabel), h('div', { class: 'cell-sub' }, u.title)),
        h('td', accessDots(u)),
        h('td', { class: 'small' }, servicesLabel(u)),
        h('td', h('div', { class: 'row', style: { gap: '8px' } }, sw, badge(...STATUS_BADGE[u.status])), u.lockedUntil ? h('div', { class: 'tiny', style: { color: 'var(--danger)' } }, 'Verrouillé') : null),
        h('td', u.mfaEnabled ? badge('2FA', 'ok') : h('span', { class: 'faint small' }, '—')),
        h('td', { class: 'nowrap small' }, u.activeSessions ? h('span', { class: 'badge teal dot' }, `En ligne (${u.activeSessions})`) : h('span', { class: 'muted' }, u.lastLoginAt ? relTime(u.lastLoginAt) : 'jamais connecté')),
        h('td', { class: 'actions' }, more));
    }));
  }
  const search = h('input', { class: 'input sm', placeholder: 'Filtrer les comptes…', style: { width: '260px' } });
  search.addEventListener('input', () => { filter = search.value; paint(); });
  paint();
  clear(
    body,
    h('div', { class: 'row wrap mb' }, search, h('span', { class: 'grow' }),
      h('span', { class: 'small muted row', style: { gap: '12px' } }, h('span', { class: 'row', style: { gap: '4px' } }, h('span', { class: 'access-dots' }, h('i', { class: 'l2' })), 'écriture'), h('span', { class: 'row', style: { gap: '4px' } }, h('span', { class: 'access-dots' }, h('i', { class: 'l1' })), 'lecture'), h('span', { class: 'row', style: { gap: '4px' } }, h('span', { class: 'access-dots' }, h('i')), 'aucun'))),
    h('section', { class: 'panel' }, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', h('tr', h('th', 'Personne'), h('th', 'Profil'), h('th', { title: supMeta.modules.map((m) => m.label).join(' · ') }, 'Modules'), h('th', 'Services'), h('th', 'Accès'), h('th', 'Sécurité'), h('th', 'Activité'), h('th', ''))),
      tbody))),
  );
}

async function toggleStatus(u) {
  if (u.status === 'actif') {
    const reason = await confirmDialog({ title: `Suspendre l’accès de ${u.name}`, message: 'La personne est déconnectée immédiatement de tous ses appareils et ne peut plus se connecter. Ses données et son historique sont conservés.', confirmLabel: 'Suspendre', danger: true, input: { label: 'Motif (visible dans le journal)', placeholder: 'Ex. : congé, départ, incident…' } });
    if (reason === null) return;
    if (await act(`/supervision/users/${u.id}/suspend`, `Accès de ${u.name} suspendu.`, { reason })) reloadTab('comptes');
  } else {
    if (u.status === 'en_attente') return resetPassword(u);
    if (await act(`/supervision/users/${u.id}/activate`, `Accès de ${u.name} réactivé.`)) reloadTab('comptes');
  }
}

function userMenu(anchor, u) {
  const isMe = u.id === store.me.user.id;
  showMenu(anchor, [
    { label: 'Modifier les accès', icon: 'edit', onClick: () => openUserEditor(u.id) },
    !isMe && { label: 'Générer un mot de passe temporaire', icon: 'key', onClick: () => resetPassword(u) },
    !isMe && u.mfaEnabled && { label: 'Réinitialiser la double vérification', icon: 'smartphone', onClick: () => resetMfa(u) },
    u.lockedUntil && { label: 'Déverrouiller', icon: 'unlock', onClick: async () => { if (await act(`/supervision/users/${u.id}/unlock`, 'Compte déverrouillé.')) reloadTab('comptes'); } },
    { label: 'Fermer toutes ses sessions', icon: 'power', onClick: () => revokeUser(u) },
    { label: 'Voir son activité', icon: 'history', onClick: () => go('supervision', { tab: 'journal', user: u.id }) },
    '-',
    !isMe && (u.status === 'actif'
      ? { label: 'Suspendre l’accès', icon: 'ban', danger: true, onClick: () => toggleStatus(u) }
      : { label: 'Réactiver l’accès', icon: 'check', onClick: () => toggleStatus(u) }),
  ].filter(Boolean));
}

async function revokeUser(u) {
  const ok = await confirmDialog({ title: `Fermer les sessions de ${u.name}`, message: 'La personne sera déconnectée de tous ses appareils. Elle pourra se reconnecter normalement.', confirmLabel: 'Fermer les sessions' });
  if (!ok) return;
  const r = await act(`/supervision/users/${u.id}/revoke-sessions`, null);
  if (r) {
    toast(`${r.closed} session(s) fermée(s).`);
    reloadTab(parseTab());
  }
}

function parseTab() {
  return (new URLSearchParams(location.hash.split('?')[1] || '').get('tab')) || 'comptes';
}

async function resetPassword(u) {
  const ok = await confirmDialog({ title: `Nouvel accès pour ${u.name}`, message: 'Un mot de passe temporaire va être généré. L’ancien ne fonctionnera plus et ses sessions seront fermées. La personne devra choisir son propre mot de passe à la première connexion.', confirmLabel: 'Générer' });
  if (!ok) return;
  const r = await act(`/supervision/users/${u.id}/reset-password`, null);
  if (r) showTemporaryPassword(r.user, r.temporaryPassword);
}

async function resetMfa(u) {
  const ok = await confirmDialog({ title: `Réinitialiser la double vérification de ${u.name}`, message: 'À utiliser si la personne a perdu son téléphone. Elle devra reconfigurer Google Authenticator à sa prochaine connexion.', confirmLabel: 'Réinitialiser', danger: true });
  if (!ok) return;
  if (await act(`/supervision/users/${u.id}/reset-mfa`, 'Double vérification réinitialisée.')) reloadTab(parseTab());
}

function showTemporaryPassword(user, pwd) {
  const copy = h('button', { class: 'btn sm', onclick: async () => { try { await navigator.clipboard.writeText(pwd); toast('Copié.'); } catch { toast('Copie impossible : sélectionnez le texte.', 'err'); } } }, icon('file', 'sm'), 'Copier');
  modal({
    title: 'Mot de passe temporaire',
    dismissable: false,
    body: h('div', { class: 'stack' },
      h('p', { style: { margin: '0' } }, `Transmettez ces informations à `, h('b', user.name), ' de vive voix ou en main propre (évitez les messages écrits).'),
      h('div', { class: 'kv' }, h('dt', 'Adresse'), h('dd', h('span', { class: 'mono' }, `${location.origin}/admin`)), h('dt', 'E-mail'), h('dd', h('span', { class: 'mono' }, user.email)), h('dt', 'Mot de passe'), h('dd', h('span', { class: 'secret-key', style: { display: 'inline-block', 'font-size': '16px' } }, pwd))),
      h('div', { class: 'form-note gold' }, icon('info', 'sm'), ' Ce mot de passe ne sera plus jamais affiché. Il devra être changé dès la première connexion.'),
      h('div', copy)),
    actions: [{ label: 'C’est noté', cls: 'primary', onClick: () => { reloadTab(parseTab()); return true; } }],
  });
}

/* ------------------------------------------------------------------ */
/* Éditeur de compte                                                   */
/* ------------------------------------------------------------------ */

async function openUserEditor(id) {
  let detail = null;
  if (id) {
    try {
      detail = await get(`/supervision/users/${id}`);
    } catch (e) {
      return errorToast(e);
    }
  }
  const u = detail ? detail.user : { role: 'medecin', permissions: { ...supMeta.roles.find((r) => r.key === 'medecin').permissions }, services: ['*'], isPractitioner: true, status: 'actif', color: '' };
  const isMe = id === store.me.user.id;
  const err = formError();
  const state = { role: u.role, permissions: { ...u.permissions }, services: [...(u.services || ['*'])] };

  const name = input({ value: u.name || '', placeholder: 'Ex. : Dr Awa Ndiaye' });
  const email = input({ type: 'email', value: u.email || '', placeholder: 'prenom.nom@pms.com' });
  const title = input({ value: u.title || '', placeholder: 'Ex. : Pédiatre' });
  const phone = input({ type: 'tel', value: u.phone || '' });
  const practitioner = h('input', { type: 'checkbox', checked: u.isPractitioner });
  const color = h('input', { type: 'color', value: u.color || '#1f5286', class: 'input', style: { padding: '2px', width: '56px' } });

  const roleSel = select(supMeta.roles.map((r) => ({ value: r.key, label: r.label })), state.role, { disabled: isMe });
  const roleDesc = h('div', { class: 'hint' });
  const matrixEl = h('tbody');
  const servicesEl = h('div', { class: 'chips' });
  const allServices = h('input', { type: 'checkbox', checked: state.services.includes('*') });

  function paintRole() {
    const r = supMeta.roles.find((x) => x.key === state.role);
    roleDesc.textContent = r ? r.description : '';
  }
  function paintMatrix() {
    const locked = state.role === 'superviseur';
    clear(matrixEl, supMeta.modules.map((m) => {
      const cur = locked ? 'ecriture' : state.permissions[m.key] || 'aucun';
      return h('tr',
        h('td', { class: 'mod' }, h('b', m.label), h('span', m.hint)),
        h('td', { class: 'right' }, h('div', { class: `lvl ${locked ? 'disabled' : ''}`, role: 'radiogroup', 'aria-label': m.label },
          [['aucun', 'Aucun', 'l0'], ['lecture', 'Lecture', 'l1'], ['ecriture', 'Écriture', 'l2']].map(([v, l, c]) =>
            h('button', { type: 'button', class: `${c} ${cur === v ? 'on' : ''}`, role: 'radio', 'aria-checked': cur === v ? 'true' : 'false', onclick: () => { state.permissions[m.key] = v; paintMatrix(); } }, l)))));
    }));
  }
  function paintServices() {
    const all = state.services.includes('*');
    allServices.checked = all;
    servicesEl.classList.toggle('hidden', all);
    clear(servicesEl, supMeta.services.map((s) => h('span', { class: `chip ${state.services.includes(s) ? 'on' : ''}`, role: 'checkbox', 'aria-checked': state.services.includes(s) ? 'true' : 'false', tabindex: '0', onclick: () => {
      state.services = state.services.filter((x) => x !== '*');
      state.services = state.services.includes(s) ? state.services.filter((x) => x !== s) : [...state.services, s];
      if (!state.services.length) state.services = ['*'];
      paintServices();
    } }, s)));
  }
  roleSel.addEventListener('change', () => {
    state.role = roleSel.value;
    const preset = supMeta.roles.find((r) => r.key === state.role);
    state.permissions = { ...preset.permissions };
    practitioner.checked = preset.practitioner;
    paintRole();
    paintMatrix();
  });
  allServices.addEventListener('change', () => {
    state.services = allServices.checked ? ['*'] : [];
    if (!allServices.checked) state.services = [];
    servicesEl.classList.toggle('hidden', allServices.checked);
    paintServices();
    if (!allServices.checked) servicesEl.classList.remove('hidden');
  });
  paintRole();
  paintMatrix();
  paintServices();

  const securityBlock = detail
    ? h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('shield', 'sm'), 'Sécurité du compte')),
        h('div', { class: 'panel-body stack' },
          h('div', { class: 'row wrap' }, badge(...STATUS_BADGE[u.status]), u.mfaEnabled ? badge('Double vérification active', 'ok') : badge('Sans double vérification', ''), u.mustChangePassword ? badge('Mot de passe à changer', 'gold') : null, u.lockedUntil ? badge(`Verrouillé jusqu’à ${fmtDateTime(u.lockedUntil)}`, 'danger') : null),
          u.status === 'suspendu' ? h('div', { class: 'form-error' }, `Suspendu par ${u.suspendedBy} le ${fmtDateTime(u.suspendedAt)}${u.suspendedReason ? ` — ${u.suspendedReason}` : ''}`) : null,
          h('div', { class: 'small muted' }, `Dernière connexion : ${u.lastLoginAt ? `${fmtDateTime(u.lastLoginAt)} (${u.lastLoginIp})` : 'jamais'} · Mot de passe changé : ${u.passwordChangedAt ? fmtDateTime(u.passwordChangedAt) : 'jamais'}`),
          !isMe ? h('div', { class: 'row wrap' },
            h('button', { class: 'btn sm', onclick: () => resetPassword(u) }, icon('key', 'sm'), 'Mot de passe temporaire'),
            u.mfaEnabled ? h('button', { class: 'btn sm', onclick: () => resetMfa(u) }, icon('smartphone', 'sm'), 'Réinitialiser la 2FA') : null,
            u.lockedUntil ? h('button', { class: 'btn sm', onclick: async () => { if (await act(`/supervision/users/${u.id}/unlock`, 'Déverrouillé.')) { layer.close(); openUserEditor(u.id); } } }, icon('unlock', 'sm'), 'Déverrouiller') : null,
            h('button', { class: 'btn sm', onclick: () => revokeUser(u) }, icon('power', 'sm'), 'Fermer ses sessions'),
            u.status === 'actif' ? h('button', { class: 'btn sm danger', onclick: () => { layer.close(); toggleStatus(u); } }, icon('ban', 'sm'), 'Suspendre') : h('button', { class: 'btn sm ok', onclick: () => { layer.close(); toggleStatus(u); } }, icon('check', 'sm'), u.status === 'en_attente' ? 'Activer (générer un accès)' : 'Réactiver'))
            : h('div', { class: 'small muted' }, 'Pour votre propre compte, utilisez « Mon compte & sécurité ».')))
    : null;

  const activityBlock = detail
    ? h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('history', 'sm'), 'Activité récente'), h('button', { class: 'btn xs ghost', onclick: () => { layer.close(); go('supervision', { tab: 'journal', user: u.id }); } }, 'Journal complet')),
        detail.sessions.filter((s) => s.active).length ? h('div', { class: 'panel-body stack tight', style: { 'border-bottom': '1px solid var(--line)' } }, detail.sessions.filter((s) => s.active).map((s) => h('div', { class: 'row small' }, icon('monitor', 'sm'), h('span', { class: 'grow' }, `${s.device} · ${s.ip}`), h('span', { class: 'muted' }, `actif ${relTime(s.lastSeenAt)}`)))) : null,
        detail.activity.length
          ? h('table', { class: 'table' }, h('tbody', detail.activity.slice(0, 15).map((a) => h('tr', h('td', { class: 'nowrap small muted' }, relTime(a.at)), h('td', { class: 'small' }, a.summary)))))
          : h('div', { class: 'panel-body small muted' }, 'Aucune activité enregistrée.'))
    : null;

  const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), detail ? 'Enregistrer les accès' : 'Créer le compte');
  const layer = drawer({
    title: detail ? u.name : 'Nouveau compte',
    subtitle: detail ? `${u.email} · ${u.roleLabel}` : 'Un mot de passe temporaire sera généré',
    wide: true,
    body: h('div', { class: 'stack gap-l' },
      err.el,
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('user', 'sm'), 'Identité')),
        h('div', { class: 'panel-body grid-2' }, field('Nom affiché', name, { required: true }), field('E-mail de connexion', email, { required: true }), field('Fonction', title), field('Téléphone', phone),
          h('label', { class: 'check' }, practitioner, 'Praticien (apparaît dans l’agenda)'), h('div', { class: 'row' }, color, h('span', { class: 'small muted' }, 'Couleur dans l’agenda')))),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('key', 'sm'), 'Profil et droits par module')),
        h('div', { class: 'panel-body stack' },
          field('Profil de départ', roleSel, { hint: isMe ? 'Vous ne pouvez pas modifier votre propre profil.' : 'Choisir un profil applique ses droits par défaut ; vous pouvez ensuite les ajuster module par module.' }),
          roleDesc,
          h('table', { class: 'perm-matrix' }, h('thead', h('tr', h('th', 'Module'), h('th', { class: 'right' }, 'Niveau d’accès'))), matrixEl),
          state.role === 'superviseur' ? h('div', { class: 'form-note gold' }, 'Le superviseur a tous les droits, y compris la supervision des accès.') : null)),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('stethoscope', 'sm'), 'Services médicaux accessibles')),
        h('div', { class: 'panel-body stack' },
          h('label', { class: 'check' }, allServices, 'Tous les services'),
          servicesEl,
          h('div', { class: 'hint' }, 'Limite l’agenda, les consultations, ordonnances et examens visibles aux services choisis (ex. : une sage-femme limitée à Gynécologie et Consultation prénatale).'))),
      securityBlock,
      activityBlock),
    foot: [h('button', { class: 'btn', onclick: () => layer.close() }, 'Fermer'), save],
  });

  save.addEventListener('click', async () => {
    err.hide();
    save.disabled = true;
    const payload = {
      name: name.value,
      email: email.value,
      title: title.value,
      phone: phone.value,
      isPractitioner: practitioner.checked,
      color: color.value,
      services: state.services,
      permissions: state.permissions,
      ...(isMe ? {} : { role: state.role }),
    };
    try {
      if (detail) {
        await patch(`/supervision/users/${u.id}`, payload);
        toast('Accès mis à jour. Ils s’appliquent immédiatement.');
        layer.close();
        reloadTab(parseTab());
      } else {
        const r = await post('/supervision/users', payload);
        layer.close();
        showTemporaryPassword(r.user, r.temporaryPassword);
      }
    } catch (e) {
      err.show(e.message);
      layer.el.querySelector('.drawer-body').scrollTo(0, 0);
    } finally {
      save.disabled = false;
    }
  });
}

/* ------------------------------------------------------------------ */
/* Matrice des accès                                                   */
/* ------------------------------------------------------------------ */

async function matrix(body) {
  const { items } = await get('/supervision/users');
  const cell = (lv) => h('td', { class: 'center' }, lv === 'ecriture' ? h('span', { class: 'badge ok' }, 'Écriture') : lv === 'lecture' ? h('span', { class: 'badge info' }, 'Lecture') : h('span', { class: 'faint' }, '—'));
  clear(
    body,
    h('p', { class: 'muted small', style: { margin: '0 0 12px' } }, 'Vue d’ensemble de qui peut consulter ou modifier chaque module. Cliquez sur une personne pour ajuster ses droits.'),
    h('section', { class: 'panel' }, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', h('tr', h('th', 'Personne'), supMeta.modules.map((m) => h('th', { class: 'center', title: m.hint }, m.label)), h('th', 'Services'), h('th', 'Supervision'))),
      h('tbody', items.map((u) => h('tr', { class: `click ${u.status !== 'actif' ? 'dim' : ''}`, onclick: () => openUserEditor(u.id) },
        h('td', h('div', { class: 'cell-main' }, u.name), h('div', { class: 'cell-sub' }, `${u.roleLabel}${u.status !== 'actif' ? ` · ${STATUS_BADGE[u.status][0]}` : ''}`)),
        supMeta.modules.map((m) => cell(u.role === 'superviseur' ? 'ecriture' : u.permissions[m.key])),
        h('td', { class: 'small' }, servicesLabel(u)),
        h('td', { class: 'center' }, u.role === 'superviseur' ? badge('Oui', 'gold') : h('span', { class: 'faint' }, '—')))))))),
  );
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

async function sessions(body, params) {
  const ended = params.ended === '1';
  const r = await get(`/supervision/sessions${ended ? '?ended=1' : ''}`);
  const STAGE = { active: 'Connecté', password: 'Change son mot de passe', mfa: 'Saisit son code 2FA', mfa_setup: 'Configure la 2FA' };
  clear(
    body,
    h('div', { class: 'row wrap mb' },
      h('div', { class: 'seg' }, h('button', { class: ended ? '' : 'on', onclick: () => go('supervision', { tab: 'sessions' }) }, 'Sessions ouvertes'), h('button', { class: ended ? 'on' : '', onclick: () => go('supervision', { tab: 'sessions', ended: '1' }) }, 'Historique 7 jours')),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn danger', onclick: revokeAll }, icon('power', 'sm'), 'Déconnecter tout le monde')),
    h('section', { class: 'panel' }, r.items.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Personne'), h('th', 'Appareil'), h('th', 'Adresse IP'), h('th', 'Ouverte'), h('th', 'Dernière activité'), h('th', 'État'), h('th', ''))),
          h('tbody', r.items.map((s) => {
            const mine = s.id === r.currentId;
            const state = s.revokedAt ? badge(`Fermée${s.revokedReason ? ` · ${s.revokedReason}` : ''}`, '') : !s.active ? badge('Expirée', '') : s.stage !== 'active' ? badge(STAGE[s.stage] || s.stage, 'gold') : s.idle ? badge('Inactive', 'warn') : badge('Active', 'ok');
            return h('tr', { class: s.revokedAt ? 'dim' : '' },
              h('td', h('div', { class: 'cell-main' }, s.userName, mine ? h('span', { class: 'badge gold', style: { 'margin-left': '6px' } }, 'cette session') : null), h('div', { class: 'cell-sub' }, s.roleLabel)),
              h('td', h('span', { class: 'row', style: { gap: '6px' } }, icon(/iPhone|Android/.test(s.device) ? 'smartphone' : 'monitor', 'sm'), s.device)),
              h('td', { class: 'mono small' }, s.ip || '—'),
              h('td', { class: 'nowrap small' }, fmtDateTime(s.createdAt)),
              h('td', { class: 'nowrap small' }, relTime(s.lastSeenAt)),
              h('td', state, s.revokedBy ? h('div', { class: 'tiny muted' }, `par ${s.revokedBy}`) : null),
              h('td', { class: 'actions' }, !s.revokedAt && !mine ? h('button', { class: 'btn xs danger', onclick: async () => {
                if (!(await confirmDialog({ title: 'Fermer cette session', message: `${s.userName} sera déconnecté(e) de ${s.device} immédiatement.`, confirmLabel: 'Fermer la session', danger: true }))) return;
                try { await del(`/supervision/sessions/${s.id}`); toast('Session fermée.'); reloadTab('sessions', ended ? { ended: '1' } : {}); } catch (e) { errorToast(e); }
              } }, icon('power', 'sm'), 'Fermer') : null));
          }))))
      : empty('Aucune session', null, 'monitor')),
  );
}

/* ------------------------------------------------------------------ */
/* Connexions                                                          */
/* ------------------------------------------------------------------ */

async function logins(body, params) {
  const failures = params.failures === '1';
  const r = await get(`/supervision/logins?limit=300${failures ? '&failures=1' : ''}`);
  clear(
    body,
    h('div', { class: 'row mb' }, h('div', { class: 'seg' }, h('button', { class: failures ? '' : 'on', onclick: () => go('supervision', { tab: 'connexions' }) }, 'Toutes'), h('button', { class: failures ? 'on' : '', onclick: () => go('supervision', { tab: 'connexions', failures: '1' }) }, 'Échecs uniquement'))),
    h('section', { class: 'panel' }, r.items.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Date'), h('th', 'Compte'), h('th', 'Résultat'), h('th', 'Appareil'), h('th', 'Adresse IP'))),
          h('tbody', r.items.map((l) => h('tr',
            h('td', { class: 'nowrap small' }, fmtDateTime(l.at)),
            h('td', h('div', { class: 'cell-main' }, l.name || l.email), l.name ? h('div', { class: 'cell-sub' }, l.email) : null),
            h('td', badge(LOGIN_REASONS[l.reason] || l.reason, l.success ? (l.reason === 'ok' ? 'ok' : 'gold') : 'danger')),
            h('td', { class: 'small' }, l.device),
            h('td', { class: 'mono small' }, l.ip))))))
      : empty('Aucune connexion enregistrée', null, 'key')),
  );
}

/* ------------------------------------------------------------------ */
/* Journal d'audit                                                     */
/* ------------------------------------------------------------------ */

async function auditLog(body, params) {
  const { items: users } = await get('/supervision/users');
  const f = { user: params.user || '', action: params.action || '', q: params.q || '', from: params.from || '', to: params.to || '' };
  const userSel = select([{ value: '', label: 'Toutes les personnes' }, ...users.map((u) => ({ value: u.id, label: u.name }))], f.user);
  const actionSel = select(ACTION_GROUPS.map(([value, label]) => ({ value, label })), f.action);
  const qIn = input({ placeholder: 'Rechercher dans le détail…', value: f.q });
  const fromIn = input({ type: 'date', value: f.from });
  const toIn = input({ type: 'date', value: f.to });
  [userSel, actionSel, qIn, fromIn, toIn].forEach((el) => el.classList.add('sm'));
  const apply = () => go('supervision', { tab: 'journal', user: userSel.value, action: actionSel.value, q: qIn.value, from: fromIn.value, to: toIn.value });
  [userSel, actionSel, fromIn, toIn].forEach((el) => el.addEventListener('change', apply));
  qIn.addEventListener('change', apply);
  const tbody = h('tbody');
  const more = h('button', { class: 'btn sm' }, 'Charger plus');
  const integrity = h('span');
  let last = null;

  async function load() {
    const q = new URLSearchParams({ ...f, limit: 100, ...(last ? { before: last } : {}) });
    const r = await get(`/supervision/audit?${q}`);
    for (const a of r.items) {
      tbody.append(h('tr', { class: 'audit-row' },
        h('td', { class: 'mono small muted' }, `#${a.seq}`),
        h('td', { class: 'nowrap small' }, fmtDateTime(a.at)),
        h('td', h('div', { class: 'cell-main' }, a.user_name), h('div', { class: 'cell-sub' }, a.user_role)),
        h('td', h('span', { class: 'act' }, a.action)),
        h('td', a.summary),
        h('td', { class: 'mono small muted' }, a.ip || '')));
      last = a.seq;
    }
    if (!tbody.children.length) tbody.append(h('tr', h('td', { colspan: 6 }, empty('Aucune entrée', 'Modifiez les filtres.', 'history'))));
    more.classList.toggle('hidden', r.items.length < 100);
  }
  more.addEventListener('click', () => load().catch(errorToast));

  const verifyBtn = h('button', { class: 'btn sm', onclick: async () => {
    verifyBtn.disabled = true;
    try {
      const v = await get('/supervision/audit/verify');
      clear(integrity, v.ok ? badge(`Intégrité vérifiée : ${v.checked} entrées, aucune altération`, 'ok') : badge(`ALTÉRATION détectée à l’entrée #${v.brokenAt ?? '?'}${v.reason ? ` — ${v.reason}` : ''}`, 'danger'));
    } catch (e) { errorToast(e); } finally { verifyBtn.disabled = false; }
  } }, icon('shieldCheck', 'sm'), 'Vérifier l’intégrité');

  clear(
    body,
    h('div', { class: 'grid-4 mb', style: { 'grid-template-columns': '1.2fr 1.2fr 1.6fr 0.8fr 0.8fr' } }, userSel, actionSel, qIn, fromIn, toIn),
    h('div', { class: 'row wrap mb' }, verifyBtn, integrity, h('span', { class: 'grow' }), h('button', { class: 'btn sm', onclick: () => download(`/supervision/audit/export.csv?${new URLSearchParams(f)}`) }, icon('download', 'sm'), 'Exporter (CSV)')),
    h('section', { class: 'panel' }, h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', h('tr', h('th', 'N°'), h('th', 'Date'), h('th', 'Personne'), h('th', 'Action'), h('th', 'Détail'), h('th', 'IP'))), tbody)), h('div', { class: 'panel-foot center' }, more)),
    h('p', { class: 'small muted mt' }, icon('lock', 'sm'), ' Chaque entrée est chaînée à la précédente par une empreinte SHA-256 : toute modification ou suppression a posteriori est détectée par la vérification d’intégrité.'),
  );
  await load();
  void debounce;
  void setParams;
}

/* ------------------------------------------------------------------ */
/* Politique de sécurité                                               */
/* ------------------------------------------------------------------ */

async function policy(body) {
  const pol = await get('/supervision/policy');
  const err = formError();
  const f = {
    idleMinutes: input({ type: 'number', min: 5, max: 480, value: pol.idleMinutes }),
    sessionHours: input({ type: 'number', min: 1, max: 24, value: pol.sessionHours }),
    maxFailedAttempts: input({ type: 'number', min: 3, max: 20, value: pol.maxFailedAttempts }),
    lockMinutes: input({ type: 'number', min: 1, max: 1440, value: pol.lockMinutes }),
    ipFailLimit: input({ type: 'number', min: 10, max: 500, value: pol.ipFailLimit }),
  };
  const roles = supMeta.roles.map((r) => {
    const cb = h('input', { type: 'checkbox', checked: pol.mfaRoles.includes(r.key), disabled: r.key === 'superviseur', value: r.key });
    return h('label', { class: 'check' }, cb, r.label);
  });
  const save = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Enregistrer la politique');
  save.addEventListener('click', async () => {
    err.hide();
    try {
      await put('/supervision/policy', {
        ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, Number(el.value)])),
        mfaRoles: roles.map((l) => l.querySelector('input')).filter((cb) => cb.checked).map((cb) => cb.value),
      });
      toast('Politique de sécurité enregistrée.');
      reloadTab('politique');
    } catch (e) {
      err.show(e.message);
    }
  });
  clear(
    body,
    h('div', { class: 'layout-split' },
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('clock', 'sm'), 'Sessions')),
        h('div', { class: 'panel-body stack' }, err.el,
          field('Déconnexion automatique après inactivité (minutes)', f.idleMinutes, { hint: 'Protège un poste laissé ouvert à l’accueil. Recommandé : 30 à 60 min.' }),
          field('Durée maximale d’une session (heures)', f.sessionHours, { hint: 'Au-delà, reconnexion obligatoire même en cas d’activité.' }))),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('lock', 'sm'), 'Protection contre les intrusions')),
        h('div', { class: 'panel-body stack' },
          field('Verrouillage du compte après (échecs)', f.maxFailedAttempts),
          field('Durée du verrouillage (minutes)', f.lockMinutes),
          field('Blocage d’un poste après (échecs en 15 min, tous comptes)', f.ipFailLimit))),
      h('section', { class: 'panel span-all' }, h('div', { class: 'panel-head' }, h('h3', icon('smartphone', 'sm'), 'Double vérification obligatoire pour')),
        h('div', { class: 'panel-body' }, h('div', { class: 'grid-3' }, roles), h('div', { class: 'hint mt' }, 'Les personnes concernées devront configurer Google Authenticator à leur prochaine connexion.')),
        h('div', { class: 'panel-foot row', style: { 'justify-content': 'flex-end' } }, save))),
  );
}

/* ------------------------------------------------------------------ */
/* Sauvegarde                                                          */
/* ------------------------------------------------------------------ */

async function backup(body) {
  const dbInfo = await get('/supervision/database');
  clear(
    body,
    h('section', { class: 'panel mb' }, h('div', { class: 'panel-head' }, h('h3', icon('database', 'sm'), 'Base de données')),
      h('div', { class: 'panel-body stack' },
        h('div', { class: `form-note ${dbInfo.durable ? '' : 'gold'}` }, icon(dbInfo.durable ? 'shieldCheck' : 'alert', 'sm'), ' ', dbInfo.where,
          dbInfo.durable ? ' · tout ce qui est saisi est enregistré immédiatement et retrouvé à la prochaine connexion.' : ''),
        h('div', { class: 'small muted' }, dbInfo.lastBackupAt ? `Dernière sauvegarde téléchargée : ${fmtDateTime(dbInfo.lastBackupAt)}` : 'Aucune sauvegarde téléchargée pour l’instant.'),
        h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', h('tr', h('th', 'Table'), h('th', { class: 'right' }, 'Lignes'), h('th', ''))),
          h('tbody', dbInfo.tables.map((t) => h('tr',
            h('td', h('div', { class: 'cell-main' }, t.label), h('div', { class: 'cell-sub mono' }, t.name)),
            h('td', { class: 'right num' }, String(t.count)),
            h('td', { class: 'actions' }, h('button', { class: 'btn xs', onclick: () => { download(`/supervision/export/${t.name}.csv`); toast('Export lancé (fichier lisible dans Excel).'); } }, icon('download', 'sm'), 'Excel'))))))))),
    h('div', { class: 'layout-split' },
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('download', 'sm'), 'Sauvegarde complète')),
        h('div', { class: 'panel-body stack' },
          h('p', { style: { margin: '0' } }, 'Télécharge l’ensemble des données de l’espace clinique (patients, rendez-vous, consultations, factures, dépenses, paramètres, journal d’audit) dans un fichier JSON.'),
          h('div', { class: 'form-note gold' }, icon('lock', 'sm'), ' Les données médicales restent chiffrées dans le fichier. Sans la clé de chiffrement (DATA_ENCRYPTION_KEY), elles sont illisibles : conservez la clé séparément, en lieu sûr.'),
          h('div', h('button', { class: 'btn primary', onclick: () => { download('/supervision/backup'); toast('Téléchargement lancé. L’opération est tracée.'); } }, icon('download', 'sm'), 'Télécharger la sauvegarde')))),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('shield', 'sm'), 'Bonnes pratiques')),
        h('div', { class: 'panel-body stack tight small' },
          h('div', '• La base en ligne (Neon) conserve automatiquement l’historique et permet une restauration à un instant donné.'),
          h('div', '• Faites une sauvegarde manuelle au moins une fois par mois, stockée sur un support chiffré.'),
          h('div', '• Ne partagez jamais la clé de chiffrement par message ou e-mail.'),
          h('div', '• Suspendez immédiatement l’accès d’une personne qui quitte la clinique.'),
          h('div', '• Vérifiez régulièrement l’intégrité du journal d’audit.')))),
  );
}

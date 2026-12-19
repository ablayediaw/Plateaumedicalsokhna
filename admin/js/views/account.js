// Mon compte : profil, mot de passe, double vérification, appareils connectés.
import { h, clear, icon, get, post, del, store, go, modal, toast, errorToast, confirmDialog, field, input, fmtDateTime, relTime, badge, formError, avatar } from '../core.js';

function strengthMeter(inp) {
  const meter = h('div', { class: 'hint' }, '10 caractères minimum, lettres et chiffres.');
  inp.addEventListener('input', () => {
    const v = inp.value;
    const score = (v.length >= 10) + (v.length >= 14) + /[0-9]/.test(v) + /[A-Z]/.test(v) + /[^A-Za-z0-9]/.test(v);
    meter.textContent = v ? `Robustesse : ${['très faible', 'faible', 'moyenne', 'correcte', 'solide', 'excellente'][score]}` : '10 caractères minimum, lettres et chiffres.';
    meter.style.setProperty('color', score >= 3 ? 'var(--ok)' : 'var(--warn)');
  });
  return meter;
}

function showRecovery(codes, onDone) {
  const ack = h('input', { type: 'checkbox' });
  const pr = document.getElementById('print-root');
  if (pr) clear(pr, h('div', { class: 'doc' }, h('h1', 'Codes de secours — PMS SOKHNA'), h('p', 'Usage unique. À conserver en lieu sûr.'), h('div', { class: 'code-grid' }, codes.map((c) => h('span', c)))));
  const layer = modal({
    title: 'Vos codes de secours',
    dismissable: false,
    body: h('div', { class: 'stack' },
      h('p', { style: { margin: '0' } }, 'Si vous perdez votre téléphone, chacun de ces codes permet une seule connexion. Notez-les et rangez-les en lieu sûr : ils ne seront plus jamais affichés.'),
      h('div', { class: 'code-grid' }, codes.map((c) => h('span', c))),
      h('div', h('button', { class: 'btn sm', type: 'button', onclick: () => window.print() }, icon('printer', 'sm'), 'Imprimer')),
      h('label', { class: 'check' }, ack, 'J’ai noté mes codes de secours en lieu sûr.')),
    actions: [{ label: 'Terminer', cls: 'primary', onClick: () => (ack.checked ? (onDone(), true) : (toast('Cochez la case pour confirmer.', 'err'), false)) }],
  });
  return layer;
}

export default async function accountView() {
  const me = await get('/auth/me');
  store.me = { ...store.me, ...me };
  const u = me.user;
  const { sessions } = await get('/auth/sessions');

  // Mot de passe
  const err = formError();
  const current = input({ type: 'password', autocomplete: 'current-password' });
  const next = input({ type: 'password', autocomplete: 'new-password' });
  const confirm = input({ type: 'password', autocomplete: 'new-password' });
  const meter = strengthMeter(next);
  const savePwd = h('button', { class: 'btn primary' }, icon('check', 'sm'), 'Changer le mot de passe');
  savePwd.addEventListener('click', async () => {
    err.hide();
    if (next.value !== confirm.value) return err.show('Les deux nouveaux mots de passe ne correspondent pas.');
    savePwd.disabled = true;
    try {
      await post('/auth/password', { current: current.value, next: next.value });
      toast('Mot de passe modifié. Vos autres appareils ont été déconnectés.');
      go('compte', { n: Date.now() });
    } catch (e) {
      err.show(e.message);
    } finally {
      savePwd.disabled = false;
    }
  });

  // Double vérification
  async function enableMfa() {
    let setup;
    try {
      setup = await post('/auth/mfa/setup');
    } catch (e) {
      return errorToast(e);
    }
    const qr = h('div', { class: 'qr-box' });
    // SVG généré par le serveur (bibliothèque qrcode, aucune donnée utilisateur hormis l'URI otpauth).
    qr.innerHTML = setup.qrSvg;
    const code = input({ inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '123456', class: 'input otp-input' });
    const e2 = formError();
    modal({
      title: 'Activer la double vérification',
      body: h('div', { class: 'stack' },
        h('ol', { class: 'howto' },
          h('li', 'Installez Google Authenticator (ou Microsoft Authenticator) sur votre téléphone.'),
          h('li', 'Scannez ce QR code avec l’application.'),
          h('li', 'Saisissez le code à 6 chiffres affiché.')),
        h('div', { class: 'row', style: { 'align-items': 'flex-start', gap: '16px' } }, qr, h('div', { class: 'stack tight small' }, h('span', { class: 'muted' }, 'Ou saisissez la clé manuellement :'), h('span', { class: 'secret-key' }, setup.secret))),
        e2.el,
        field('Code de vérification', code)),
      actions: [
        { label: 'Annuler' },
        {
          label: 'Activer',
          cls: 'primary',
          onClick: async () => {
            e2.hide();
            try {
              const r = await post('/auth/mfa/confirm', { code: code.value.trim() });
              showRecovery(r.recoveryCodes, () => go('compte', { n: Date.now() }));
              return true;
            } catch (e) {
              e2.show(e.message);
              return false;
            }
          },
        },
      ],
    });
  }

  async function disableMfa() {
    const pwd = await confirmDialog({ title: 'Désactiver la double vérification', message: 'Votre compte ne sera plus protégé que par votre mot de passe. Confirmez avec votre mot de passe.', confirmLabel: 'Désactiver', danger: true, input: { label: 'Mot de passe', required: true } });
    if (!pwd) return;
    try {
      await post('/auth/mfa/disable', { password: pwd });
      toast('Double vérification désactivée.');
      go('compte', { n: Date.now() });
    } catch (e) {
      errorToast(e);
    }
  }

  const ROLE_ACCESS = (store.meta?.modules || []).map((m) => {
    const lv = me.supervisor ? 'ecriture' : u.permissions[m.key];
    return h('tr', h('td', m.label), h('td', { class: 'right' }, lv === 'ecriture' ? badge('Écriture', 'ok') : lv === 'lecture' ? badge('Lecture', 'info') : h('span', { class: 'faint' }, 'Aucun accès')));
  });

  return h(
    'div',
    h('div', { class: 'page-head' }, h('div', h('h1', 'Mon compte & sécurité'), h('div', { class: 'sub' }, 'Votre profil, vos accès et vos appareils connectés.'))),
    h('div', { class: 'layout-2' },
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('key', 'sm'), 'Mot de passe')),
          h('div', { class: 'panel-body stack' }, err.el,
            field('Mot de passe actuel', current),
            h('div', { class: 'grid-2' }, field('Nouveau mot de passe', next), field('Confirmer', confirm)),
            meter),
          h('div', { class: 'panel-foot row between' }, h('span', { class: 'small muted' }, u.passwordChangedAt ? `Modifié le ${fmtDateTime(u.passwordChangedAt)}` : ''), savePwd)),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('smartphone', 'sm'), 'Double vérification'), u.mfaEnabled ? badge('Activée', 'ok') : badge('Désactivée', '')),
          h('div', { class: 'panel-body stack' },
            h('p', { style: { margin: '0' } }, 'Un code à 6 chiffres sur votre téléphone, en plus du mot de passe : même si quelqu’un découvre votre mot de passe, il ne peut pas entrer.'),
            me.mfaRequired ? h('div', { class: 'form-note gold' }, icon('shield', 'sm'), ' Obligatoire pour votre profil.') : null),
          h('div', { class: 'panel-foot' }, u.mfaEnabled
            ? (me.mfaRequired ? h('span', { class: 'small muted' }, 'En cas de perte du téléphone, utilisez un code de secours ou demandez au superviseur.') : h('button', { class: 'btn danger', onclick: disableMfa }, 'Désactiver'))
            : h('button', { class: 'btn primary', onclick: enableMfa }, icon('shieldCheck', 'sm'), 'Activer la double vérification'))),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('monitor', 'sm'), 'Appareils connectés'), badge(String(sessions.length))),
          h('table', { class: 'table' }, h('tbody', sessions.map((s) => h('tr',
            h('td', h('div', { class: 'cell-main' }, s.device, s.current ? h('span', { class: 'badge gold', style: { 'margin-left': '6px' } }, 'cet appareil') : null), h('div', { class: 'cell-sub' }, `${s.ip} · ouverte le ${fmtDateTime(s.createdAt)}`)),
            h('td', { class: 'small muted nowrap' }, `actif ${relTime(s.lastSeenAt)}`),
            h('td', { class: 'actions' }, s.current ? null : h('button', { class: 'btn xs', onclick: async () => {
              try { await del(`/auth/sessions/${s.id}`); toast('Appareil déconnecté.'); go('compte', { n: Date.now() }); } catch (e) { errorToast(e); }
            } }, icon('power', 'sm'), 'Déconnecter')))))))),
      h('div', { class: 'stack gap-l' },
        h('section', { class: 'panel' },
          h('div', { class: 'panel-body row' }, avatar(u.name, u.color, 'lg'), h('div', h('b', u.name), h('div', { class: 'small muted' }, u.email), h('div', { class: 'small' }, `${u.roleLabel}${u.title ? ` · ${u.title}` : ''}`)))),
        h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', icon('key', 'sm'), 'Mes accès')),
          h('table', { class: 'table' }, h('tbody', ROLE_ACCESS)),
          h('div', { class: 'panel-foot small muted' }, u.services.includes('*') ? 'Tous les services médicaux.' : `Services : ${u.services.join(', ')}`, h('br'), 'Les accès sont attribués par le superviseur.')))),
  );
}

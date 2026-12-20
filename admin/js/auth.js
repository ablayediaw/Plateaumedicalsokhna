// Écrans de connexion sécurisée : identifiants → (code) → nouveau mot de passe → double vérification.
import { h, clear, icon, post, field, input, formError, ApiError } from './core.js';

const STEPS = ['login', 'mfa', 'password', 'mfa_setup'];

function frame(card) {
  return h(
    'div',
    { class: 'auth-screen' },
    h(
      'section',
      { class: 'auth-aside' },
      h('div', { class: 'brand' }, h('img', { src: '/assets/pms/logo-light.webp', alt: 'Plateau Médical SOKHNA' })),
      h(
        'div',
        h('h1', 'Votre clinique, ', h('em', 'un seul espace'), ', entièrement sécurisé.'),
        h('p', 'Accueil, agenda, dossiers médicaux, caisse et supervision des accès réunis dans une interface unique.'),
        h(
          'ul',
          { class: 'auth-points' },
          [
            ['lock', 'Dossiers médicaux chiffrés dans la base de données'],
            ['shieldCheck', 'Accès personnels, par module et par service'],
            ['history', 'Chaque consultation de dossier est tracée'],
            ['power', 'Sessions contrôlées et révocables par le superviseur'],
          ].map(([ic, t]) => h('li', icon(ic, 'sm'), t)),
        ),
      ),
      h('div', { class: 'small', style: { color: '#7f93ad' } }, `Plateau Médical SOKHNA · Almadies 2, Rufisque — Dakar`),
    ),
    h('section', { class: 'auth-panel' },
      h('a', { class: 'auth-exit', href: '/' }, icon('arrowLeft', 'sm'), 'Quitter et revenir au site'),
      h('div', { class: 'auth-card' }, card)),
  );
}

function stepper(stage) {
  const flow = ['login', stage === 'mfa' ? 'mfa' : null, 'password', 'mfa_setup'].filter(Boolean);
  const idx = Math.max(0, flow.indexOf(stage));
  return h('div', { class: 'steps', 'aria-hidden': 'true' }, flow.map((_s, i) => h('span', { class: i <= idx ? 'on' : '' })));
}

function footNote() {
  return h('div', { class: 'foot' }, icon('lock', 'sm'), 'Connexion chiffrée · accès réservé au personnel du Plateau Médical SOKHNA');
}

function submitButton(label) {
  return h('button', { class: 'btn primary block lg', type: 'submit' }, label);
}

async function runSubmit(form, err, fn) {
  const btn = form.querySelector('button[type=submit]');
  err.hide();
  btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    err.show(loginErrorText(e));
  } finally {
    btn.disabled = false;
  }
}

/** Message clair, y compris quand l'espace clinique est ouvert sur un hébergement sans serveur. */
function loginErrorText(e) {
  if (!(e instanceof ApiError)) return 'Connexion au serveur impossible. Vérifiez votre connexion Internet puis réessayez.';
  if (e.status === 404 || e.status === 405 || (e.status >= 500 && !(e.body && e.body.error))) {
    return 'Le serveur de l’espace clinique ne répond pas sur cette adresse. Sur un hébergement « pages statiques » (GitHub Pages), l’espace clinique ne peut pas fonctionner : utilisez l’adresse Vercel du site.';
  }
  if (e.status === 503 || (e.body && /base de données/i.test(e.body.error || ''))) {
    return `L’espace clinique n’est pas encore configuré sur cet hébergement. ${(e.body && e.body.detail) || 'Il manque des réglages (base de données, clé de chiffrement) dans Vercel.'}`;
  }
  return e.message;
}

export function renderAuth(root, { stage = 'login', user = null, notice = '' }, onDone) {
  const show = (nextStage, nextUser = user, extra = {}) => renderAuth(root, { stage: nextStage, user: nextUser, ...extra }, onDone);
  const after = (res) => {
    if (res.stage === 'active') return onDone();
    return show(res.stage, res.user || user);
  };

  if (stage === 'login') {
    const err = formError();
    const email = input({ type: 'text', inputmode: 'email', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', placeholder: 'prenom.nom@pms.com', required: true });
    const pwd = input({ type: 'password', autocomplete: 'current-password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true });
    const caps = h('div', { class: 'small hidden', role: 'status', style: { color: 'var(--warn)' } }, 'Attention : la touche Majuscules (Verr. Maj) est activée.');
    pwd.addEventListener('keyup', (e) => caps.classList.toggle('hidden', !(e.getModifierState && e.getModifierState('CapsLock'))));
    const reveal = h('button', { type: 'button', class: 'btn ghost xs', onclick: () => { pwd.type = pwd.type === 'password' ? 'text' : 'password'; } }, icon('eye', 'sm'), 'Afficher');
    const form = h(
      'form',
      { class: 'stack', novalidate: true },
      notice ? h('div', { class: 'form-note gold' }, notice) : null,
      err.el,
      field('Adresse e-mail professionnelle', email),
      field(h('span', { class: 'row between' }, 'Mot de passe', reveal), pwd),
      caps,
      submitButton('Se connecter'),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runSubmit(form, err, async () => {
        const res = await post('/auth/login', { email: email.value, password: pwd.value });
        after(res);
      });
    });
    clear(
      root,
      frame([
        h('img', { src: '/assets/pms/logo.webp', alt: '', style: { height: '44px', 'margin-bottom': '22px' } }),
        h('h2', 'Espace clinique'),
        h('p', { class: 'lead' }, 'Connectez-vous avec votre compte personnel.'),
        form,
        h('p', { class: 'small muted mt' }, 'Mot de passe oublié ou compte bloqué ? Le superviseur peut vous générer un nouvel accès en quelques secondes.'),
        footNote(),
      ]),
    );
    setTimeout(() => email.focus(), 30);
    return;
  }

  if (stage === 'mfa') {
    const err = formError();
    let useRecovery = false;
    const code = input({ inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, class: 'input otp-input', placeholder: '••••••' });
    const recovery = input({ placeholder: 'XXXX-XXXX', class: 'input mono hidden', autocomplete: 'off' });
    const toggle = h('button', { type: 'button', class: 'btn ghost sm' }, 'Utiliser un code de secours');
    toggle.addEventListener('click', () => {
      useRecovery = !useRecovery;
      code.classList.toggle('hidden', useRecovery);
      recovery.classList.toggle('hidden', !useRecovery);
      toggle.textContent = useRecovery ? 'Utiliser l’application' : 'Utiliser un code de secours';
      (useRecovery ? recovery : code).focus();
    });
    const form = h('form', { class: 'stack' }, err.el, code, recovery, submitButton('Vérifier'), toggle);
    code.addEventListener('input', () => {
      code.value = code.value.replace(/\D/g, '').slice(0, 6);
      if (code.value.length === 6) form.requestSubmit();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runSubmit(form, err, async () => {
        try {
          const res = await post('/auth/mfa/verify', useRecovery ? { recoveryCode: recovery.value } : { code: code.value });
          after(res);
        } catch (ex) {
          code.value = '';
          if (ex.body && ex.body.restart) return show('login', null, { notice: ex.message });
          throw ex;
        }
      });
    });
    clear(
      root,
      frame([
        stepper('mfa'),
        h('h2', 'Double vérification'),
        h('p', { class: 'lead' }, 'Saisissez le code à 6 chiffres affiché dans votre application d’authentification (Google Authenticator, Authy…).'),
        form,
        footNote(),
      ]),
    );
    setTimeout(() => code.focus(), 30);
    return;
  }

  if (stage === 'password') {
    const err = formError();
    const p1 = input({ type: 'password', autocomplete: 'new-password' });
    const p2 = input({ type: 'password', autocomplete: 'new-password' });
    const meter = h('div', { class: 'hint' }, '10 caractères minimum, lettres et chiffres.');
    p1.addEventListener('input', () => {
      const v = p1.value;
      const score = (v.length >= 10) + (v.length >= 14) + /[0-9]/.test(v) + /[A-Z]/.test(v) + /[^A-Za-z0-9]/.test(v);
      meter.textContent = v ? ['Très faible', 'Faible', 'Moyen', 'Correct', 'Solide', 'Excellent'][score] : '10 caractères minimum, lettres et chiffres.';
      meter.style.setProperty('color', score >= 3 ? 'var(--ok)' : 'var(--warn)');
    });
    const form = h('form', { class: 'stack' }, err.el, field('Nouveau mot de passe', p1), meter, field('Confirmer le mot de passe', p2), submitButton('Enregistrer et continuer'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runSubmit(form, err, async () => {
        if (p1.value !== p2.value) throw new ApiError(400, { error: 'Les deux mots de passe ne correspondent pas.' });
        const res = await post('/auth/password', { next: p1.value });
        after(res);
      });
    });
    clear(
      root,
      frame([
        stepper('password'),
        h('h2', `Bienvenue${user ? `, ${user.name}` : ''}`),
        h('p', { class: 'lead' }, 'Pour votre sécurité, choisissez votre mot de passe personnel. Personne d’autre (pas même le superviseur) ne le connaîtra.'),
        form,
        footNote(),
      ]),
    );
    setTimeout(() => p1.focus(), 30);
    return;
  }

  if (stage === 'mfa_setup') {
    const err = formError();
    const body = h('div', { class: 'stack' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' })));
    clear(
      root,
      frame([
        stepper('mfa_setup'),
        h('h2', 'Activer la double vérification'),
        h('p', { class: 'lead' }, 'Obligatoire pour votre rôle. Installez Google Authenticator (ou Authy) sur votre téléphone, puis scannez ce code.'),
        body,
        footNote(),
      ]),
    );
    post('/auth/mfa/setup')
      .then((setup) => {
        const qr = h('div', { class: 'qr-box' });
        // SVG généré par notre serveur (aucune donnée utilisateur), inséré tel quel.
        qr.innerHTML = setup.qrSvg;
        const code = input({ inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, class: 'input otp-input', placeholder: '••••••' });
        const form = h('form', { class: 'stack' }, err.el, field('Code affiché par l’application', code), submitButton('Activer'));
        code.addEventListener('input', () => {
          code.value = code.value.replace(/\D/g, '').slice(0, 6);
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          runSubmit(form, err, async () => {
            const res = await post('/auth/mfa/confirm', { code: code.value });
            showRecovery(root, res, onDone);
          });
        });
        clear(
          body,
          qr,
          h('details', h('summary', { class: 'small muted' }, 'Impossible de scanner ? Saisir la clé manuellement'), h('div', { class: 'secret-key mt' }, setup.secret)),
          form,
        );
        setTimeout(() => code.focus(), 30);
      })
      .catch((e) => {
        clear(body, h('div', { class: 'form-error' }, e.message), h('button', { class: 'btn', onclick: () => show('login') }, 'Revenir à la connexion'));
      });
  }
}

function showRecovery(root, res, onDone) {
  const codes = res.recoveryCodes || [];
  const ack = h('input', { type: 'checkbox' });
  const go = h('button', { class: 'btn primary block lg', disabled: true, onclick: () => onDone() }, 'Accéder à l’espace clinique');
  ack.addEventListener('change', () => {
    go.disabled = !ack.checked;
  });
  clear(
    root,
    frame([
      h('h2', 'Codes de secours'),
      h('p', { class: 'lead' }, 'Si vous perdez votre téléphone, chacun de ces codes permet une seule connexion. Notez-les et rangez-les en lieu sûr : ils ne seront plus jamais affichés.'),
      h('div', { class: 'code-grid' }, codes.map((c) => h('span', c))),
      h('div', { class: 'row mt' }, h('button', { class: 'btn sm', type: 'button', onclick: () => window.print() }, icon('printer', 'sm'), 'Imprimer')),
      h('label', { class: 'check mt' }, ack, 'J’ai noté mes codes de secours en lieu sûr.'),
      h('div', { class: 'mt' }, go),
    ]),
  );
  const pr = document.getElementById('print-root');
  if (pr) {
    clear(pr, h('div', { class: 'doc' }, h('h1', 'Codes de secours — PMS SOKHNA'), h('p', 'Usage unique. À conserver en lieu sûr.'), h('div', { class: 'code-grid' }, codes.map((c) => h('span', c)))));
  }
}

export { STEPS };

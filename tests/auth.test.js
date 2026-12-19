// Connexion, étapes de sécurité, double vérification, sessions, verrouillage, CSRF.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, loginActive, totpNext, memberKey, SUP_EMAIL, SUP_PASSWORD } = require('./helpers');

let ctx;
test.before(async () => {
  ctx = await startApp();
});
test.after(async () => {
  await ctx.close();
});

test('premier accès superviseur : mot de passe à changer, 2FA facultative, espace bloqué avant la fin', async () => {
  const c = ctx.client();
  let r = await c.post('/api/auth/login', { email: SUP_EMAIL, password: 'mauvais-mot-de-passe-1' });
  assert.equal(r.status, 401);
  assert.ok(!c.cookie);

  r = await c.post('/api/auth/login', { email: SUP_EMAIL.toUpperCase(), password: SUP_PASSWORD });
  assert.equal(r.status, 200);
  assert.equal(r.body.stage, 'password');
  assert.ok(!('token' in r.body), 'le jeton ne transite jamais dans la réponse');
  assert.match(c.lastSetCookie, /HttpOnly/);
  assert.match(c.lastSetCookie, /SameSite=Strict/);

  r = await c.get('/api/clinic/dashboard');
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'stage');

  r = await c.post('/api/auth/password', { next: 'motdepasse' });
  assert.equal(r.status, 400, 'mot de passe faible refusé');
  r = await c.post('/api/auth/password', { next: 'Baobab-Rufisque-73' });
  assert.equal(r.status, 200);
  assert.equal(r.body.stage, 'active', 'superviseur : mot de passe seul, pas de 2FA imposée');

  r = await c.get('/api/supervision/overview');
  assert.equal(r.status, 200);

  // La double vérification reste disponible en option depuis « Mon compte ».

  const setup = await c.post('/api/auth/mfa/setup');
  assert.equal(setup.status, 200);
  assert.match(setup.body.qrSvg, /^<svg/);
  r = await c.post('/api/auth/mfa/confirm', { code: '123456' });
  assert.equal(r.status, 400);
  const secret = setup.body.secret.replace(/\s/g, '');
  r = await c.post('/api/auth/mfa/confirm', { code: totpNext(secret, 0) });
  assert.equal(r.status, 200);
  assert.equal(r.body.stage, 'active');
  assert.equal(r.body.recoveryCodes.length, 8);

  r = await c.get('/api/auth/me');
  assert.equal(r.status, 200);
  assert.equal(r.body.supervisor, true);
  assert.equal(r.body.user.mfaEnabled, true);

  // Deuxième connexion : code à 6 chiffres exigé, puis code de secours à usage unique.
  const c2 = ctx.client();
  r = await c2.post('/api/auth/login', { email: SUP_EMAIL, password: 'Baobab-Rufisque-73' });
  assert.equal(r.body.stage, 'mfa');
  r = await c2.get('/api/clinic/dashboard');
  assert.equal(r.status, 403);
  r = await c2.post('/api/auth/mfa/verify', { code: '000000' });
  assert.equal(r.status, 400);
  r = await c2.post('/api/auth/mfa/verify', { code: totpNext(secret) });
  assert.equal(r.status, 200);
  assert.equal(r.body.stage, 'active');

});

test('codes de secours : une seule utilisation', async () => {
  const c = ctx.client();
  const acc = await loginActive(c, 'mame.diarra.fall@pms.com', memberKey('mame.diarra.fall@pms.com', 'Dr Mame Diarra FALL'));
  // La direction n'a pas la 2FA obligatoire : on l'active volontairement depuis « Mon compte ».
  const setup = await c.post('/api/auth/mfa/setup');
  const secret = setup.body.secret.replace(/\s/g, '');
  const conf = await c.post('/api/auth/mfa/confirm', { code: totpNext(secret, 0) });
  assert.equal(conf.status, 200);
  const code = conf.body.recoveryCodes[0];

  const c2 = ctx.client();
  let r = await c2.post('/api/auth/login', { email: 'mame.diarra.fall@pms.com', password: acc.password });
  assert.equal(r.body.stage, 'mfa');
  r = await c2.post('/api/auth/mfa/verify', { recoveryCode: code });
  assert.equal(r.status, 200);

  const c3 = ctx.client();
  await c3.post('/api/auth/login', { email: 'mame.diarra.fall@pms.com', password: acc.password });
  r = await c3.post('/api/auth/mfa/verify', { recoveryCode: code });
  assert.equal(r.status, 400, 'code de secours déjà utilisé');
});

test('verrouillage du compte après 5 échecs : mauvais essais bloqués, bon mot de passe accepté', async () => {
  const c = ctx.client();
  const email = 'pape.ndiaye@pms.com';
  for (let i = 0; i < 4; i++) assert.equal((await c.post('/api/auth/login', { email, password: `faux-${i}-xxxxxx` })).status, 401);
  assert.equal((await c.post('/api/auth/login', { email, password: 'faux-5-xxxxxx' })).status, 423);
  assert.equal((await c.post('/api/auth/login', { email, password: 'faux-6-xxxxxx' })).status, 423, 'les mauvais essais restent bloqués');
  const r = await c.post('/api/auth/login', { email, password: memberKey(email, 'M. Pape Ndiaye') });
  assert.equal(r.status, 200, 'le bon mot de passe ouvre malgré le verrouillage');
  // Le superviseur peut déverrouiller.
  const { services } = ctx;
  const u = (await services.db.query('SELECT id FROM users WHERE email = $1', [email]))[0];
  await services.db.query('UPDATE users SET locked_until = NULL, failed_attempts = 0 WHERE id = $1', [u.id]);
  assert.equal((await c.post('/api/auth/login', { email, password: memberKey(email, 'M. Pape Ndiaye') })).status, 200);
});

test('compte inconnu et mauvais mot de passe : même réponse (pas de fuite)', async () => {
  const c = ctx.client();
  const a = await c.post('/api/auth/login', { email: 'inconnu@pms.com', password: 'Quelconque-123' });
  const b = await c.post('/api/auth/login', { email: 'adja.diop@pms.com', password: 'Quelconque-123' });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test('déconnexion après inactivité et déconnexion volontaire', async () => {
  const c = ctx.client();
  await loginActive(c, 'adama.diop@pms.com', memberKey('adama.diop@pms.com', 'Mme Adama Diop'));
  assert.equal((await c.get('/api/auth/me')).status, 200);
  await ctx.services.db.query(
    `UPDATE sessions SET last_seen_at = now() - interval '3 hours' WHERE user_id = (SELECT id FROM users WHERE email = 'adama.diop@pms.com')`,
  );
  const r = await c.get('/api/auth/me');
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'expired');

  const c2 = ctx.client();
  await c2.post('/api/auth/login', { email: 'adama.diop@pms.com', password: 'Mon-Nouveau-Pass-77' });
  assert.equal((await c2.get('/api/auth/me')).status, 200);
  const saved = c2.cookie;
  await c2.post('/api/auth/logout');
  c2.cookie = saved; // rejouer l'ancien cookie ne fonctionne plus
  assert.equal((await c2.get('/api/auth/me')).status, 401);
});

test('changer son mot de passe ferme ses autres sessions', async () => {
  const a = ctx.client();
  const acc = await loginActive(a, 'adja.diop@pms.com', memberKey('adja.diop@pms.com', 'Mme Adja Diop'));
  const b = ctx.client();
  await b.post('/api/auth/login', { email: 'adja.diop@pms.com', password: acc.password });
  assert.equal((await b.get('/api/auth/me')).status, 200);
  const r = await a.post('/api/auth/password', { current: acc.password, next: 'Kapok-Bargny-2027' });
  assert.equal(r.status, 200);
  assert.equal((await b.get('/api/auth/me')).status, 401);
  assert.equal((await a.get('/api/auth/me')).status, 200);
});

test('protection CSRF : en-tête obligatoire et même origine', async () => {
  const c = ctx.client();
  await loginActive(c, 'serigne.saliou.fall@pms.com', memberKey('serigne.saliou.fall@pms.com', 'M. Serigne Saliou FALL'));
  const body = { lastName: 'Test', phone: '770000000' };
  let r = await c.post('/api/clinic/patients', body, { headers: { 'x-pms-request': '' } });
  assert.equal(r.status, 403);
  r = await c.post('/api/clinic/patients', body, { headers: { origin: 'https://site-malveillant.example' } });
  assert.equal(r.status, 403);
  r = await c.post('/api/clinic/patients', body);
  assert.equal(r.status, 201);
});

test('mots de passe fixes : connexion directe, réappliqués après un changement', async () => {
  const fixed = await startApp({ SUPERVISOR_PASSWORD: 'CodeFixeTest88.', FIXED_PASSWORDS: 'idy.kebe@pms.com=KebeTest4.;awa.gaye@pms.com=GayeTest8.' });
  try {
    const c = fixed.client();
    let r = await c.post('/api/auth/login', { email: SUP_EMAIL, password: 'CodeFixeTest88.' });
    assert.equal(r.status, 200);
    assert.equal(r.body.stage, 'active', 'superviseur : entrée directe');
    r = await fixed.client().post('/api/auth/login', { email: 'idy.kebe@pms.com', password: 'KebeTest4.' });
    assert.equal(r.body.stage, 'active', 'pas de changement imposé');
    const k = fixed.client();
    await k.post('/api/auth/login', { email: 'idy.kebe@pms.com', password: 'KebeTest4.' });
    await k.post('/api/auth/password', { current: 'KebeTest4.', next: 'Autre-Mot-2027x' });
    const out = await fixed.services.auth.syncFixedPasswords();
    assert.equal(out.applied, 1, 'le mot de passe fixe est remis au démarrage suivant');
    r = await fixed.client().post('/api/auth/login', { email: 'idy.kebe@pms.com', password: 'KebeTest4.' });
    assert.equal(r.status, 200);
    assert.equal((await fixed.client().post('/api/auth/login', { email: 'awa.gaye@pms.com', password: 'mauvais' })).status, 401);
  } finally {
    await fixed.close();
  }
});

test('connexion souple : écarts de frappe tolérés, bon mot de passe jamais bloqué', async () => {
  const app = await startApp({ SUPERVISOR_EMAIL: 'superviseur@pms.com', SUPERVISOR_PASSWORD: 'CodeTestSup77.', FIXED_PASSWORDS: 'idy.kebe@pms.com=KebeTest4.;awa.gaye@pms.com=GayeTest8.' });
  try {
    const ok = async (email, password) => (await app.client().post('/api/auth/login', { email, password })).status;
    assert.equal(await ok('superviseur', 'CodeTestSup77.'), 200, 'identifiant court');
    assert.equal(await ok('  Superviseur@PMS.com ', 'codetestsup77'), 200, 'majuscules, espaces, point oublié');
    assert.equal(await ok('idy.kébé@pms.com', 'KébéTest4 .'), 200, 'accents et espace');
    assert.equal(await ok('idy.kebe@pms.com', 'KebeTest5.'), 401, 'un autre chiffre reste refusé');
    // Verrouillage après 5 échecs… puis le bon mot de passe ouvre quand même.
    for (let i = 0; i < 6; i += 1) await ok('awa.gaye@pms.com', 'faux-mot-de-passe');
    assert.equal(await ok('awa.gaye@pms.com', 'faux-mot-de-passe'), 423, 'compte verrouillé pour les mauvais essais');
    assert.equal(await ok('awa.gaye@pms.com', 'GayeTest8.'), 200, 'le bon mot de passe ouvre malgré le verrouillage');
    // Un compte suspendu reste fermé, même avec le bon mot de passe.
    const sup = app.client();
    await sup.post('/api/auth/login', { email: 'superviseur', password: 'CodeTestSup77.' });
    const { body } = await sup.get('/api/supervision/users');
    const idy = body.items.find((u) => u.email === 'idy.kebe@pms.com');
    await sup.post(`/api/supervision/users/${idy.id}/suspend`, { reason: 'test' });
    assert.equal(await ok('idy.kebe@pms.com', 'KebeTest4.'), 403);
  } finally {
    await app.close();
  }
});

test('Finance : visible uniquement par la direction, la gestion et le superviseur ; réglable', async () => {
  const app = await startApp({ SUPERVISOR_PASSWORD: 'CodeTestSup77.' });
  try {
    const sup = app.client();
    await sup.post('/api/auth/login', { email: SUP_EMAIL, password: 'CodeTestSup77.' });
    const { body } = await sup.get('/api/supervision/users');
    const withFinance = body.items.filter((u) => u.role !== 'superviseur' && u.permissions.finances !== 'aucun').map((u) => u.email).sort();
    assert.deepEqual(withFinance, ['mame.diarra.fall@pms.com', 'moussa.gaye@pms.com', 'serigne.saliou.fall@pms.com']);
    const awa = body.items.find((u) => u.email === 'awa.gaye@pms.com');
    const r = await sup.patch(`/api/supervision/users/${awa.id}`, { permissions: { ...awa.permissions, finances: 'lecture' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.permissions.finances, 'lecture', 'le superviseur peut ouvrir la Finance à une personne');
  } finally {
    await app.close();
  }
});

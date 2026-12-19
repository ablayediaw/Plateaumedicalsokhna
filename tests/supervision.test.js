// Droits par module et par service, supervision des comptes et des sessions.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, loginActive, memberKey, SUP_EMAIL, SUP_PASSWORD } = require('./helpers');

let ctx;
let sup;
let users;
const byEmail = (e) => users.find((u) => u.email === e);

test.before(async () => {
  ctx = await startApp();
  sup = ctx.client();
  await loginActive(sup, SUP_EMAIL, SUP_PASSWORD);
  users = (await sup.get('/api/supervision/users')).body.items;
});
test.after(async () => {
  await ctx.close();
});

test('installation : superviseur + 9 membres de l’équipe avec leurs profils', async () => {
  assert.equal(users.length, 10);
  assert.equal(byEmail(SUP_EMAIL).role, 'superviseur');
  assert.equal(byEmail('idy.kebe@pms.com').role, 'medecin');
  assert.deepEqual(byEmail('djabou.gaye@pms.com').services, ['Biologie médicale']);
});

test('seul le superviseur accède à la supervision', async () => {
  const c = ctx.client();
  await loginActive(c, 'moussa.gaye@pms.com', memberKey('moussa.gaye@pms.com', 'Dr Moussa Gaye'));
  for (const url of ['/api/supervision/overview', '/api/supervision/users', '/api/supervision/audit', '/api/supervision/backup']) {
    assert.equal((await c.get(url)).status, 403, url);
  }
});

test('droits par module : un accès retiré s’applique immédiatement', async () => {
  const c = ctx.client();
  await loginActive(c, 'serigne.saliou.fall@pms.com', memberKey('serigne.saliou.fall@pms.com', 'M. Serigne Saliou FALL'));
  assert.equal((await c.get('/api/clinic/invoices')).status, 200);
  assert.equal((await c.get('/api/clinic/patients/x/dossier')).status, 403, 'la gestion ne voit pas les dossiers médicaux');

  const u = byEmail('serigne.saliou.fall@pms.com');
  const r = await sup.patch(`/api/supervision/users/${u.id}`, { permissions: { ...u.permissions, caisse: 'aucun' } });
  assert.equal(r.status, 200);
  assert.equal((await c.get('/api/clinic/invoices')).status, 403, 'sans reconnexion');
});

test('périmètre par service : une sage-femme ne voit que ses services', async () => {
  // Un rendez-vous en cardiologie et un en gynécologie aujourd’hui.
  const p = (await sup.post('/api/clinic/patients', { lastName: 'Sow', firstName: 'Awa', phone: '771234567', sex: 'F' })).body;
  await sup.post('/api/clinic/appointments', { patientId: p.id, service: 'Cardiologie', walkIn: true });
  await sup.post('/api/clinic/appointments', { patientId: p.id, service: 'Gynécologie', walkIn: true });
  const enc = (await sup.post('/api/clinic/encounters', { patientId: p.id, service: 'Cardiologie' })).body;

  const c = ctx.client();
  await loginActive(c, 'awa.gaye@pms.com', memberKey('awa.gaye@pms.com', 'Mme Awa Gaye'));
  const today = new Date().toISOString().slice(0, 10);
  const list = (await c.get(`/api/clinic/appointments?date=${today}`)).body.items;
  assert.deepEqual(list.map((a) => a.service), ['Gynécologie']);
  assert.equal((await c.get(`/api/clinic/encounters/${enc.id}`)).status, 403);
  const dossier = (await c.get(`/api/clinic/patients/${p.id}/dossier`)).body;
  assert.equal(dossier.encounters.length, 0);
  assert.equal(dossier.hidden.encounters, 1, 'elle sait qu’une consultation existe hors de son périmètre');
  const r = await c.post('/api/clinic/appointments', { patientId: p.id, service: 'Cardiologie', date: today });
  assert.equal(r.status, 403);
});

test('suspendre un compte : déconnexion immédiate et connexion refusée ; réactivation', async () => {
  const c = ctx.client();
  const acc = await loginActive(c, 'idy.kebe@pms.com', memberKey('idy.kebe@pms.com', 'Dr Idy Kébé'));
  const u = byEmail('idy.kebe@pms.com');
  let r = await sup.post(`/api/supervision/users/${u.id}/suspend`, { reason: 'Congé' });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.status, 'suspendu');
  assert.equal((await c.get('/api/auth/me')).status, 401);
  r = await ctx.client().post('/api/auth/login', { email: u.email, password: acc.password });
  assert.equal(r.status, 403);

  assert.equal((await sup.post(`/api/supervision/users/${u.id}/activate`)).status, 200);
  r = await ctx.client().post('/api/auth/login', { email: u.email, password: acc.password });
  assert.equal(r.status, 200);
});

test('garde-fous : impossible de se suspendre soi-même ou de retirer le dernier superviseur', async () => {
  const me = byEmail(SUP_EMAIL);
  assert.equal((await sup.post(`/api/supervision/users/${me.id}/suspend`, { reason: 'x' })).status, 400);
  const other = byEmail('adja.diop@pms.com');
  const r = await sup.patch(`/api/supervision/users/${me.id}`, { role: 'medecin' });
  assert.notEqual(r.status, 200);
  assert.equal((await sup.get('/api/auth/me')).body.supervisor, true);
  void other;
});

test('créer un compte : mot de passe temporaire affiché une fois, changement imposé', async () => {
  const r = await sup.post('/api/supervision/users', {
    name: 'Dr Fatou Sène', email: 'fatou.sene@pms.com', role: 'medecin', services: ['Pédiatrie'], title: 'Pédiatre',
  });
  assert.equal(r.status, 201);
  assert.match(r.body.temporaryPassword, /^Pms-/);
  const dup = await sup.post('/api/supervision/users', { name: 'Doublon', email: 'FATOU.SENE@pms.com', role: 'medecin' });
  assert.equal(dup.status, 409);
  const c = ctx.client();
  const login = await c.post('/api/auth/login', { email: 'fatou.sene@pms.com', password: r.body.temporaryPassword });
  assert.equal(login.body.stage, 'password');
  const list = (await sup.get('/api/supervision/users')).body.items;
  assert.ok(!JSON.stringify(list).includes('password_hash'));
  assert.ok(!JSON.stringify(list).includes(r.body.temporaryPassword));
});

test('sessions : liste, fermeture d’une session, « déconnecter tout le monde »', async () => {
  const a = ctx.client();
  await loginActive(a, 'djabou.gaye@pms.com', memberKey('djabou.gaye@pms.com', 'Mme Djabou GAYE'));
  const sessions = (await sup.get('/api/supervision/sessions')).body;
  const target = sessions.items.find((s) => s.userEmail === 'djabou.gaye@pms.com' && s.stage === 'active');
  assert.ok(target);
  assert.equal((await sup.del(`/api/supervision/sessions/${sessions.currentId}`)).status, 400, 'pas sa propre session');
  assert.equal((await sup.del(`/api/supervision/sessions/${target.id}`)).status, 200);
  assert.equal((await a.get('/api/auth/me')).status, 401);

  const b = ctx.client();
  await b.post('/api/auth/login', { email: 'djabou.gaye@pms.com', password: 'Mon-Nouveau-Pass-77' });
  assert.equal((await b.get('/api/auth/me')).status, 200);
  const r = await sup.post('/api/supervision/sessions/revoke-all');
  assert.ok(r.body.closed >= 1);
  assert.equal((await b.get('/api/auth/me')).status, 401);
  assert.equal((await sup.get('/api/auth/me')).status, 200, 'la session du superviseur est conservée');
});

test('politique de sécurité modifiable et bornée', async () => {
  let r = await sup.put('/api/supervision/policy', { idleMinutes: 30, maxFailedAttempts: 4, mfaRoles: ['direction'] });
  assert.equal(r.status, 200);
  r = await sup.get('/api/supervision/policy');
  assert.equal(r.body.idleMinutes, 30);
  assert.ok(!r.body.mfaRoles.includes('superviseur'), 'superviseur : mot de passe seul par défaut');
  assert.ok(r.body.mfaRoles.includes('direction'));
  r = await sup.put('/api/supervision/policy', { idleMinutes: 0 });
  assert.ok(r.status === 400 || (await sup.get('/api/supervision/policy')).body.idleMinutes >= 5);
});

test('journal des connexions et sauvegarde (données médicales restant chiffrées)', async () => {
  await ctx.client().post('/api/auth/login', { email: 'adja.diop@pms.com', password: 'faux-mot-de-passe-1' });
  const logins = (await sup.get('/api/supervision/logins')).body.items;
  assert.ok(logins.some((l) => l.success === false));
  const p = (await sup.post('/api/clinic/patients', { lastName: 'Kane', firstName: 'Moussa', phone: '765550000' })).body;
  await sup.put(`/api/clinic/patients/${p.id}/medical`, { allergies: 'Aspirine-SECRET-MARQUEUR' });
  const res = await sup.call('GET', '/api/supervision/backup', undefined, { raw: true });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(text.includes('KANE'));
  assert.ok(!text.includes('SECRET-MARQUEUR'), 'antécédents chiffrés dans la sauvegarde');
  assert.ok(!text.includes('scrypt$'), 'aucun mot de passe haché exporté');
});

// Suppression protégée par le code du superviseur, corbeille, restauration, effacement définitif.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

const CODE = 'CodeTestSup77.';
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

let app;
let sup;
let tariffId;
test.before(async () => {
  app = await startApp({ SUPERVISOR_EMAIL: 'superviseur@pms.com', SUPERVISOR_PASSWORD: CODE, FIXED_PASSWORDS: 'idy.kebe@pms.com=KebeTest4.;awa.gaye@pms.com=GayeTest8.' });
  sup = app.client();
  assert.equal((await sup.post('/api/auth/login', { email: 'superviseur', password: CODE })).status, 200);
  tariffId = (await sup.get('/api/clinic/meta')).body.tariffs[0].id;
});
test.after(async () => {
  await app.close();
});

async function newPatientWithData(name) {
  const p = (await sup.post('/api/clinic/patients', { lastName: name, firstName: 'Test', phone: `77${Math.floor(1e7 + Math.random() * 8e7)}`, force: true })).body;
  const inv = (await sup.post('/api/clinic/invoices', { patientId: p.id, patientName: p.fullName, items: [{ tariffId, qty: 1 }], payment: { amount: 1000, method: 'especes' } })).body;
  const appt = (await sup.post('/api/clinic/appointments', { patientId: p.id, walkIn: true, reason: 'contrôle' })).body;
  const stay = (await sup.post('/api/clinic/hospitalizations', { patientId: p.id, admittedOn: day(-1), durationDays: 3, dailyRate: 10000 })).body;
  return { p, inv, appt, stay };
}

test('le code est obligatoire et doit être le mot de passe du superviseur', async () => {
  const { p } = await newPatientWithData('CODEFAUX');
  let r = await sup.post('/api/clinic/delete', { kind: 'patient', id: p.id, code: 'mauvais' });
  assert.equal(r.status, 403);
  r = await sup.post('/api/clinic/delete', { kind: 'patient', id: p.id });
  assert.equal(r.status, 403);
  assert.equal((await sup.get(`/api/clinic/patients/${p.id}`)).status, 200, 'rien n’a été supprimé');
});

test('supprimer un patient retire tout son dossier, la restauration remet tout', async () => {
  const { p, inv, stay } = await newPatientWithData('DIOUF');
  const r = await sup.post('/api/clinic/delete', { kind: 'patient', id: p.id, code: 'codetestsup77', reason: 'doublon' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.items >= 5, 'patient + facture(s) + paiement(s) + rendez-vous + séjour');
  assert.equal((await sup.get(`/api/clinic/patients/${p.id}`)).status, 404);
  assert.equal((await sup.get(`/api/clinic/invoices/${inv.id}`)).status, 404);
  const trash = (await sup.get('/api/clinic/trash')).body;
  const entry = trash.items.find((t) => t.id === r.body.trashId);
  assert.ok(entry && entry.reason === 'doublon');

  const back = await sup.post(`/api/clinic/trash/${entry.id}/restore`, { code: CODE });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  const again = (await sup.get(`/api/clinic/patients/${p.id}`)).body;
  assert.equal(again.code, p.code, 'même numéro de dossier');
  const inv2 = (await sup.get(`/api/clinic/invoices/${inv.id}`)).body;
  assert.equal(inv2.number, inv.number, 'même numéro de facture');
  assert.equal(inv2.paid, 1000, 'paiement restauré');
  assert.equal((await sup.get(`/api/clinic/hospitalizations/${stay.id}`)).body.status, 'en_cours');
  assert.equal((await sup.post(`/api/clinic/trash/${entry.id}/restore`, { code: CODE })).status, 409, 'pas deux fois');
});

test('facture d’un séjour : on supprime le séjour, pas la facture seule', async () => {
  const { stay } = await newPatientWithData('SECK');
  const r = await sup.post('/api/clinic/delete', { kind: 'invoice', id: stay.invoiceId, code: CODE });
  assert.equal(r.status, 409);
  const ok = await sup.post('/api/clinic/delete', { kind: 'hospitalization', id: stay.id, code: CODE });
  assert.equal(ok.status, 200);
  assert.equal((await sup.get(`/api/clinic/invoices/${stay.invoiceId}`)).status, 404);
});

test('suppression d’un rendez-vous : le lien de la facture revient à la restauration', async () => {
  const p = (await sup.post('/api/clinic/patients', { lastName: 'NIANG', firstName: 'Lien', phone: '771112233', force: true })).body;
  const appt = (await sup.post('/api/clinic/appointments', { patientId: p.id, walkIn: true })).body;
  const inv = (await sup.post('/api/clinic/invoices', { patientId: p.id, patientName: p.fullName, appointmentId: appt.id, items: [{ tariffId, qty: 1 }] })).body;
  const del = (await sup.post('/api/clinic/delete', { kind: 'appointment', id: appt.id, code: CODE })).body;
  assert.equal((await sup.get(`/api/clinic/invoices/${inv.id}`)).status, 200, 'la facture reste');
  await sup.post(`/api/clinic/trash/${del.trashId}/restore`, { code: CODE });
  const rows = await app.services.db.query('SELECT appointment_id FROM invoices WHERE id = $1', [inv.id]);
  assert.equal(rows[0].appointment_id, appt.id);
});

test('suppression par période : aperçu, puis suppression groupée restaurable', async () => {
  await sup.post('/api/clinic/expenses', { date: day(-40), category: 'Autre', label: 'Ancienne dépense A', amount: 5000, method: 'especes' });
  await sup.post('/api/clinic/expenses', { date: day(-39), category: 'Autre', label: 'Ancienne dépense B', amount: 7000, method: 'especes' });
  const prev = (await sup.post('/api/clinic/delete/period/preview', { kind: 'expenses', from: day(-45), to: day(-35) })).body;
  assert.equal(prev.counts.expenses, 2);
  const r = await sup.post('/api/clinic/delete/period', { kind: 'expenses', from: day(-45), to: day(-35), code: CODE, reason: 'essais' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await sup.post('/api/clinic/delete/period/preview', { kind: 'expenses', from: day(-45), to: day(-35) })).body.counts.expenses, 0);
  await sup.post(`/api/clinic/trash/${r.body.trashId}/restore`, { code: CODE });
  assert.equal((await sup.post('/api/clinic/delete/period/preview', { kind: 'expenses', from: day(-45), to: day(-35) })).body.counts.expenses, 2);
});

test('droits : personne désignée peut supprimer avec le code, pas effacer définitivement ; les autres rien', async () => {
  const users = (await sup.get('/api/supervision/users')).body.items;
  const idy = users.find((u) => u.email === 'idy.kebe@pms.com');
  await sup.patch(`/api/supervision/users/${idy.id}`, { permissions: { ...idy.permissions, suppression: 'ecriture' } });
  const k = app.client();
  await k.post('/api/auth/login', { email: 'idy.kebe', password: 'KebeTest4.' });
  const p = (await sup.post('/api/clinic/patients', { lastName: 'BA', firstName: 'Droits', phone: '770009988', force: true })).body;
  assert.equal((await k.post('/api/clinic/delete', { kind: 'patient', id: p.id, code: 'KebeTest4.' })).status, 403, 'son propre mot de passe ne suffit pas');
  const del = await k.post('/api/clinic/delete', { kind: 'patient', id: p.id, code: CODE });
  assert.equal(del.status, 200);
  assert.equal((await k.post(`/api/clinic/trash/${del.body.trashId}/purge`, { code: CODE })).status, 403, 'effacement définitif : superviseur seul');
  const a = app.client();
  await a.post('/api/auth/login', { email: 'awa.gaye', password: 'GayeTest8.' });
  assert.equal((await a.get('/api/clinic/trash')).status, 403);
  assert.equal((await a.post('/api/clinic/delete', { kind: 'patient', id: p.id, code: CODE })).status, 403);
  assert.equal((await sup.post(`/api/clinic/trash/${del.body.trashId}/purge`, { code: CODE })).status, 200);
  assert.ok(!(await sup.get('/api/clinic/trash')).body.items.some((t) => t.id === del.body.trashId));
  const audit = await app.services.db.query(`SELECT action FROM audit_log WHERE action LIKE 'suppression.%'`);
  assert.ok(audit.some((x) => x.action === 'suppression.definitive'));
});

test('base de données : état, sauvegarde complète et exports Excel', async () => {
  const info = (await sup.get('/api/supervision/database')).body;
  assert.ok(info.tables.some((t) => t.name === 'hospitalizations'));
  const csv = await sup.get('/api/supervision/export/invoices.csv');
  assert.equal(csv.status, 200);
  assert.match(String(csv.text || csv.body), /number;date;patient_name/);
  assert.equal((await sup.get('/api/supervision/export/users.csv')).status, 404, 'pas d’export des comptes (mots de passe)');
  const backup = (await sup.get('/api/supervision/backup')).body;
  assert.ok(Array.isArray(backup.data.hospitalizations) && Array.isArray(backup.data.trash));
});

test('sélection multiple : plusieurs patients en une fois, restaurés en une fois', async () => {
  const a = await newPatientWithData('SELUN');
  const b = await newPatientWithData('SELDEUX');
  const ids = [a.p.id, b.p.id];
  assert.equal((await sup.post('/api/clinic/delete/many', { kind: 'patient', ids, code: 'faux' })).status, 403);
  const r = await sup.post('/api/clinic/delete/many', { kind: 'patient', ids, code: CODE, reason: 'tests' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  for (const id of ids) assert.equal((await sup.get(`/api/clinic/patients/${id}`)).status, 404);
  const back = await sup.post('/api/clinic/trash/restore-many', { ids: [r.body.trashId], code: CODE });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  assert.equal(back.body.entries, 1);
  for (const id of ids) assert.equal((await sup.get(`/api/clinic/patients/${id}`)).status, 200);
  assert.equal((await sup.post('/api/clinic/trash/purge-many', { ids: [r.body.trashId], code: CODE })).body.purged, 1);
});

test('âge saisi à la place de la date de naissance', async () => {
  const p = (await sup.post('/api/clinic/patients', { lastName: 'AGE', firstName: 'Test', phone: '770001122', age: '34', force: true })).body;
  assert.equal(p.age, 34);
  const q = (await sup.patch(`/api/clinic/patients/${p.id}`, { lastName: 'AGE', firstName: 'Test', phone: '770001122', age: '5' })).body;
  assert.equal(q.age, 5);
});

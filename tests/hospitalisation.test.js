// Hospitalisation : entrée, facturation automatique par jour, prolongation, sortie, droits.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, loginActive, memberKey, SUP_EMAIL, SUP_PASSWORD } = require('./helpers');

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

let ctx;
let sup;
let patient;
test.before(async () => {
  ctx = await startApp();
  sup = ctx.client();
  await loginActive(sup, SUP_EMAIL, SUP_PASSWORD);
  patient = (await sup.post('/api/clinic/patients', { lastName: 'Sarr', firstName: 'Binta', phone: '770001122', insurer: 'IPM (Institution de Prévoyance Maladie)', coverageRate: 80 })).body;
});
test.after(async () => {
  await ctx.close();
});

test('catalogue des assurances du Sénégal avec taux indicatifs', async () => {
  const meta = (await sup.get('/api/clinic/meta')).body;
  const names = meta.insurerCatalog.map((i) => i.name);
  assert.ok(names.some((n) => n.startsWith('IPM')));
  assert.ok(names.includes('AXA Assurances Sénégal'));
  assert.ok(meta.insurerCatalog.every((i) => i.rate >= 0 && i.rate <= 100));
});

test('entrée : facture ouverte, un jour de plus = un jour facturé', async () => {
  const r = await sup.post('/api/clinic/hospitalizations', {
    patientId: patient.id, service: 'Médecine Générale', room: '12', admittedOn: day(-2), durationDays: 5, dailyRate: 25000,
    deposit: { amount: 20000, method: 'wave' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const h = r.body;
  assert.equal(h.days, 3, 'entrée il y a 2 jours : jour 1, 2 et 3 (aujourd’hui)');
  assert.equal(h.amount, 75000);
  assert.equal(h.plannedEnd, day(2));
  assert.equal(h.insuranceRate, 80, 'taux repris de la fiche patient');
  const inv = (await sup.get(`/api/clinic/invoices/${h.invoiceId}`)).body;
  assert.equal(inv.subtotal, 75000);
  assert.equal(inv.total, 15000, 'part patient = 20 %');
  assert.equal(inv.paid, 20000, 'avance acceptée au-delà des jours déjà écoulés');

  // Le patient reste un jour de plus (on simule en reculant la date d'entrée).
  await ctx.services.db.query('UPDATE hospitalizations SET admitted_on = admitted_on - 1 WHERE id = $1', [h.id]);
  const again = (await sup.get(`/api/clinic/hospitalizations/${h.id}`)).body;
  assert.equal(again.days, 4);
  const inv2 = (await sup.get(`/api/clinic/invoices/${h.invoiceId}`)).body;
  assert.equal(inv2.subtotal, 100000, 'facture mise à jour automatiquement');

  assert.equal((await sup.post('/api/clinic/hospitalizations', { patientId: patient.id, durationDays: 2, dailyRate: 1000 })).status, 409, 'déjà hospitalisé');
});

test('prolongation, dépassement signalé et sortie', async () => {
  const list = (await sup.get('/api/clinic/hospitalizations')).body;
  const h = list.items[0];
  assert.equal(list.stats.active, 1);
  let r = await sup.patch(`/api/clinic/hospitalizations/${h.id}`, { plannedEnd: day(-1) });
  assert.equal(r.status, 200);
  assert.equal(r.body.overdue, true, 'fin prévue dépassée : patient toujours facturé');
  r = await sup.patch(`/api/clinic/hospitalizations/${h.id}`, { plannedEnd: day(4), dailyRate: 30000 });
  assert.equal(r.body.amount, 4 * 30000);
  r = await sup.post(`/api/clinic/hospitalizations/${h.id}/discharge`, { skipLastDay: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'sortie');
  assert.equal(r.body.days, 3, 'jour de sortie non facturé à la demande');
  const inv = (await sup.get(`/api/clinic/invoices/${h.invoiceId}`)).body;
  assert.equal(inv.subtotal, 90000);
  assert.equal((await sup.post(`/api/clinic/hospitalizations/${h.id}/discharge`, {})).status, 409);
});

test('droits : la caisse voit les séjours sans pouvoir admettre', async () => {
  const c = ctx.client();
  await loginActive(c, 'serigne.saliou.fall@pms.com', memberKey('serigne.saliou.fall@pms.com', 'M. Serigne Saliou FALL'));
  assert.equal((await c.get('/api/clinic/hospitalizations?status=tous')).status, 200);
  assert.equal((await c.post('/api/clinic/hospitalizations', { patientId: patient.id, durationDays: 1, dailyRate: 1000 })).status, 403);
});

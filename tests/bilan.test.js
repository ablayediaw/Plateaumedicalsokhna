// Bilan financier par mois, par année ou par période, et téléchargement Excel.
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { startApp } = require('./helpers');

const CODE = 'CodeTestSup77.';
const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);
const year = today.slice(0, 4);

let app;
let sup;
let paidTotal = 0;
test.before(async () => {
  app = await startApp({ SUPERVISOR_EMAIL: 'superviseur@pms.com', SUPERVISOR_PASSWORD: CODE, FIXED_PASSWORDS: 'idy.kebe@pms.com=KebeTest4.' });
  sup = app.client();
  assert.equal((await sup.post('/api/auth/login', { email: 'superviseur', password: CODE })).status, 200);
  const tariffs = (await sup.get('/api/clinic/meta')).body.tariffs;
  const p = (await sup.post('/api/clinic/patients', { lastName: 'BILAN', firstName: 'Test', phone: '771234567', force: true })).body;
  const t = tariffs.find((x) => x.price > 0);
  for (const method of ['especes', 'wave']) {
    const r = await sup.post('/api/clinic/invoices', { patientId: p.id, patientName: p.fullName, items: [{ tariffId: t.id, qty: 2 }], payment: { amount: t.price * 2, method } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    paidTotal += r.body.paid;
  }
  assert.ok(paidTotal > 0);
  assert.equal((await sup.post('/api/clinic/expenses', { label: 'Réactifs', amount: 5000, category: 'Consommables médicaux', date: today, method: 'especes' })).status, 201);
});
test.after(async () => {
  await app.close();
});

/** Lit les noms de fichiers d'une archive ZIP et le contenu d'un fichier donné. */
function readZip(buf, want) {
  const names = [];
  let content = null;
  let i = 0;
  while (buf.readUInt32LE(i) === 0x04034b50) {
    const size = buf.readUInt32LE(i + 18);
    const nameLen = buf.readUInt16LE(i + 26);
    const extra = buf.readUInt16LE(i + 28);
    const name = buf.slice(i + 30, i + 30 + nameLen).toString('utf8');
    const data = buf.slice(i + 30 + nameLen + extra, i + 30 + nameLen + extra + size);
    names.push(name);
    if (name === want) content = zlib.inflateRawSync(data).toString('utf8');
    i += 30 + nameLen + extra + size;
  }
  return { names, content };
}

test('bilan du mois : totaux, comparaison et courbe jour par jour', async () => {
  const r = await sup.get(`/api/clinic/finances/report?from=${month}-01&to=${today}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const b = r.body;
  assert.equal(b.totals.revenue, paidTotal, 'les deux encaissements sont comptés');
  assert.ok(b.totals.expenses >= 5000);
  assert.equal(b.totals.net, b.totals.revenue - b.totals.expenses);
  assert.equal(b.period.unit, 'day');
  assert.equal(b.series.length, b.period.days, 'un point par jour, même sans mouvement');
  assert.equal(b.series[b.series.length - 1].cumul, b.totals.net, 'le cumul final égale le résultat');
  assert.ok(b.byMethod.some((m) => m.method === 'wave'));
  assert.ok(b.poles.length >= 1);
  assert.ok(b.clinic && b.clinic.name);
});

test('bilan de l’année : un point par mois', async () => {
  const b = (await sup.get(`/api/clinic/finances/report?from=${year}-01-01&to=${year}-12-31`)).body;
  assert.equal(b.period.unit, 'month');
  assert.equal(b.series.length, 12);
  assert.equal(b.series.find((x) => x.key === month).revenue, paidTotal);
});

test('période libre : dates inversées remises dans l’ordre, période trop longue refusée', async () => {
  const b = (await sup.get(`/api/clinic/finances/report?from=${today}&to=${year}-01-01`)).body;
  assert.equal(b.period.from, `${year}-01-01`);
  assert.equal(b.period.to, today);
  assert.equal((await sup.get('/api/clinic/finances/report?from=2000-01-01&to=2026-01-01')).status, 400);
});

test('téléchargement Excel : vrai classeur avec tous les onglets', async () => {
  const res = await sup.get(`/api/clinic/finances/report.xlsx?from=${month}-01&to=${today}`, { raw: true });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /spreadsheetml/);
  assert.match(res.headers.get('content-disposition'), /Bilan-PMS-.*\.xlsx/);
  const buf = Buffer.from(await res.arrayBuffer());
  const { names, content } = readZip(buf, 'xl/workbook.xml');
  assert.ok(names.includes('[Content_Types].xml'));
  assert.ok(names.includes('xl/worksheets/sheet10.xml'));
  for (const sheet of ['Synthèse', 'Évolution', 'Par pôle', 'Moyens de paiement', 'Factures', 'Dépenses']) assert.ok(content.includes(`name="${sheet}"`), sheet);
  const facts = readZip(buf, 'xl/worksheets/sheet8.xml').content;
  assert.ok(facts.includes('BILAN Test'), 'les factures détaillées sont dans le classeur');
});

test('sans accès Finance : bilan refusé', async () => {
  const doc = app.client();
  assert.equal((await doc.post('/api/auth/login', { email: 'idy.kebe@pms.com', password: 'KebeTest4.' })).status, 200);
  assert.equal((await doc.get(`/api/clinic/finances/report?from=${month}-01&to=${today}`)).status, 403);
  assert.equal((await doc.get(`/api/clinic/finances/report.xlsx?from=${month}-01&to=${today}`, { raw: true })).status, 403);
});

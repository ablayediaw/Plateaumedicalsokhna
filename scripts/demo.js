#!/usr/bin/env node
// Mode démonstration de l'espace clinique.
//
//   npm run demo        →  http://127.0.0.1:3100/admin
//
// - Base de données en mémoire : rien n'est enregistré, tout disparaît à l'arrêt (Ctrl+C).
// - Patients, rendez-vous, consultations et factures FICTIFS pour découvrir l'interface.
// - Un mot de passe de démonstration aléatoire est affiché au démarrage (identique pour tous les comptes).
// - Ne touche ni à votre base locale (data/), ni à votre base en ligne.

const crypto = require('crypto');
const { createApp } = require('../server');
const sec = require('../lib/security');

if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
  console.error('Le mode démonstration est réservé à un ordinateur local.');
  process.exit(1);
}

const PORT = Number(process.env.DEMO_PORT || 3100);
const HOST = '127.0.0.1';
const DEMO_PASSWORD = `Demo-${crypto.randomBytes(4).toString('hex')}-${crypto.randomInt(10, 99)}`;

const PATIENTS = [
  { lastName: 'Ndiaye', firstName: 'Fatou', sex: 'F', birthDate: '1988-04-12', phone: '77 412 33 10', insurer: 'IPM', coverageRate: 80, address: 'Rufisque, Cité Gabon' },
  { lastName: 'Diop', firstName: 'Mamadou', sex: 'M', birthDate: '1961-09-02', phone: '76 220 18 45', address: 'Almadies 2' },
  { lastName: 'Sarr', firstName: 'Aminata', sex: 'F', birthDate: '1995-01-23', phone: '78 334 90 21', insurer: 'Ascoma', coverageRate: 70 },
  { lastName: 'Fall', firstName: 'Cheikh', sex: 'M', birthDate: '2016-06-30', phone: '77 501 66 02', address: 'Bargny' },
  { lastName: 'Ba', firstName: 'Khady', sex: 'F', birthDate: '1979-11-15', phone: '70 812 44 87', insurer: 'IPM', coverageRate: 80 },
  { lastName: 'Gueye', firstName: 'Ousmane', sex: 'M', birthDate: '1954-03-08', phone: '77 945 12 30' },
  { lastName: 'Sy', firstName: 'Mariama', sex: 'F', birthDate: '1999-08-19', phone: '76 118 72 55', address: 'Rufisque Est' },
  { lastName: 'Cissé', firstName: 'Ibrahima', sex: 'M', birthDate: '1985-12-01', phone: '78 640 03 19', insurer: 'AXA Assurances', coverageRate: 60 },
  { lastName: 'Thiam', firstName: 'Ndeye Astou', sex: 'F', birthDate: '1992-05-27', phone: '77 266 81 44' },
  { lastName: 'Kane', firstName: 'Abdoulaye', sex: 'M', birthDate: '1970-02-14', phone: '70 455 29 63' },
  { lastName: 'Mbaye', firstName: 'Rokhaya', sex: 'F', birthDate: '2001-10-09', phone: '76 903 57 18' },
  { lastName: 'Faye', firstName: 'Pape Moussa', sex: 'M', birthDate: '1966-07-21', phone: '77 731 40 92', insurer: 'IPM', coverageRate: 80 },
];

function ymdOffset(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function hhmm(offsetMin) {
  const d = new Date(Date.now() + offsetMin * 60_000);
  const m = Math.round((d.getUTCHours() * 60 + d.getUTCMinutes()) / 15) * 15;
  const h = Math.min(20, Math.max(8, Math.floor(m / 60)));
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

async function seed(services) {
  const { db, clinic } = services;
  // Comptes de démonstration : mot de passe connu, déjà personnalisé.
  await db.query(`UPDATE users SET password_hash = $1, must_change_password = false, status = 'actif', password_changed_at = now()`, [
    sec.hashPassword(DEMO_PASSWORD),
  ]);
  const users = await db.query('SELECT * FROM users');
  const byEmail = (e) => users.find((u) => u.email === e);
  const ctxOf = (u) => ({ user: u, actor: { id: u.id, name: u.name, role: u.role }, ip: '127.0.0.1' });
  const sup = users.find((u) => u.role === 'superviseur');
  const kebe = byEmail('idy.kebe@pms.com') || sup;
  const awa = byEmail('awa.gaye@pms.com') || sup;
  const caisse = byEmail('serigne.saliou.fall@pms.com') || sup;
  const C = ctxOf(caisse);
  const K = ctxOf(kebe);
  const A = ctxOf(awa);
  const tariffs = await clinic.listTariffs({ all: true });
  const tariff = (needle) => tariffs.find((t) => t.name.toLowerCase().includes(needle.toLowerCase())) || tariffs[0];

  const patients = [];
  for (const p of PATIENTS) patients.push(await clinic.createPatient(C, { ...p, force: true }));
  const pid = (i) => patients[i].id;

  await clinic.updateMedical(K, pid(1), {
    allergies: 'Pénicilline (urticaire géante en 2019)',
    antecedentsMedicaux: 'HTA depuis 2012, diabète de type 2',
    traitements: 'Amlodipine 5 mg/j, Metformine 850 mg x2/j',
    bloodGroup: 'O+',
  });
  await clinic.updateMedical(K, pid(0), { allergies: 'Aucune connue', antecedentsMedicaux: 'Drépanocytose AS', gynecoObstetrique: 'G2P2, DDR il y a 3 semaines', bloodGroup: 'A+' });
  await clinic.updateMedical(K, pid(5), { antecedentsMedicaux: 'Insuffisance cardiaque stade II', traitements: 'Furosémide 40 mg/j', bloodGroup: 'B+' });

  // Historique : consultations validées des semaines passées.
  const history = [
    [1, 'Médecine Générale', { taSys: '158', taDia: '96', pouls: '82', poids: '84' }, 'Contrôle tensionnel', 'HTA mal contrôlée', 'Majoration du traitement, contrôle dans 1 mois'],
    [0, 'Gynécologie', { taSys: '118', taDia: '72', poids: '63' }, 'Douleurs pelviennes', 'Dysménorrhée primaire', 'Antalgiques, échographie pelvienne'],
    [5, 'Cardiologie', { taSys: '134', taDia: '84', pouls: '91', spo2: '95' }, 'Dyspnée d’effort', 'Insuffisance cardiaque compensée', 'Poursuite du traitement, ECG'],
    [3, 'Pédiatrie', { temperature: '38.9', poids: '21' }, 'Fièvre depuis 48 h', 'Paludisme simple (TDR +)', 'ACT 3 jours, contrôle si persistance'],
  ];
  for (const [i, service, vitals, motif, diagnostic, conduite] of history) {
    const enc = await clinic.createEncounter(K, { patientId: pid(i), service });
    await clinic.updateEncounter(K, enc.id, { vitals, motif, examen: 'Examen clinique sans particularité en dehors du motif.', diagnostic, conduite });
    await clinic.validateEncounter(K, enc.id);
    await db.query(`UPDATE encounters SET created_at = now() - interval '${7 + i * 3} days', validated_at = now() - interval '${7 + i * 3} days' WHERE id = $1`, [enc.id]);
    if (i === 3) {
      await clinic.createPrescription(K, { patientId: pid(i), encounterId: enc.id, service, items: [{ drug: 'Artéméther-Luméfantrine 20/120', dosage: '2 cp matin et soir', duration: '3 jours', quantity: '1 boîte' }, { drug: 'Paracétamol 500 mg', dosage: '1 cp toutes les 6 h si fièvre', duration: '3 jours', quantity: '1 boîte' }] });
    }
    if (i === 1) {
      await clinic.createPrescription(K, { patientId: pid(i), encounterId: enc.id, service, items: [{ drug: 'Amlodipine 10 mg', dosage: '1 cp le matin', duration: '1 mois', quantity: '1 boîte' }, { drug: 'Metformine 850 mg', dosage: '1 cp matin et soir', duration: '1 mois', quantity: '2 boîtes' }] });
      const x = await clinic.createExam(K, { patientId: pid(i), encounterId: enc.id, category: 'biologie', service: 'Biologie médicale', label: 'HbA1c, créatininémie', clinicalInfo: 'Diabétique hypertendu, bilan de suivi' });
      await clinic.updateExam(ctxOf(byEmail('djabou.gaye@pms.com') || sup), x.id, { result: 'HbA1c : 7,9 %\nCréatininémie : 11 mg/L', conclusion: 'Équilibre glycémique insuffisant, fonction rénale normale.' });
    }
    if (i === 5) await clinic.createExam(K, { patientId: pid(i), encounterId: enc.id, category: 'autre', service: 'Cardiologie', label: 'ECG', urgent: true, clinicalInfo: 'Dyspnée d’effort' });
  }

  // Journée d'aujourd'hui : tous les états du parcours.
  const today = ymdOffset(0);
  const mk = async (ctx, i, service, time, extra = {}) => clinic.createAppointment(ctx, { patientId: pid(i), service, date: today, time, practitionerId: kebe.id, source: 'telephone', ...extra });
  const r1 = await mk(C, 2, 'Médecine Générale', hhmm(60));
  await mk(C, 6, 'ORL', hhmm(120), { source: 'whatsapp', reason: 'Otalgie droite' });
  await mk(C, 9, 'Cardiologie', hhmm(180));
  const w1 = await clinic.createAppointment(C, { patientId: pid(1), service: 'Médecine Générale', walkIn: true, practitionerId: kebe.id, reason: 'Céphalées' });
  const w2 = await clinic.createAppointment(A, { patientId: pid(0), service: 'Consultation prénatale', walkIn: true });
  await db.query(`UPDATE appointments SET arrived_at = now() - interval '48 minutes', time = $2 WHERE id = $1`, [w1.id, hhmm(-60)]);
  await db.query(`UPDATE appointments SET arrived_at = now() - interval '12 minutes' WHERE id = $1`, [w2.id]);
  const c1 = await mk(C, 7, 'Médecine Générale', hhmm(-30));
  await clinic.setAppointmentStatus(C, c1.id, 'arrive');
  await clinic.createEncounter(K, { patientId: pid(7), appointmentId: c1.id });
  const d1 = await mk(C, 4, 'Médecine Générale', hhmm(-120));
  await clinic.setAppointmentStatus(C, d1.id, 'arrive');
  const e1 = await clinic.createEncounter(K, { patientId: pid(4), appointmentId: d1.id });
  await clinic.updateEncounter(K, e1.id, { motif: 'Toux productive', diagnostic: 'Bronchite aiguë', conduite: 'Traitement symptomatique' });
  await clinic.validateEncounter(K, e1.id);
  const d2 = await mk(C, 10, 'Échographie', hhmm(-150));
  await clinic.setAppointmentStatus(C, d2.id, 'arrive');
  await clinic.setAppointmentStatus(C, d2.id, 'termine');
  await clinic.createInvoice(C, { patientId: pid(10), appointmentId: d2.id, items: [{ tariffId: tariff('Échographie').id }], payment: { amount: tariff('Échographie').price, method: 'wave', reference: 'WV-48213' } });
  const x1 = await mk(C, 11, 'Ophtalmologie', hhmm(90));
  await clinic.setAppointmentStatus(C, x1.id, 'annule', 'Empêchement du patient');
  await clinic.publicAppointmentRequest({ name: 'Seynabou Diallo', phone: '77 118 25 93', service: 'Gynécologie', date: ymdOffset(2), message: 'Suivi de grossesse, 1er trimestre' }, '127.0.0.1');
  await clinic.publicAppointmentRequest({ name: 'Moustapha Niang', phone: '78 204 61 37', service: 'Cardiologie', message: 'Palpitations depuis une semaine' }, '127.0.0.1');
  await clinic.publicQuoteRequest({ name: 'Adama Sow', phone: '76 552 80 14', email: '', message: 'Verres progressifs, ordonnance jointe', fileName: 'ordonnance-optique.jpg' }, '127.0.0.1');

  // Semaine à venir.
  for (let d = 1; d <= 6; d++) {
    for (let k = 0; k < 2 + (d % 3); k++) {
      const i = (d * 3 + k) % patients.length;
      await clinic.createAppointment(C, { patientId: pid(i), service: ['Médecine Générale', 'Gynécologie', 'Pédiatrie', 'Cardiologie', 'Échographie'][(d + k) % 5], date: ymdOffset(d), time: `${String(8 + k * 2 + (d % 2)).padStart(2, '0')}:${k % 2 ? '30' : '00'}`, practitionerId: kebe.id });
    }
  }

  // Activité financière du mois.
  const methods = ['especes', 'especes', 'wave', 'orange_money', 'wave', 'ipm_assurance', 'carte'];
  const acts = ['Médecine Générale', 'Échographie', 'Biologie', 'Radiographie', 'Cardiologie', 'Gynécologie'];
  const dayOfMonth = new Date().getUTCDate();
  let n = 0;
  for (let back = Math.min(dayOfMonth - 1, 20); back >= 1; back--) {
    const perDay = 2 + ((back * 7) % 4);
    for (let k = 0; k < perDay; k++) {
      n += 1;
      const i = (back + k) % patients.length;
      const t = tariff(acts[(back + k) % acts.length]);
      const unpaid = n % 9 === 0;
      const inv = await clinic.createInvoice(C, {
        patientId: pid(i),
        items: [{ tariffId: t.id, qty: 1 }],
        payment: unpaid ? null : { amount: t.price, method: methods[(back + k) % methods.length] },
      });
      await db.query(`UPDATE invoices SET date = $2, created_at = ($2::date + time '09:00' + ($3 || ' minutes')::interval) WHERE id = $1`, [inv.id, ymdOffset(-back), String(k * 47)]);
      await db.query(`UPDATE payments SET at = ($2::date + time '09:30' + ($3 || ' minutes')::interval) WHERE invoice_id = $1`, [inv.id, ymdOffset(-back), String(k * 47)]);
    }
  }
  const expenses = [
    ['Réactifs (glycémie, NFS)', 185000, 'Réactifs laboratoire'],
    ['Électricité (Senelec)', 96500, 'Loyer, eau & électricité'],
    ['Gants, seringues, compresses', 64000, 'Consommables médicaux'],
    ['Entretien de l’échographe', 45000, 'Maintenance imagerie'],
    ['Abonnement internet', 30000, 'Frais administratifs'],
  ];
  for (const [i, [label, amount, category]] of expenses.entries()) {
    await clinic.createExpense(C, { label, amount, category, date: ymdOffset(-Math.min(dayOfMonth - 1, i * 4)), method: i % 2 ? 'virement' : 'especes' });
  }
  // Historique des 5 mois précédents (pour la courbe financière sur 6 mois).
  const firstOfMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  for (let mb = 1; mb <= 5; mb++) {
    const monthStart = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth() - mb, 1));
    const count = 26 + ((mb * 11) % 14);
    for (let k = 0; k < count; k++) {
      const day = new Date(monthStart.getTime() + ((k * 3) % 27) * 86400000).toISOString().slice(0, 10);
      const t = tariff(acts[(k + mb) % acts.length]);
      const qty = 1 + ((k + mb) % 3 === 0 ? 1 : 0);
      const inv = await clinic.createInvoice(C, { patientId: pid((k + mb) % patients.length), items: [{ tariffId: t.id, qty }], payment: { amount: t.price * qty, method: methods[k % methods.length] } });
      await db.query(`UPDATE invoices SET date = $2, created_at = ($2::date + time '10:00') WHERE id = $1`, [inv.id, day]);
      await db.query(`UPDATE payments SET at = ($2::date + time '10:20') WHERE invoice_id = $1`, [inv.id, day]);
    }
    for (const [j, [label, amount, category]] of expenses.entries()) {
      const day = new Date(monthStart.getTime() + (j * 5 + 2) * 86400000).toISOString().slice(0, 10);
      await clinic.createExpense(C, { label, amount: Math.round((amount * (0.8 + ((mb + j) % 4) * 0.12)) / 500) * 500, category, date: day, method: j % 2 ? 'virement' : 'especes' });
    }
  }
  // Hospitalisations en cours (une dans les temps, une qui dépasse la fin prévue).
  const s1 = await clinic.admitPatient(C, { patientId: pid(2), service: 'Médecine Générale', room: '12', reason: 'Paludisme grave — surveillance', admittedOn: ymdOffset(-2), durationDays: 5, dailyRate: 25000, deposit: { amount: 25000, method: 'wave' } });
  const s2 = await clinic.admitPatient(C, { patientId: pid(5), service: 'Médecine Générale', room: '4', reason: 'Pneumopathie — antibiothérapie par voie veineuse', admittedOn: ymdOffset(-6), durationDays: 4, dailyRate: 35000, insurer: 'IPM (Institution de Prévoyance Maladie)', insuranceRate: 80 });
  void s1;
  void s2;
  void r1;
  return users;
}

(async () => {
  const app = createApp({
    memoryDb: true,
    quiet: false,
    encryptionKey: crypto.randomBytes(32).toString('base64'),
    env: {
      SUPERVISOR_EMAIL: 'superviseur@pms.com',
      SUPERVISOR_NAME: 'Superviseur (démo)',
      SUPERVISOR_INITIAL_PASSWORD: DEMO_PASSWORD,
      TEAM_KEYS_SECRET: crypto.randomBytes(16).toString('hex'),
    },
  });
  const services = await app.ready;
  if (!services) process.exit(1);
  const users = await seed(services);
  app.listen(PORT, HOST, () => {
    console.log('');
    console.log('  MODE DÉMONSTRATION — données fictives en mémoire, effacées à l’arrêt (Ctrl+C)');
    console.log(`  Adresse : http://${HOST}:${PORT}/admin`);
    console.log(`  Mot de passe (tous les comptes) : ${DEMO_PASSWORD}`);
    console.log('  Comptes : superviseur@pms.com (superviseur),');
    console.log(`            ${users.filter((u) => u.role !== 'superviseur').slice(0, 4).map((u) => u.email).join(', ')}…`);
    console.log('');
  });
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

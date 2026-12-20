'use strict';

/**
 * Cœur métier de l'Espace Clinique : patients, agenda & salle d'attente, dossier médical,
 * examens, ordonnances, caisse, dépenses, finances, demandes du site, paramètres.
 * Les données cliniques sont chiffrées (AES-256-GCM) avant d'être écrites en base.
 */

const sec = require('./security');
const P = require('./permissions');
const { appendAudit } = require('./audit');

const APPOINTMENT_STATUSES = ['demande', 'confirme', 'arrive', 'en_consultation', 'termine', 'annule', 'absent'];
const APPOINTMENT_SOURCES = ['site', 'whatsapp', 'telephone', 'accueil', 'interne'];
const EXAM_CATEGORIES = ['biologie', 'imagerie', 'autre'];
const EXAM_STATUSES = ['demande', 'en_cours', 'resultat', 'annule'];
const REQUEST_STATUSES = ['nouveau', 'en_cours', 'traite', 'archive'];

const MEDICAL_FIELDS = [
  'bloodGroup',
  'allergies',
  'antecedentsMedicaux',
  'antecedentsChirurgicaux',
  'antecedentsFamiliaux',
  'traitements',
  'habitudes',
  'gynecoObstetrique',
  'vaccinations',
  'notes',
];
const VITAL_FIELDS = ['poids', 'taille', 'temperature', 'taSys', 'taDia', 'pouls', 'spo2', 'glycemie', 'frequenceResp'];
const ENCOUNTER_FIELDS = ['motif', 'histoire', 'examen', 'diagnostic', 'conduite', 'notes'];

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const fail = (status, message, extra) => {
  throw new HttpError(status, message, extra);
};

function txt(v, max = 300) {
  if (v === null || v === undefined) return '';
  return String(v).trim().slice(0, max);
}

function int(v, { min = 0, max = 1_000_000_000, def = 0 } = {}) {
  const n = Math.round(Number(String(v ?? '').replace(/\s+/g, '')));
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function ymd(v) {
  const s = txt(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? s : null;
}

function hm(v) {
  const s = txt(v, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : null;
}

function ym(v) {
  const s = txt(v, 7);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : null;
}

function todayYmd() {
  // Dakar est à UTC+0 toute l'année.
  return new Date().toISOString().slice(0, 10);
}

function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const start = `${month}-01`;
  const end = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { start, end };
}

function iso(v) {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

/**
 * L'accueil saisit l'âge plutôt que la date de naissance : on enregistre une date estimée
 * (aujourd'hui − âge − 6 mois), qui redonne exactement cet âge pendant les mois suivants.
 */
function birthFromAge(age) {
  const raw = String(age ?? '').trim();
  if (!/^\d{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  if (n > 120) return null;
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - n);
  d.setUTCDate(d.getUTCDate() - 182);
  return d.toISOString().slice(0, 10);
}

function fullName(p) {
  return [p.last_name, p.first_name].filter(Boolean).join(' ').trim();
}

function ageFrom(birth) {
  if (!birth) return null;
  const b = new Date(`${birth}T00:00:00Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

function pick(obj, fields, max = 4000) {
  const out = {};
  for (const f of fields) out[f] = txt(obj && obj[f], max);
  return out;
}

function createClinicService({ db, cipher }) {
  /* ---------------------------------------------------------------- */
  /* Utilitaires                                                       */
  /* ---------------------------------------------------------------- */

  async function audit(ctx, action, entity, entityId, summary, meta) {
    await appendAudit(db, { actor: ctx.actor, action, entity, entityId, summary, meta, ip: ctx.ip });
  }

  async function nextNumber(q, name) {
    const rows = await q(
      `INSERT INTO counters (name, value) VALUES ($1, 1)
       ON CONFLICT (name) DO UPDATE SET value = counters.value + 1 RETURNING value`,
      [name],
    );
    return Number(rows[0].value);
  }

  async function getSetting(key, fallback) {
    const rows = await db.query('SELECT value FROM settings WHERE key = $1', [key]);
    return rows[0] ? rows[0].value : fallback;
  }

  async function setSetting(key, value, by) {
    await db.query(
      `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
      [key, JSON.stringify(value), by || null],
    );
  }

  const DEFAULT_CLINIC = {
    name: 'Plateau Médical SOKHNA',
    tagline: 'Centre médical pluridisciplinaire',
    address: 'Almadies 2, Rufisque — Dakar, Sénégal',
    phones: ['33 817 73 17', '77 900 53 62'],
    email: '',
    ninea: '',
    receiptFooter: 'Merci de votre confiance. Prompt rétablissement !',
    receiptPaper: '80',
    services: P.DEFAULT_SERVICES,
    insurers: ['IPM', 'Ascoma', 'AXA Assurances', 'Allianz', 'Sunu Assurances', 'NSIA', 'CSS', 'IPRES'],
  };

  async function getClinic() {
    const stored = await getSetting('clinic', {});
    return { ...DEFAULT_CLINIC, ...stored };
  }

  async function services() {
    return (await getClinic()).services;
  }

  async function bootstrapClinic() {
    const t = await db.query('SELECT count(*)::int AS n FROM tariffs');
    if (t[0].n === 0) {
      for (const tariff of P.DEFAULT_TARIFFS) {
        await db.query(
          `INSERT INTO tariffs (id, code, name, category, price) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING`,
          [sec.newId('tar'), tariff.code, tariff.name, tariff.category, tariff.price],
        );
      }
    }
    const c = await db.query(`SELECT 1 FROM settings WHERE key = 'clinic'`);
    if (!c.length) await setSetting('clinic', DEFAULT_CLINIC, 'Installation');
  }

  function scopeAllows(ctx, service) {
    return P.allowsService(ctx.user, service);
  }

  /* ---------------------------------------------------------------- */
  /* Patients                                                          */
  /* ---------------------------------------------------------------- */

  function patientOut(p, extra = {}) {
    return {
      id: p.id,
      code: p.code,
      lastName: p.last_name,
      firstName: p.first_name,
      fullName: fullName(p),
      sex: p.sex,
      birthDate: p.birth_date || null,
      age: ageFrom(p.birth_date),
      phone: p.phone,
      phone2: p.phone2,
      email: p.email,
      address: p.address,
      profession: p.profession,
      insurer: p.insurer,
      insuranceNumber: p.insurance_number,
      coverageRate: p.coverage_rate,
      emergencyName: p.emergency_name,
      emergencyPhone: p.emergency_phone,
      adminNotes: p.admin_notes,
      hasAllergy: p.has_allergy,
      archived: p.archived,
      createdAt: iso(p.created_at),
      updatedAt: iso(p.updated_at),
      ...extra,
    };
  }

  function sanitizePatient(input) {
    const sex = ['F', 'M', ''].includes(input.sex) ? input.sex : '';
    return {
      last_name: txt(input.lastName, 80).toUpperCase(),
      first_name: txt(input.firstName, 120),
      sex,
      birth_date: ymd(input.birthDate) || birthFromAge(input.age),
      phone: txt(input.phone, 30),
      phone2: txt(input.phone2, 30),
      email: txt(input.email, 160).toLowerCase(),
      address: txt(input.address, 200),
      profession: txt(input.profession, 120),
      insurer: txt(input.insurer, 120),
      insurance_number: txt(input.insuranceNumber, 60),
      coverage_rate: int(input.coverageRate, { min: 0, max: 100 }),
      emergency_name: txt(input.emergencyName, 120),
      emergency_phone: txt(input.emergencyPhone, 30),
      admin_notes: txt(input.adminNotes, 1000),
    };
  }

  function searchKey(p) {
    return sec.normalizeSearch(
      [p.code, p.last_name, p.first_name, p.phone, p.phone2, (p.phone || '').replace(/\s/g, ''), p.email, p.insurance_number].join(' '),
    );
  }

  async function findDuplicates(data, excludeId = null) {
    const phone = (data.phone || '').replace(/\s/g, '');
    const rows = await db.query(
      `SELECT * FROM patients WHERE archived = false AND ($3::text IS NULL OR id <> $3) AND (
         ($1 <> '' AND replace(phone, ' ', '') = $1)
         OR (lower(last_name) = lower($2) AND lower(first_name) = lower($4) AND $2 <> '')
       ) LIMIT 5`,
      [phone, data.last_name, excludeId, data.first_name],
    );
    return rows.map((p) => patientOut(p));
  }

  async function createPatient(ctx, input) {
    const data = sanitizePatient(input);
    if (!data.last_name) fail(400, 'Le nom du patient est obligatoire.');
    if (!data.phone) fail(400, 'Le téléphone du patient est obligatoire.');
    if (!input.force) {
      const dups = await findDuplicates(data);
      if (dups.length) fail(409, 'Un patient similaire existe déjà.', { duplicates: dups });
    }
    const id = sec.newId('pat');
    const patient = await db.tx(async (q) => {
      const n = await nextNumber(q, 'patient');
      const code = `PMS-${String(n).padStart(6, '0')}`;
      const rows = await q(
        `INSERT INTO patients (id, code, last_name, first_name, sex, birth_date, phone, phone2, email, address, profession,
           insurer, insurance_number, coverage_rate, emergency_name, emergency_phone, admin_notes, search, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19) RETURNING *`,
        [
          id,
          code,
          data.last_name,
          data.first_name,
          data.sex,
          data.birth_date,
          data.phone,
          data.phone2,
          data.email,
          data.address,
          data.profession,
          data.insurer,
          data.insurance_number,
          data.coverage_rate,
          data.emergency_name,
          data.emergency_phone,
          data.admin_notes,
          searchKey({ ...data, code }),
          ctx.actor.name,
        ],
      );
      return rows[0];
    });
    await audit(ctx, 'patient.cree', 'patient', id, `Fiche patient créée : ${fullName(patient)} (${patient.code})`);
    return patientOut(patient);
  }

  async function updatePatient(ctx, id, input) {
    const existing = await getPatientRow(id);
    const merged = { ...patientOut(existing), ...input };
    // Âge saisi sans date : la date estimée remplace l'ancienne.
    if (input.age !== undefined && input.age !== '' && !input.birthDate) merged.birthDate = null;
    const data = sanitizePatient(merged);
    if (!data.last_name || !data.phone) fail(400, 'Nom et téléphone obligatoires.');
    const rows = await db.query(
      `UPDATE patients SET last_name=$2, first_name=$3, sex=$4, birth_date=$5, phone=$6, phone2=$7, email=$8, address=$9,
         profession=$10, insurer=$11, insurance_number=$12, coverage_rate=$13, emergency_name=$14, emergency_phone=$15,
         admin_notes=$16, search=$17, archived=$18, updated_at=now(), updated_by=$19 WHERE id=$1 RETURNING *`,
      [
        id,
        data.last_name,
        data.first_name,
        data.sex,
        data.birth_date,
        data.phone,
        data.phone2,
        data.email,
        data.address,
        data.profession,
        data.insurer,
        data.insurance_number,
        data.coverage_rate,
        data.emergency_name,
        data.emergency_phone,
        data.admin_notes,
        searchKey({ ...data, code: existing.code }),
        input.archived !== undefined ? Boolean(input.archived) : existing.archived,
        ctx.actor.name,
      ],
    );
    await audit(ctx, 'patient.modifie', 'patient', id, `Fiche patient modifiée : ${fullName(rows[0])} (${rows[0].code})`);
    return patientOut(rows[0]);
  }

  async function getPatientRow(id) {
    const rows = await db.query('SELECT * FROM patients WHERE id = $1', [id]);
    if (!rows[0]) fail(404, 'Patient introuvable.');
    return rows[0];
  }

  async function getPatient(ctx, id) {
    const p = await getPatientRow(id);
    const last = await db.query(
      `SELECT GREATEST(
         (SELECT max(date) FROM appointments WHERE patient_id = $1 AND status IN ('termine','en_consultation','arrive')),
         (SELECT max(created_at)::date FROM encounters WHERE patient_id = $1),
         (SELECT max(date) FROM invoices WHERE patient_id = $1 AND status <> 'annulee')) AS d`,
      [id],
    );
    return patientOut(p, { lastVisit: last[0].d || null });
  }

  async function listPatients(ctx, { q = '', limit = 50, offset = 0, archived = false } = {}) {
    const term = sec.normalizeSearch(q);
    const words = term.split(' ').filter(Boolean).slice(0, 5);
    const params = [Boolean(archived)];
    let where = 'p.archived = $1';
    for (const w of words) {
      params.push(`%${w}%`);
      where += ` AND p.search LIKE $${params.length}`;
    }
    params.push(Math.min(200, int(limit, { min: 1, max: 200, def: 50 })));
    params.push(int(offset, { min: 0, max: 1_000_000 }));
    const rows = await db.query(
      `SELECT p.*, GREATEST(
                (SELECT max(a.date) FROM appointments a WHERE a.patient_id = p.id AND a.status IN ('termine','en_consultation','arrive')),
                (SELECT max(e.created_at)::date FROM encounters e WHERE e.patient_id = p.id),
                (SELECT max(i.date) FROM invoices i WHERE i.patient_id = p.id AND i.status <> 'annulee')) AS last_visit,
              count(*) OVER()::int AS total
         FROM patients p WHERE ${where}
        ORDER BY ${words.length ? 'p.last_name, p.first_name' : 'p.updated_at DESC'}
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return {
      total: rows[0] ? rows[0].total : 0,
      items: rows.map((p) => patientOut(p, { lastVisit: p.last_visit || null })),
    };
  }

  /* ---------------------------------------------------------------- */
  /* Dossier médical                                                   */
  /* ---------------------------------------------------------------- */

  function decryptSafe(payload, fallback) {
    try {
      return cipher.decrypt(payload, fallback);
    } catch {
      return { __error: 'Donnée illisible (clé de chiffrement différente).' };
    }
  }

  async function practitionerNames() {
    const rows = await db.query('SELECT id, name, title, color FROM users');
    return new Map(rows.map((r) => [r.id, r]));
  }

  function encounterOut(e, names) {
    const data = decryptSafe(e.data_enc, {}) || {};
    const pr = names.get(e.practitioner_id);
    return {
      id: e.id,
      patientId: e.patient_id,
      appointmentId: e.appointment_id,
      practitionerId: e.practitioner_id,
      practitionerName: pr ? pr.name : '',
      practitionerTitle: pr ? pr.title : '',
      service: e.service,
      status: e.status,
      vitals: data.vitals || {},
      ...pick(data, ENCOUNTER_FIELDS, 8000),
      addenda: Array.isArray(data.addenda) ? data.addenda : [],
      createdAt: iso(e.created_at),
      updatedAt: iso(e.updated_at),
      validatedAt: iso(e.validated_at),
      validatedBy: e.validated_by || '',
      createdBy: e.created_by || '',
    };
  }

  function prescriptionOut(r, names) {
    const data = decryptSafe(r.data_enc, {}) || {};
    const pr = names.get(r.practitioner_id);
    return {
      id: r.id,
      number: r.number,
      patientId: r.patient_id,
      encounterId: r.encounter_id,
      practitionerId: r.practitioner_id,
      practitionerName: pr ? pr.name : '',
      practitionerTitle: pr ? pr.title : '',
      service: r.service,
      items: Array.isArray(data.items) ? data.items : [],
      notes: data.notes || '',
      createdAt: iso(r.created_at),
      createdBy: r.created_by || '',
    };
  }

  function examOut(x, names) {
    const req = decryptSafe(x.request_enc, {}) || {};
    const res = decryptSafe(x.result_enc, null);
    const by = names.get(x.requested_by);
    const rb = names.get(x.result_by);
    return {
      id: x.id,
      patientId: x.patient_id,
      encounterId: x.encounter_id,
      service: x.service,
      category: x.category,
      label: x.label,
      urgent: x.urgent,
      status: x.status,
      clinicalInfo: req.clinicalInfo || '',
      result: res ? res.text || '' : '',
      conclusion: res ? res.conclusion || '' : '',
      requestedBy: by ? by.name : '',
      requestedById: x.requested_by,
      requestedAt: iso(x.requested_at),
      resultBy: rb ? rb.name : '',
      resultAt: iso(x.result_at),
    };
  }

  function examVisible(ctx, x) {
    return scopeAllows(ctx, x.service) || x.requested_by === ctx.user.id;
  }

  async function getDossier(ctx, patientId, { canBilling = false } = {}) {
    const p = await getPatientRow(patientId);
    const names = await practitionerNames();
    const [encs, rxs, exams, appts] = await Promise.all([
      db.query('SELECT * FROM encounters WHERE patient_id = $1 ORDER BY created_at DESC', [patientId]),
      db.query('SELECT * FROM prescriptions WHERE patient_id = $1 ORDER BY created_at DESC', [patientId]),
      db.query('SELECT * FROM exams WHERE patient_id = $1 ORDER BY requested_at DESC', [patientId]),
      db.query(
        `SELECT id, date, time, service, status, practitioner_id, reason FROM appointments WHERE patient_id = $1
          ORDER BY date DESC NULLS LAST, time DESC NULLS LAST LIMIT 50`,
        [patientId],
      ),
    ]);
    const visibleEnc = encs.filter((e) => scopeAllows(ctx, e.service) || e.practitioner_id === ctx.user.id);
    const visibleRx = rxs.filter((r) => scopeAllows(ctx, r.service) || r.practitioner_id === ctx.user.id);
    const visibleEx = exams.filter((x) => examVisible(ctx, x));
    let invoices = [];
    if (canBilling) {
      invoices = (
        await db.query(
          `SELECT id, number, date, total, paid, status FROM invoices WHERE patient_id = $1 ORDER BY date DESC, created_at DESC LIMIT 50`,
          [patientId],
        )
      ).map((i) => ({ ...i, balance: i.total - i.paid }));
    }
    await audit(ctx, 'dossier.consulte', 'patient', patientId, `Dossier médical consulté : ${fullName(p)} (${p.code})`);
    return {
      patient: patientOut(p),
      medical: { ...pick(decryptSafe(p.medical_enc, {}) || {}, MEDICAL_FIELDS) },
      encounters: visibleEnc.map((e) => encounterOut(e, names)),
      prescriptions: visibleRx.map((r) => prescriptionOut(r, names)),
      exams: visibleEx.map((x) => examOut(x, names)),
      appointments: appts.map((a) => ({
        ...a,
        practitionerName: names.get(a.practitioner_id)?.name || '',
      })),
      invoices,
      hidden: {
        encounters: encs.length - visibleEnc.length,
        prescriptions: rxs.length - visibleRx.length,
        exams: exams.length - visibleEx.length,
      },
    };
  }

  // « Aucune », « Aucune connue », « RAS », « Néant »… ne déclenchent pas l'alerte allergie.
  function hasKnownAllergy(text) {
    const v = String(text || '').trim().toLowerCase().replace(/[.!]+$/, '');
    if (!v) return false;
    return !/^(aucune?( allergie)?( connue)?|pas d['’]allergie( connue)?|néant|neant|rien|ras|r\.a\.s|non|-|0|nac|ne sait pas)$/.test(v);
  }

  async function updateMedical(ctx, patientId, input) {
    const p = await getPatientRow(patientId);
    const current = decryptSafe(p.medical_enc, {}) || {};
    const next = { ...pick(current, MEDICAL_FIELDS), ...pick(input, MEDICAL_FIELDS) };
    const changed = MEDICAL_FIELDS.filter((f) => (current[f] || '') !== next[f]);
    await db.query(
      `UPDATE patients SET medical_enc = $2, has_allergy = $3, updated_at = now(), updated_by = $4 WHERE id = $1`,
      [patientId, cipher.encrypt(next), hasKnownAllergy(next.allergies), ctx.actor.name],
    );
    await audit(ctx, 'dossier.antecedents', 'patient', patientId, `Antécédents mis à jour : ${fullName(p)}`, {
      champs: changed,
    });
    return { medical: next };
  }

  /* ---------------------------------------------------------------- */
  /* Consultations                                                     */
  /* ---------------------------------------------------------------- */

  async function getEncounterRow(id) {
    const rows = await db.query('SELECT * FROM encounters WHERE id = $1', [id]);
    if (!rows[0]) fail(404, 'Consultation introuvable.');
    return rows[0];
  }

  function sanitizeVitals(v = {}) {
    const out = {};
    for (const f of VITAL_FIELDS) {
      const raw = txt(v[f], 10).replace(',', '.');
      if (raw && Number.isFinite(Number(raw))) out[f] = raw;
    }
    return out;
  }

  async function createEncounter(ctx, input) {
    const patient = await getPatientRow(txt(input.patientId, 60));
    const knownServices = await services();
    let service = txt(input.service, 80);
    let appointment = null;
    if (input.appointmentId) {
      const rows = await db.query('SELECT * FROM appointments WHERE id = $1', [txt(input.appointmentId, 60)]);
      appointment = rows[0] || null;
      if (appointment && !service) service = appointment.service;
    }
    if (service && !knownServices.includes(service)) fail(400, 'Service inconnu.');
    if (!scopeAllows(ctx, service)) fail(403, 'Ce service ne fait pas partie de vos accès.');
    const id = sec.newId('enc');
    const data = { vitals: sanitizeVitals(input.vitals), ...pick(input, ENCOUNTER_FIELDS, 8000), addenda: [] };
    await db.query(
      `INSERT INTO encounters (id, patient_id, appointment_id, practitioner_id, service, status, data_enc, created_by)
       VALUES ($1,$2,$3,$4,$5,'brouillon',$6,$7)`,
      [id, patient.id, appointment ? appointment.id : null, ctx.user.id, service, cipher.encrypt(data), ctx.actor.name],
    );
    if (appointment && ['confirme', 'arrive', 'demande'].includes(appointment.status)) {
      await db.query(
        `UPDATE appointments SET status = 'en_consultation', started_at = COALESCE(started_at, now()),
           arrived_at = COALESCE(arrived_at, now()), patient_id = COALESCE(patient_id, $2), updated_at = now(), updated_by = $3 WHERE id = $1`,
        [appointment.id, patient.id, ctx.actor.name],
      );
    }
    await audit(ctx, 'consultation.ouverte', 'encounter', id, `Consultation ouverte : ${fullName(patient)} — ${service || 'sans service'}`, {
      patientId: patient.id,
    });
    return getEncounter(ctx, id, { silent: true });
  }

  async function getEncounter(ctx, id) {
    const e = await getEncounterRow(id);
    if (!scopeAllows(ctx, e.service) && e.practitioner_id !== ctx.user.id) fail(403, 'Consultation hors de vos services.');
    return encounterOut(e, await practitionerNames());
  }

  function canEditEncounter(ctx, e) {
    return e.practitioner_id === ctx.user.id || ['direction', 'superviseur'].includes(ctx.user.role);
  }

  async function updateEncounter(ctx, id, input) {
    const e = await getEncounterRow(id);
    if (!scopeAllows(ctx, e.service) && e.practitioner_id !== ctx.user.id) fail(403, 'Consultation hors de vos services.');
    if (e.status !== 'brouillon') fail(409, 'Consultation validée : ajoutez un complément plutôt que de la modifier.');
    if (!canEditEncounter(ctx, e)) fail(403, 'Seul l’auteur de la consultation peut la modifier.');
    const current = decryptSafe(e.data_enc, {}) || {};
    const next = {
      ...current,
      vitals: input.vitals !== undefined ? sanitizeVitals(input.vitals) : current.vitals || {},
      ...pick({ ...pick(current, ENCOUNTER_FIELDS, 8000), ...input }, ENCOUNTER_FIELDS, 8000),
    };
    let service = e.service;
    if (input.service !== undefined) {
      const s = txt(input.service, 80);
      if (s && !(await services()).includes(s)) fail(400, 'Service inconnu.');
      if (!scopeAllows(ctx, s)) fail(403, 'Ce service ne fait pas partie de vos accès.');
      service = s;
    }
    await db.query(`UPDATE encounters SET data_enc = $2, service = $3, updated_at = now() WHERE id = $1`, [
      id,
      cipher.encrypt(next),
      service,
    ]);
    return getEncounter(ctx, id);
  }

  async function validateEncounter(ctx, id) {
    const e = await getEncounterRow(id);
    if (e.status !== 'brouillon') fail(409, 'Consultation déjà validée.');
    if (!canEditEncounter(ctx, e)) fail(403, 'Seul l’auteur de la consultation peut la valider.');
    await db.query(
      `UPDATE encounters SET status = 'valide', validated_at = now(), validated_by = $2, updated_at = now() WHERE id = $1`,
      [id, ctx.actor.name],
    );
    if (e.appointment_id) {
      await db.query(
        `UPDATE appointments SET status = 'termine', finished_at = now(), updated_at = now(), updated_by = $2
          WHERE id = $1 AND status IN ('en_consultation','arrive','confirme')`,
        [e.appointment_id, ctx.actor.name],
      );
    }
    const p = await getPatientRow(e.patient_id);
    await audit(ctx, 'consultation.validee', 'encounter', id, `Consultation validée et verrouillée : ${fullName(p)}`, {
      patientId: e.patient_id,
    });
    return getEncounter(ctx, id);
  }

  async function addAddendum(ctx, id, text) {
    const e = await getEncounterRow(id);
    if (!scopeAllows(ctx, e.service) && e.practitioner_id !== ctx.user.id) fail(403, 'Consultation hors de vos services.');
    const clean = txt(text, 4000);
    if (!clean) fail(400, 'Le complément est vide.');
    const data = decryptSafe(e.data_enc, {}) || {};
    data.addenda = [...(data.addenda || []), { at: new Date().toISOString(), by: ctx.actor.name, text: clean }];
    await db.query(`UPDATE encounters SET data_enc = $2, updated_at = now() WHERE id = $1`, [id, cipher.encrypt(data)]);
    await audit(ctx, 'consultation.complement', 'encounter', id, 'Complément ajouté à une consultation validée', {
      patientId: e.patient_id,
    });
    return getEncounter(ctx, id);
  }

  async function deleteDraftEncounter(ctx, id) {
    const e = await getEncounterRow(id);
    if (e.status !== 'brouillon') fail(409, 'Une consultation validée ne peut pas être supprimée.');
    if (!canEditEncounter(ctx, e)) fail(403, 'Seul l’auteur peut supprimer ce brouillon.');
    await db.query('DELETE FROM encounters WHERE id = $1', [id]);
    await audit(ctx, 'consultation.brouillon_supprime', 'encounter', id, 'Brouillon de consultation supprimé', {
      patientId: e.patient_id,
    });
    return { ok: true };
  }

  /* ---------------------------------------------------------------- */
  /* Ordonnances                                                       */
  /* ---------------------------------------------------------------- */

  async function createPrescription(ctx, input) {
    const patient = await getPatientRow(txt(input.patientId, 60));
    const items = (Array.isArray(input.items) ? input.items : [])
      .map((it) => ({
        drug: txt(it.drug, 160),
        dosage: txt(it.dosage, 200),
        duration: txt(it.duration, 80),
        quantity: txt(it.quantity, 40),
      }))
      .filter((it) => it.drug)
      .slice(0, 30);
    if (!items.length) fail(400, 'Ajoutez au moins un médicament.');
    let service = txt(input.service, 80);
    let encounterId = null;
    if (input.encounterId) {
      const enc = await getEncounterRow(txt(input.encounterId, 60));
      encounterId = enc.id;
      service = service || enc.service;
    }
    if (!scopeAllows(ctx, service)) fail(403, 'Ce service ne fait pas partie de vos accès.');
    const id = sec.newId('ord');
    const number = await db.tx(async (q) => {
      const n = await nextNumber(q, `ordonnance-${new Date().getUTCFullYear()}`);
      const num = `ORD-${new Date().getUTCFullYear()}-${String(n).padStart(5, '0')}`;
      await q(
        `INSERT INTO prescriptions (id, number, patient_id, encounter_id, practitioner_id, service, data_enc, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, num, patient.id, encounterId, ctx.user.id, service, cipher.encrypt({ items, notes: txt(input.notes, 1000) }), ctx.actor.name],
      );
      return num;
    });
    await audit(ctx, 'ordonnance.creee', 'prescription', id, `Ordonnance ${number} : ${fullName(patient)} (${items.length} ligne(s))`, {
      patientId: patient.id,
    });
    return getPrescription(ctx, id, { silent: true });
  }

  async function getPrescription(ctx, id, { silent = false } = {}) {
    const rows = await db.query('SELECT * FROM prescriptions WHERE id = $1', [id]);
    const r = rows[0];
    if (!r) fail(404, 'Ordonnance introuvable.');
    if (!scopeAllows(ctx, r.service) && r.practitioner_id !== ctx.user.id) fail(403, 'Ordonnance hors de vos services.');
    const patient = await getPatientRow(r.patient_id);
    if (!silent) await audit(ctx, 'ordonnance.consultee', 'prescription', id, `Ordonnance ${r.number} ouverte / imprimée`);
    return { ...prescriptionOut(r, await practitionerNames()), patient: patientOut(patient), clinic: await getClinic() };
  }

  /* ---------------------------------------------------------------- */
  /* Examens (laboratoire & imagerie)                                  */
  /* ---------------------------------------------------------------- */

  async function createExam(ctx, input) {
    const patient = await getPatientRow(txt(input.patientId, 60));
    const category = EXAM_CATEGORIES.includes(input.category) ? input.category : 'autre';
    const label = txt(input.label, 200);
    if (!label) fail(400, 'Précisez l’examen demandé.');
    const knownServices = await services();
    let service = txt(input.service, 80);
    if (!service) service = category === 'biologie' ? 'Biologie médicale' : category === 'imagerie' ? 'Radiographie' : '';
    if (service && !knownServices.includes(service)) fail(400, 'Service inconnu.');
    const id = sec.newId('exa');
    await db.query(
      `INSERT INTO exams (id, patient_id, encounter_id, service, category, label, urgent, request_enc, requested_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        patient.id,
        input.encounterId ? txt(input.encounterId, 60) : null,
        service,
        category,
        label,
        Boolean(input.urgent),
        cipher.encrypt({ clinicalInfo: txt(input.clinicalInfo, 2000) }),
        ctx.user.id,
      ],
    );
    await audit(ctx, 'examen.demande', 'exam', id, `Examen demandé : ${label} — ${fullName(patient)}${input.urgent ? ' (URGENT)' : ''}`, {
      patientId: patient.id,
    });
    const names = await practitionerNames();
    return examOut((await db.query('SELECT * FROM exams WHERE id = $1', [id]))[0], names);
  }

  async function listExams(ctx, { status = 'ouverts' } = {}) {
    const where =
      status === 'ouverts' ? `x.status IN ('demande','en_cours')` : EXAM_STATUSES.includes(status) ? `x.status = '${status}'` : 'true';
    const rows = await db.query(
      `SELECT x.*, p.last_name, p.first_name, p.code FROM exams x JOIN patients p ON p.id = x.patient_id
        WHERE ${where} ORDER BY x.urgent DESC, x.requested_at ASC LIMIT 300`,
    );
    const names = await practitionerNames();
    return rows
      .filter((x) => examVisible(ctx, x))
      .map((x) => ({ ...examOut(x, names), patientName: fullName(x), patientCode: x.code }));
  }

  async function updateExam(ctx, id, input) {
    const rows = await db.query('SELECT * FROM exams WHERE id = $1', [id]);
    const x = rows[0];
    if (!x) fail(404, 'Examen introuvable.');
    if (!scopeAllows(ctx, x.service)) fail(403, 'Cet examen relève d’un service hors de vos accès.');
    const status = EXAM_STATUSES.includes(input.status) ? input.status : x.status;
    const hasResult = input.result !== undefined || input.conclusion !== undefined;
    const resultEnc = hasResult
      ? cipher.encrypt({ text: txt(input.result, 8000), conclusion: txt(input.conclusion, 2000) })
      : x.result_enc;
    const finalStatus = hasResult && txt(input.result, 10) ? 'resultat' : status;
    await db.query(
      `UPDATE exams SET status = $2, result_enc = $3,
         result_by = CASE WHEN $4 THEN $5 ELSE result_by END,
         result_at = CASE WHEN $4 THEN now() ELSE result_at END WHERE id = $1`,
      [id, finalStatus, resultEnc, hasResult, ctx.user.id],
    );
    await audit(ctx, hasResult ? 'examen.resultat' : 'examen.statut', 'exam', id, `${x.label} : ${hasResult ? 'résultat saisi' : `statut ${finalStatus}`}`, {
      patientId: x.patient_id,
    });
    const names = await practitionerNames();
    return examOut((await db.query('SELECT * FROM exams WHERE id = $1', [id]))[0], names);
  }

  /* ---------------------------------------------------------------- */
  /* Agenda & salle d'attente                                          */
  /* ---------------------------------------------------------------- */

  function appointmentOut(a, names) {
    const pr = names ? names.get(a.practitioner_id) : null;
    const waitMin = a.arrived_at && a.status === 'arrive' ? Math.max(0, Math.round((Date.now() - new Date(a.arrived_at)) / 60000)) : null;
    return {
      id: a.id,
      patientId: a.patient_id,
      patientCode: a.patient_code || null,
      hasAllergy: Boolean(a.has_allergy),
      name: a.name,
      phone: a.phone,
      service: a.service,
      practitionerId: a.practitioner_id,
      practitionerName: pr ? pr.name : '',
      practitionerColor: pr ? pr.color : '',
      date: a.date,
      time: a.time,
      durationMin: a.duration_min,
      status: a.status,
      source: a.source,
      reason: a.reason,
      notes: a.notes,
      arrivedAt: iso(a.arrived_at),
      startedAt: iso(a.started_at),
      finishedAt: iso(a.finished_at),
      waitMin,
      invoiceId: a.invoice_id || null,
      invoiceStatus: a.invoice_status || null,
      cancelledReason: a.cancelled_reason || '',
      createdAt: iso(a.created_at),
      createdBy: a.created_by || '',
    };
  }

  const APPT_SELECT = `SELECT a.*, p.code AS patient_code, p.has_allergy,
      (SELECT i.id FROM invoices i WHERE i.appointment_id = a.id AND i.status <> 'annulee' ORDER BY i.created_at DESC LIMIT 1) AS invoice_id,
      (SELECT i.status FROM invoices i WHERE i.appointment_id = a.id AND i.status <> 'annulee' ORDER BY i.created_at DESC LIMIT 1) AS invoice_status
    FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id`;

  async function listAppointments(ctx, { date, from, to, practitionerId, status, patientId } = {}) {
    const params = [];
    const cond = [];
    const d = ymd(date);
    if (d) {
      params.push(d);
      cond.push(`a.date = $${params.length}`);
    } else {
      const f = ymd(from);
      const t = ymd(to);
      if (f) {
        params.push(f);
        cond.push(`a.date >= $${params.length}`);
      }
      if (t) {
        params.push(t);
        cond.push(`a.date <= $${params.length}`);
      }
    }
    if (practitionerId) {
      params.push(txt(practitionerId, 60));
      cond.push(`a.practitioner_id = $${params.length}`);
    }
    if (status && APPOINTMENT_STATUSES.includes(status)) {
      params.push(status);
      cond.push(`a.status = $${params.length}`);
    }
    if (patientId) {
      params.push(txt(patientId, 60));
      cond.push(`a.patient_id = $${params.length}`);
    }
    const rows = await db.query(
      `${APPT_SELECT} ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}
       ORDER BY a.date ASC NULLS LAST, a.time ASC NULLS LAST, a.created_at ASC LIMIT 500`,
      params,
    );
    const names = await practitionerNames();
    return rows.filter((a) => scopeAllows(ctx, a.service)).map((a) => appointmentOut(a, names));
  }

  async function getAppointmentRow(id) {
    const rows = await db.query(`${APPT_SELECT} WHERE a.id = $1`, [id]);
    if (!rows[0]) fail(404, 'Rendez-vous introuvable.');
    return rows[0];
  }

  async function sanitizeAppointment(input, existing = {}) {
    const knownServices = await services();
    const service = input.service !== undefined ? txt(input.service, 80) : existing.service || '';
    if (service && !knownServices.includes(service)) fail(400, 'Service inconnu.');
    let practitionerId = input.practitionerId !== undefined ? txt(input.practitionerId, 60) || null : existing.practitioner_id || null;
    if (practitionerId) {
      const pr = await db.query(`SELECT id FROM users WHERE id = $1 AND is_practitioner = true`, [practitionerId]);
      if (!pr.length) practitionerId = null;
    }
    return {
      name: input.name !== undefined ? txt(input.name, 140) : existing.name || '',
      phone: input.phone !== undefined ? txt(input.phone, 30) : existing.phone || '',
      service,
      practitioner_id: practitionerId,
      date: input.date !== undefined ? ymd(input.date) : existing.date || null,
      time: input.time !== undefined ? hm(input.time) : existing.time || null,
      duration_min: input.durationMin !== undefined ? int(input.durationMin, { min: 5, max: 240, def: 20 }) : existing.duration_min || 20,
      reason: input.reason !== undefined ? txt(input.reason, 500) : existing.reason || '',
      notes: input.notes !== undefined ? txt(input.notes, 1000) : existing.notes || '',
    };
  }

  async function createAppointment(ctx, input) {
    let patient = null;
    if (input.patientId) patient = await getPatientRow(txt(input.patientId, 60));
    const data = await sanitizeAppointment(input);
    if (patient) {
      data.name = fullName(patient);
      data.phone = data.phone || patient.phone;
    }
    if (!data.name) fail(400, 'Indiquez le patient.');
    if (!scopeAllows(ctx, data.service)) fail(403, 'Ce service ne fait pas partie de vos accès.');
    const walkIn = Boolean(input.walkIn);
    if (walkIn) data.date = todayYmd();
    if (!data.date) fail(400, 'Indiquez la date du rendez-vous.');
    const source = APPOINTMENT_SOURCES.includes(input.source) ? input.source : walkIn ? 'accueil' : 'telephone';
    const id = sec.newId('rdv');
    await db.query(
      `INSERT INTO appointments (id, patient_id, name, phone, service, practitioner_id, date, time, duration_min, status, source,
         reason, notes, arrived_at, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15)`,
      [
        id,
        patient ? patient.id : null,
        data.name,
        data.phone,
        data.service,
        data.practitioner_id,
        data.date,
        data.time,
        data.duration_min,
        walkIn ? 'arrive' : 'confirme',
        source,
        data.reason,
        data.notes,
        walkIn ? new Date().toISOString() : null,
        ctx.actor.name,
      ],
    );
    await audit(
      ctx,
      walkIn ? 'agenda.arrivee' : 'agenda.rdv_cree',
      'appointment',
      id,
      `${walkIn ? 'Arrivée sans rendez-vous' : 'Rendez-vous'} : ${data.name} — ${data.service || 'service à préciser'} le ${data.date}${data.time ? ` à ${data.time}` : ''}`,
    );
    return appointmentOut(await getAppointmentRow(id), await practitionerNames());
  }

  async function updateAppointment(ctx, id, input) {
    const a = await getAppointmentRow(id);
    if (!scopeAllows(ctx, a.service)) fail(403, 'Rendez-vous hors de vos services.');
    const data = await sanitizeAppointment(input, a);
    if (!scopeAllows(ctx, data.service)) fail(403, 'Ce service ne fait pas partie de vos accès.');
    let patientId = a.patient_id;
    if (input.patientId !== undefined) {
      if (input.patientId) {
        const p = await getPatientRow(txt(input.patientId, 60));
        patientId = p.id;
        data.name = fullName(p);
        data.phone = data.phone || p.phone;
      } else patientId = null;
    }
    await db.query(
      `UPDATE appointments SET patient_id=$2, name=$3, phone=$4, service=$5, practitioner_id=$6, date=$7, time=$8,
         duration_min=$9, reason=$10, notes=$11, updated_at=now(), updated_by=$12 WHERE id=$1`,
      [id, patientId, data.name, data.phone, data.service, data.practitioner_id, data.date, data.time, data.duration_min, data.reason, data.notes, ctx.actor.name],
    );
    await audit(ctx, 'agenda.rdv_modifie', 'appointment', id, `Rendez-vous modifié : ${data.name} — ${data.date || 'date à fixer'}${data.time ? ` ${data.time}` : ''}`);
    return appointmentOut(await getAppointmentRow(id), await practitionerNames());
  }

  const STATUS_LABELS = {
    demande: 'demande à confirmer',
    confirme: 'confirmé',
    arrive: 'arrivé en salle d’attente',
    en_consultation: 'en consultation',
    termine: 'terminé',
    annule: 'annulé',
    absent: 'absent',
  };

  async function setAppointmentStatus(ctx, id, status, reason) {
    if (!APPOINTMENT_STATUSES.includes(status)) fail(400, 'Statut invalide.');
    const a = await getAppointmentRow(id);
    if (!scopeAllows(ctx, a.service)) fail(403, 'Rendez-vous hors de vos services.');
    if (status === 'confirme' && !a.date) fail(400, 'Fixez d’abord une date pour confirmer.');
    const ts = {
      arrive: ', arrived_at = COALESCE(arrived_at, now())',
      en_consultation: ', started_at = COALESCE(started_at, now()), arrived_at = COALESCE(arrived_at, now())',
      termine: ', finished_at = COALESCE(finished_at, now())',
    }[status] || '';
    await db.query(
      `UPDATE appointments SET status = $2, cancelled_reason = $3, updated_at = now(), updated_by = $4 ${ts} WHERE id = $1`,
      [id, status, status === 'annule' ? txt(reason, 300) : a.cancelled_reason, ctx.actor.name],
    );
    await audit(ctx, 'agenda.statut', 'appointment', id, `${a.name} : ${STATUS_LABELS[status]}${reason ? ` (${txt(reason, 120)})` : ''}`);
    return appointmentOut(await getAppointmentRow(id), await practitionerNames());
  }

  async function board(ctx, date) {
    const d = ymd(date) || todayYmd();
    const list = await listAppointments(ctx, { date: d });
    const columns = { a_venir: [], attente: [], consultation: [], a_encaisser: [], sortis: [], annules: [] };
    for (const a of list) {
      if (a.status === 'confirme' || a.status === 'demande') columns.a_venir.push(a);
      else if (a.status === 'arrive') columns.attente.push(a);
      else if (a.status === 'en_consultation') columns.consultation.push(a);
      else if (a.status === 'termine' && (!a.invoiceId || a.invoiceStatus !== 'payee')) columns.a_encaisser.push(a);
      else if (a.status === 'termine') columns.sortis.push(a);
      else columns.annules.push(a);
    }
    columns.attente.sort((x, y) => new Date(x.arrivedAt) - new Date(y.arrivedAt));
    const waits = columns.attente.map((a) => a.waitMin || 0);
    return {
      date: d,
      columns,
      stats: {
        total: list.length,
        attente: columns.attente.length,
        attenteMoyenne: waits.length ? Math.round(waits.reduce((s, v) => s + v, 0) / waits.length) : 0,
        attenteMax: waits.length ? Math.max(...waits) : 0,
        vus: columns.a_encaisser.length + columns.sortis.length,
      },
    };
  }

  /* ---------------------------------------------------------------- */
  /* Demandes du site public                                           */
  /* ---------------------------------------------------------------- */

  async function publicAppointmentRequest(input, ip) {
    const name = txt(input && input.name, 140);
    const phone = txt(input && input.phone, 30);
    if (!name || !phone) fail(400, 'Le nom et le téléphone sont obligatoires.');
    const knownServices = await services();
    const wanted = txt(input.specialty || input.service, 80);
    const service = knownServices.includes(wanted) ? wanted : '';
    const id = sec.newId('rdv');
    const reason = [txt(input.message, 500), !service && wanted ? `Service demandé : ${wanted}` : ''].filter(Boolean).join(' — ');
    await db.query(
      `INSERT INTO appointments (id, name, phone, service, date, status, source, reason, created_by)
       VALUES ($1,$2,$3,$4,$5,'demande',$6,$7,'Site web')`,
      [id, name, phone, service, ymd(input.date), input.source === 'whatsapp' ? 'whatsapp' : 'site', reason],
    );
    await appendAudit(db, {
      actor: { name: 'Site web', role: 'public' },
      action: 'demande.rdv_en_ligne',
      entity: 'appointment',
      entityId: id,
      summary: `Demande de rendez-vous en ligne : ${name} — ${service || wanted || 'service non précisé'}`,
      ip,
    });
    return { id };
  }

  async function publicQuoteRequest(input, ip) {
    const name = txt(input && input.name, 140);
    const phone = txt(input && input.phone, 30);
    if (!name || !phone) fail(400, 'Le nom et le téléphone sont obligatoires.');
    const id = sec.newId('dem');
    await db.query(
      `INSERT INTO site_requests (id, kind, name, phone, email, payload) VALUES ($1,'devis_optique',$2,$3,$4,$5::jsonb)`,
      [id, name, phone, txt(input.email, 160), JSON.stringify({ fileName: txt(input.fileName, 200) })],
    );
    await appendAudit(db, {
      actor: { name: 'Site web', role: 'public' },
      action: 'demande.devis_optique',
      entity: 'site_request',
      entityId: id,
      summary: `Demande de devis optique : ${name}`,
      ip,
    });
    return { id };
  }

  async function listRequests(ctx, { includeArchived = false } = {}) {
    const rdv = (
      await db.query(`${APPT_SELECT} WHERE a.status = 'demande' ORDER BY a.created_at DESC LIMIT 200`)
    ).filter((a) => scopeAllows(ctx, a.service) || !a.service);
    const others = await db.query(
      `SELECT * FROM site_requests ${includeArchived ? '' : `WHERE status <> 'archive'`} ORDER BY created_at DESC LIMIT 200`,
    );
    const names = await practitionerNames();
    return {
      appointments: rdv.map((a) => appointmentOut(a, names)),
      quotes: others.map((r) => ({
        id: r.id,
        kind: r.kind,
        name: r.name,
        phone: r.phone,
        email: r.email,
        fileName: r.payload && r.payload.fileName ? r.payload.fileName : '',
        status: r.status,
        notes: r.notes,
        createdAt: iso(r.created_at),
        handledBy: r.handled_by || '',
        handledAt: iso(r.handled_at),
      })),
    };
  }

  async function updateRequest(ctx, id, input) {
    const rows = await db.query('SELECT * FROM site_requests WHERE id = $1', [id]);
    if (!rows[0]) fail(404, 'Demande introuvable.');
    const status = REQUEST_STATUSES.includes(input.status) ? input.status : rows[0].status;
    await db.query(
      `UPDATE site_requests SET status = $2, notes = $3, handled_by = $4, handled_at = now() WHERE id = $1`,
      [id, status, input.notes !== undefined ? txt(input.notes, 1000) : rows[0].notes, ctx.actor.name],
    );
    await audit(ctx, 'demande.traitee', 'site_request', id, `Demande de ${rows[0].name} : ${status}`);
    return { ok: true };
  }

  /* ---------------------------------------------------------------- */
  /* Tarifs & paramètres                                               */
  /* ---------------------------------------------------------------- */

  async function listTariffs({ all = false } = {}) {
    const rows = await db.query(`SELECT * FROM tariffs ${all ? '' : 'WHERE active = true'} ORDER BY category, name`);
    return rows.map((t) => ({ id: t.id, code: t.code, name: t.name, category: t.category, price: t.price, active: t.active }));
  }

  async function saveTariff(ctx, id, input) {
    const name = txt(input.name, 120);
    const category = txt(input.category, 80) || 'Consultations';
    const price = int(input.price, { min: 0, max: 50_000_000 });
    if (!name) fail(400, 'Le libellé est obligatoire.');
    if (id) {
      const rows = await db.query('SELECT * FROM tariffs WHERE id = $1', [id]);
      if (!rows[0]) fail(404, 'Tarif introuvable.');
      await db.query(`UPDATE tariffs SET name=$2, category=$3, price=$4, active=$5, updated_at=now() WHERE id=$1`, [
        id,
        name,
        category,
        price,
        input.active !== undefined ? Boolean(input.active) : rows[0].active,
      ]);
      await audit(ctx, 'parametres.tarif', 'tariff', id, `Tarif ${rows[0].code} : ${name} — ${rows[0].price} → ${price} FCFA`);
      return { id };
    }
    const code = txt(input.code, 20).toUpperCase() || `PMS-${sec.randomToken(3).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
    const newId = sec.newId('tar');
    try {
      await db.query(`INSERT INTO tariffs (id, code, name, category, price) VALUES ($1,$2,$3,$4,$5)`, [newId, code, name, category, price]);
    } catch {
      fail(409, 'Ce code tarif existe déjà.');
    }
    await audit(ctx, 'parametres.tarif', 'tariff', newId, `Nouveau tarif ${code} : ${name} — ${price} FCFA`);
    return { id: newId };
  }

  async function updateClinic(ctx, input) {
    const current = await getClinic();
    const list = (v, max) =>
      Array.isArray(v)
        ? [...new Set(v.map((s) => txt(s, max)).filter(Boolean))]
        : null;
    const next = {
      ...current,
      name: txt(input.name ?? current.name, 120) || current.name,
      tagline: txt(input.tagline ?? current.tagline, 160),
      address: txt(input.address ?? current.address, 200),
      phones: list(input.phones, 30) || current.phones,
      email: txt(input.email ?? current.email, 160),
      ninea: txt(input.ninea ?? current.ninea, 40),
      receiptFooter: txt(input.receiptFooter ?? current.receiptFooter, 200),
      receiptPaper: ['80', '58'].includes(String(input.receiptPaper ?? current.receiptPaper)) ? String(input.receiptPaper ?? current.receiptPaper) : '80',
      services: list(input.services, 80) || current.services,
      insurers: list(input.insurers, 80) || current.insurers,
    };
    if (!next.services.length) fail(400, 'Gardez au moins un service.');
    await setSetting('clinic', next, ctx.actor.name);
    await audit(ctx, 'parametres.clinique', 'settings', 'clinic', 'Informations de la clinique modifiées');
    return next;
  }

  async function practitioners() {
    const rows = await db.query(
      `SELECT id, name, title, color, services FROM users WHERE is_practitioner = true AND status = 'actif' ORDER BY name`,
    );
    return rows.map((r) => ({ id: r.id, name: r.name, title: r.title, color: r.color, services: r.services }));
  }

  /* ---------------------------------------------------------------- */
  /* Caisse & facturation                                              */
  /* ---------------------------------------------------------------- */

  function invoiceOut(i, payments = []) {
    return {
      id: i.id,
      number: i.number,
      patientId: i.patient_id,
      patientName: i.patient_name,
      patientCode: i.patient_code || null,
      appointmentId: i.appointment_id,
      date: i.date,
      items: i.items,
      subtotal: i.subtotal,
      discount: i.discount,
      insurer: i.insurer,
      insuranceRate: i.insurance_rate,
      insuranceAmount: i.insurance_amount,
      total: i.total,
      paid: i.paid,
      balance: Math.max(0, i.total - i.paid),
      status: i.status,
      notes: i.notes,
      createdAt: iso(i.created_at),
      createdBy: i.created_by || '',
      cancelledAt: iso(i.cancelled_at),
      cancelledBy: i.cancelled_by || '',
      cancelledReason: i.cancelled_reason || '',
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        method: p.method,
        methodLabel: P.PAYMENT_METHODS[p.method] || p.method,
        reference: p.reference,
        at: iso(p.at),
        by: p.by_name,
        cancelled: p.cancelled,
      })),
    };
  }

  function statusFor(total, paid) {
    if (paid >= total) return 'payee';
    if (paid > 0) return 'partielle';
    return 'impayee';
  }

  async function createInvoice(ctx, input) {
    let patient = null;
    if (input.patientId) patient = await getPatientRow(txt(input.patientId, 60));
    const patientName = patient ? fullName(patient) : txt(input.patientName, 140);
    if (!patientName) fail(400, 'Indiquez le patient.');
    const tariffs = new Map((await listTariffs({ all: true })).map((t) => [t.id, t]));
    const items = [];
    for (const raw of Array.isArray(input.items) ? input.items.slice(0, 40) : []) {
      const qty = int(raw.qty, { min: 1, max: 100, def: 1 });
      if (raw.tariffId) {
        const t = tariffs.get(raw.tariffId);
        if (!t) fail(400, 'Acte inconnu dans la facture.');
        const unit = raw.unitPrice !== undefined && raw.unitPrice !== '' ? int(raw.unitPrice, { min: 0, max: 50_000_000 }) : t.price;
        items.push({ tariffId: t.id, code: t.code, label: t.name, category: t.category, qty, unitPrice: unit, amount: unit * qty });
      } else {
        const label = txt(raw.label, 160);
        const unit = int(raw.unitPrice, { min: 0, max: 50_000_000 });
        if (!label) continue;
        items.push({ tariffId: null, code: 'LIBRE', label, category: 'Autre', qty, unitPrice: unit, amount: unit * qty });
      }
    }
    if (!items.length) fail(400, 'Ajoutez au moins un acte à la facture.');
    const subtotal = items.reduce((s, it) => s + it.amount, 0);
    const discount = Math.min(subtotal, int(input.discount, { min: 0, max: subtotal }));
    const insuranceRate = int(input.insuranceRate ?? (patient ? patient.coverage_rate : 0), { min: 0, max: 100 });
    const insurer = txt(input.insurer ?? (patient ? patient.insurer : ''), 120);
    const insuranceAmount = Math.round(((subtotal - discount) * insuranceRate) / 100);
    const total = subtotal - discount - insuranceAmount;
    const payment = input.payment && int(input.payment.amount) > 0 ? input.payment : null;
    const method = payment && P.PAYMENT_METHODS[payment.method] ? payment.method : 'especes';
    const paidNow = payment ? Math.min(total, int(payment.amount)) : 0;
    let appointmentId = null;
    if (input.appointmentId) {
      const a = await db.query('SELECT id FROM appointments WHERE id = $1', [txt(input.appointmentId, 60)]);
      appointmentId = a[0] ? a[0].id : null;
    }
    const id = sec.newId('fac');
    const year = new Date().getUTCFullYear();
    const number = await db.tx(async (q) => {
      const n = await nextNumber(q, `facture-${year}`);
      const num = `FAC-${year}-${String(n).padStart(6, '0')}`;
      await q(
        `INSERT INTO invoices (id, number, patient_id, patient_name, appointment_id, date, items, subtotal, discount, insurer,
           insurance_rate, insurance_amount, total, paid, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          id,
          num,
          patient ? patient.id : null,
          patientName,
          appointmentId,
          todayYmd(),
          JSON.stringify(items),
          subtotal,
          discount,
          insurer,
          insuranceRate,
          insuranceAmount,
          total,
          paidNow,
          total === 0 ? 'payee' : statusFor(total, paidNow),
          txt(input.notes, 500),
          ctx.actor.name,
        ],
      );
      if (paidNow > 0) {
        await q(
          `INSERT INTO payments (id, invoice_id, amount, method, reference, by_user, by_name) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [sec.newId('pay'), id, paidNow, method, txt(payment.reference, 80), ctx.user.id, ctx.actor.name],
        );
      }
      return num;
    });
    await audit(ctx, 'caisse.facture', 'invoice', id, `Facture ${number} : ${patientName} — ${total} FCFA (encaissé ${paidNow})`, {
      total,
      paid: paidNow,
      method: paidNow ? method : null,
    });
    return getInvoice(ctx, id);
  }

  async function getInvoice(ctx, id) {
    const rows = await db.query(
      `SELECT i.*, p.code AS patient_code FROM invoices i LEFT JOIN patients p ON p.id = i.patient_id WHERE i.id = $1`,
      [id],
    );
    if (!rows[0]) fail(404, 'Facture introuvable.');
    const payments = await db.query('SELECT * FROM payments WHERE invoice_id = $1 ORDER BY at ASC', [id]);
    return { ...invoiceOut(rows[0], payments), clinic: await getClinic() };
  }

  async function addPayment(ctx, id, input) {
    const inv = await getInvoice(ctx, id);
    if (inv.status === 'annulee') fail(409, 'Facture annulée.');
    const amount = int(input.amount, { min: 0 });
    if (amount <= 0) fail(400, 'Montant invalide.');
    // Séjour en cours : on accepte une avance jusqu'au montant prévu du séjour.
    const stay = (await db.query(`SELECT * FROM hospitalizations WHERE invoice_id = $1 AND status = 'en_cours'`, [id]))[0];
    const cap = stay
      ? Math.max(inv.balance, Math.round(Math.max(1, dayDiff(dstr(stay.admitted_on), dstr(stay.planned_end)) + 1) * stay.daily_rate * (100 - stay.insurance_rate) / 100) - inv.paid)
      : inv.balance;
    if (amount > cap) fail(400, stay ? `Avance maximale pour ce séjour : ${cap} FCFA.` : `Le reste à payer est de ${inv.balance} FCFA.`);
    const method = P.PAYMENT_METHODS[input.method] ? input.method : 'especes';
    await db.tx(async (q) => {
      await q(`INSERT INTO payments (id, invoice_id, amount, method, reference, by_user, by_name) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
        sec.newId('pay'),
        id,
        amount,
        method,
        txt(input.reference, 80),
        ctx.user.id,
        ctx.actor.name,
      ]);
      const paid = inv.paid + amount;
      await q(`UPDATE invoices SET paid = $2, status = $3 WHERE id = $1`, [id, paid, statusFor(inv.total, paid)]);
    });
    await audit(ctx, 'caisse.encaissement', 'invoice', id, `Encaissement ${amount} FCFA (${P.PAYMENT_METHODS[method]}) sur ${inv.number}`, {
      amount,
      method,
    });
    return getInvoice(ctx, id);
  }

  async function cancelInvoice(ctx, id, reason) {
    const inv = await getInvoice(ctx, id);
    if (inv.status === 'annulee') fail(409, 'Facture déjà annulée.');
    const why = txt(reason, 300);
    if (!why) fail(400, 'Le motif d’annulation est obligatoire.');
    await db.tx(async (q) => {
      await q(
        `UPDATE invoices SET status = 'annulee', cancelled_at = now(), cancelled_by = $2, cancelled_reason = $3 WHERE id = $1`,
        [id, ctx.actor.name, why],
      );
      await q(`UPDATE payments SET cancelled = true WHERE invoice_id = $1`, [id]);
    });
    await audit(ctx, 'caisse.annulation', 'invoice', id, `Facture ${inv.number} annulée (${inv.total} FCFA) — motif : ${why}`);
    return getInvoice(ctx, id);
  }

  async function listInvoices(ctx, { date, from, to, status, q, patientId, limit = 200 } = {}) {
    const params = [];
    const cond = [];
    const d = ymd(date);
    if (d) {
      params.push(d);
      cond.push(`i.date = $${params.length}`);
    }
    if (ymd(from)) {
      params.push(ymd(from));
      cond.push(`i.date >= $${params.length}`);
    }
    if (ymd(to)) {
      params.push(ymd(to));
      cond.push(`i.date <= $${params.length}`);
    }
    if (status === 'ouvertes') cond.push(`i.status IN ('impayee','partielle')`);
    else if (['payee', 'partielle', 'impayee', 'annulee'].includes(status)) {
      params.push(status);
      cond.push(`i.status = $${params.length}`);
    }
    if (patientId) {
      params.push(txt(patientId, 60));
      cond.push(`i.patient_id = $${params.length}`);
    }
    if (q) {
      params.push(`%${sec.normalizeSearch(q)}%`);
      cond.push(`(lower(i.number) LIKE $${params.length} OR lower(i.patient_name) LIKE $${params.length})`);
    }
    params.push(Math.min(500, int(limit, { min: 1, max: 500, def: 200 })));
    const rows = await db.query(
      `SELECT i.*, p.code AS patient_code FROM invoices i LEFT JOIN patients p ON p.id = i.patient_id
        ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY i.created_at DESC LIMIT $${params.length}`,
      params,
    );
    return rows.map((i) => invoiceOut(i));
  }

  /* ---------------------------------------------------------------- */
  /* Dépenses & finances                                               */
  /* ---------------------------------------------------------------- */

  async function listExpenses(ctx, { month, from, to } = {}) {
    let start;
    let end;
    if (ymd(from) || ymd(to)) {
      const per = reportPeriod({ from, to });
      ({ start, end } = per);
    } else {
      ({ start, end } = monthRange(ym(month) || todayYmd().slice(0, 7)));
    }
    const rows = await db.query(
      `SELECT * FROM expenses WHERE date >= $1 AND date < $2 ORDER BY date DESC, created_at DESC`,
      [start, end],
    );
    return rows.map((e) => ({
      id: e.id,
      date: e.date,
      category: e.category,
      label: e.label,
      amount: e.amount,
      method: e.method,
      methodLabel: P.PAYMENT_METHODS[e.method] || e.method,
      supplier: e.supplier,
      createdBy: e.created_by,
      cancelled: Boolean(e.cancelled_at),
      cancelledBy: e.cancelled_by || '',
    }));
  }

  async function createExpense(ctx, input) {
    const label = txt(input.label, 200);
    const amount = int(input.amount, { min: 0, max: 1_000_000_000 });
    if (!label || amount <= 0) fail(400, 'Libellé et montant obligatoires.');
    const category = P.EXPENSE_CATEGORIES.includes(input.category) ? input.category : 'Autres charges';
    const id = sec.newId('dep');
    await db.query(
      `INSERT INTO expenses (id, date, category, label, amount, method, supplier, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, ymd(input.date) || todayYmd(), category, label, amount, P.PAYMENT_METHODS[input.method] ? input.method : 'especes', txt(input.supplier, 120), ctx.actor.name],
    );
    await audit(ctx, 'finances.depense', 'expense', id, `Dépense : ${label} — ${amount} FCFA (${category})`);
    return { id };
  }

  async function cancelExpense(ctx, id) {
    const rows = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (!rows[0]) fail(404, 'Dépense introuvable.');
    if (rows[0].cancelled_at) fail(409, 'Dépense déjà annulée.');
    await db.query(`UPDATE expenses SET cancelled_at = now(), cancelled_by = $2 WHERE id = $1`, [id, ctx.actor.name]);
    await audit(ctx, 'finances.depense_annulee', 'expense', id, `Dépense annulée : ${rows[0].label} — ${rows[0].amount} FCFA`);
    return { ok: true };
  }

  async function financeSummary(ctx, { month } = {}) {
    const m = ym(month) || todayYmd().slice(0, 7);
    const { start, end } = monthRange(m);
    const [y, mo] = m.split('-').map(Number);
    const prevMonth = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
    const prev = monthRange(prevMonth);
    const q = (sql, params) => db.query(sql, params);
    const [payByMethod, payByDay, billed, prevRevenue, expByCat, prevExp, topServices, unpaid, insurance] = await Promise.all([
      q(
        `SELECT method, sum(amount)::int AS total, count(*)::int AS n FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY method ORDER BY total DESC`,
        [start, end],
      ),
      q(
        `SELECT to_char(at, 'YYYY-MM-DD') AS day, sum(amount)::int AS total FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY day ORDER BY day`,
        [start, end],
      ),
      q(
        `SELECT count(*)::int AS n, coalesce(sum(total),0)::int AS total, coalesce(sum(subtotal),0)::int AS gross,
                coalesce(sum(discount),0)::int AS discount
           FROM invoices WHERE status <> 'annulee' AND date >= $1 AND date < $2`,
        [start, end],
      ),
      q(`SELECT coalesce(sum(amount),0)::int AS total FROM payments WHERE cancelled = false AND at >= $1::date AND at < $2::date`, [
        prev.start,
        prev.end,
      ]),
      q(
        `SELECT category, sum(amount)::int AS total FROM expenses WHERE cancelled_at IS NULL AND date >= $1 AND date < $2
          GROUP BY category ORDER BY total DESC`,
        [start, end],
      ),
      q(`SELECT coalesce(sum(amount),0)::int AS total FROM expenses WHERE cancelled_at IS NULL AND date >= $1 AND date < $2`, [
        prev.start,
        prev.end,
      ]),
      q(
        `SELECT it->>'label' AS label, sum((it->>'amount')::int)::int AS total, sum((it->>'qty')::int)::int AS qty
           FROM invoices i, jsonb_array_elements(i.items) it
          WHERE i.status <> 'annulee' AND i.date >= $1 AND i.date < $2
          GROUP BY label ORDER BY total DESC LIMIT 10`,
        [start, end],
      ),
      q(
        `SELECT count(*)::int AS n, coalesce(sum(total - paid),0)::int AS total FROM invoices WHERE status IN ('impayee','partielle')`,
      ),
      q(
        `SELECT insurer, sum(insurance_amount)::int AS total, count(*)::int AS n FROM invoices
          WHERE status <> 'annulee' AND insurance_amount > 0 AND date >= $1 AND date < $2 GROUP BY insurer ORDER BY total DESC`,
        [start, end],
      ),
    ]);
    const revenue = payByMethod.reduce((s, r) => s + r.total, 0);
    const expenses = expByCat.reduce((s, r) => s + r.total, 0);
    return {
      month: m,
      revenue,
      expenses,
      net: revenue - expenses,
      previous: { month: prevMonth, revenue: prevRevenue[0].total, expenses: prevExp[0].total },
      invoices: billed[0],
      byMethod: payByMethod.map((r) => ({ ...r, label: P.PAYMENT_METHODS[r.method] || r.method })),
      byDay: payByDay,
      expensesByCategory: expByCat,
      topServices,
      unpaid: unpaid[0],
      insurance,
    };
  }

  /** Tableau de bord financier (inspiré de l'ancien « Espace Clinique & Finance »). */
  async function financeBoard(ctx, { month } = {}) {
    await accrueHospitalizations();
    const m = ym(month) || todayYmd().slice(0, 7);
    const summary = await financeSummary(ctx, { month: m });
    const { start, end } = monthRange(m);
    const [y, mo] = m.split('-').map(Number);
    const trendStart = new Date(Date.UTC(y, mo - 6, 1)).toISOString().slice(0, 10);
    const today = todayYmd();
    const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    const q = (sql, params) => db.query(sql, params);
    const [revTrend, expTrend, expByDay, poles, passages, todayPay, todayExp, todayInv, unpaidList, insuranceOpen] = await Promise.all([
      q(`SELECT to_char(at, 'YYYY-MM') AS month, sum(amount)::int AS total FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY month`, [trendStart, end]),
      q(`SELECT to_char(date, 'YYYY-MM') AS month, sum(amount)::int AS total FROM expenses
          WHERE cancelled_at IS NULL AND date >= $1 AND date < $2 GROUP BY month`, [trendStart, end]),
      q(`SELECT to_char(date, 'YYYY-MM-DD') AS day, sum(amount)::int AS total FROM expenses
          WHERE cancelled_at IS NULL AND date >= $1 AND date < $2 GROUP BY day`, [start, end]),
      q(`SELECT coalesce(nullif(it->>'category',''), 'Autre') AS pole, sum((it->>'amount')::int)::int AS total, sum((it->>'qty')::int)::int AS qty
           FROM invoices i, jsonb_array_elements(i.items) it
          WHERE i.status <> 'annulee' AND i.date >= $1 AND i.date < $2 GROUP BY pole ORDER BY total DESC`, [start, end]),
      q(`SELECT count(*)::int AS n, count(DISTINCT coalesce(patient_id, patient_name))::int AS patients,
                coalesce(sum((SELECT sum((it->>'qty')::int) FROM jsonb_array_elements(items) it)),0)::int AS actes
           FROM invoices WHERE status <> 'annulee' AND date >= $1 AND date < $2`, [start, end]),
      q(`SELECT coalesce(sum(amount),0)::int AS total FROM payments WHERE cancelled = false AND at >= $1::date AND at < $2::date`, [today, tomorrow]),
      q(`SELECT coalesce(sum(amount),0)::int AS total, count(*)::int AS n FROM expenses WHERE cancelled_at IS NULL AND date = $1`, [today]),
      q(`SELECT count(*)::int AS n FROM invoices WHERE status <> 'annulee' AND date = $1`, [today]),
      q(`SELECT id, number, patient_name, date, total, paid, status FROM invoices
          WHERE status IN ('impayee','partielle') ORDER BY date ASC LIMIT 6`),
      q(`SELECT insurer, sum(insurance_amount)::int AS total, count(*)::int AS n FROM invoices
          WHERE status <> 'annulee' AND insurance_amount > 0 AND date >= $1 AND date < $2 GROUP BY insurer ORDER BY total DESC LIMIT 6`,
        [trendStart, end]),
    ]);
    const months = [];
    for (let i = 5; i >= 0; i--) months.push(new Date(Date.UTC(y, mo - 1 - i, 1)).toISOString().slice(0, 7));
    const pick = (rows, k) => (rows.find((r) => r.month === k) || { total: 0 }).total;
    const trend = months.map((k) => {
      const revenue = pick(revTrend, k);
      const expenses = pick(expTrend, k);
      return { month: k, revenue, expenses, net: revenue - expenses };
    });
    const days = [];
    for (let d = Date.parse(`${start}T00:00:00Z`); d < Date.parse(`${end}T00:00:00Z`); d += 86400000) {
      const day = new Date(d).toISOString().slice(0, 10);
      if (day > today) break;
      const revenue = (summary.byDay.find((r) => r.day === day) || { total: 0 }).total;
      const expenses = (expByDay.find((r) => r.day === day) || { total: 0 }).total;
      days.push({ day, revenue, expenses, net: revenue - expenses });
    }
    const p = passages[0];
    const billedTotal = summary.invoices.total;
    return {
      month: m,
      summary,
      recovery: billedTotal ? Math.min(100, Math.round((summary.revenue / billedTotal) * 100)) : 0,
      margin: summary.revenue ? Math.round((summary.net / summary.revenue) * 100) : 0,
      passages: { n: p.n, patients: p.patients, actes: p.actes, basket: p.n ? Math.round(billedTotal / p.n) : 0 },
      leader: poles[0] ? { pole: poles[0].pole, total: poles[0].total, share: billedTotal ? Math.round((poles[0].total / Math.max(1, poles.reduce((s, r) => s + r.total, 0))) * 100) : 0 } : null,
      topService: summary.topServices[0] || null,
      trend,
      days,
      poles,
      today: {
        date: today,
        entries: todayPay[0].total,
        expenses: todayExp[0].total,
        expensesCount: todayExp[0].n,
        net: todayPay[0].total - todayExp[0].total,
        passages: todayInv[0].n,
      },
      unpaid: {
        ...summary.unpaid,
        items: unpaidList.map((r) => ({ id: r.id, number: r.number, patientName: r.patient_name, date: r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date).slice(0, 10), remaining: r.total - r.paid, status: r.status })),
      },
      insurers: insuranceOpen.map((r) => ({ insurer: r.insurer || 'Assurance', total: r.total, n: r.n })),
    };
  }

  /**
   * Bilan sur une période libre (mois, année ou dates choisies) : chiffres clés, évolution,
   * comparaison avec la période précédente de même durée, répartitions et listes détaillées.
   */
  function reportPeriod({ from, to } = {}) {
    const today = todayYmd();
    let start = ymd(from);
    let last = ymd(to);
    if (!start && !last) {
      start = `${today.slice(0, 7)}-01`;
      last = today;
    }
    if (!start) start = last;
    if (!last) last = start;
    if (last < start) [start, last] = [last, start];
    const days = dayDiff(start, last) + 1;
    if (days > 366 * 5) fail(400, 'Choisissez une période de 5 ans au maximum.');
    const end = addDaysYmd(last, 1);
    const prevLast = addDaysYmd(start, -1);
    const prevStart = addDaysYmd(start, -days);
    return { start, last, end, days, prevStart, prevEnd: addDaysYmd(prevLast, 1), unit: days <= 62 ? 'day' : 'month' };
  }

  async function financeReport(ctx, input = {}, { details = false } = {}) {
    await accrueHospitalizations();
    const per = reportPeriod(input);
    const { start, end, unit } = per;
    const fmt = unit === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
    const q = (sql, params) => db.query(sql, params);
    const [byMethod, revBucket, expBucket, billed, poles, services, expByCat, insurers, unpaid, passages, prevRev, prevExp, prevBilled] = await Promise.all([
      q(`SELECT method, sum(amount)::int AS total, count(*)::int AS n FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY method ORDER BY total DESC`, [start, end]),
      q(`SELECT to_char(at, '${fmt}') AS k, sum(amount)::int AS total FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY k`, [start, end]),
      q(`SELECT to_char(date, '${fmt}') AS k, sum(amount)::int AS total FROM expenses
          WHERE cancelled_at IS NULL AND date >= $1 AND date < $2 GROUP BY k`, [start, end]),
      q(`SELECT count(*)::int AS n, coalesce(sum(total),0)::int AS total, coalesce(sum(subtotal),0)::int AS gross,
                coalesce(sum(discount),0)::int AS discount, coalesce(sum(insurance_amount),0)::int AS insurance
           FROM invoices WHERE status <> 'annulee' AND date >= $1 AND date < $2`, [start, end]),
      q(`SELECT coalesce(nullif(it->>'category',''), 'Autre') AS pole, sum((it->>'amount')::int)::int AS total, sum((it->>'qty')::int)::int AS qty
           FROM invoices i, jsonb_array_elements(i.items) it
          WHERE i.status <> 'annulee' AND i.date >= $1 AND i.date < $2 GROUP BY pole ORDER BY total DESC`, [start, end]),
      q(`SELECT it->>'label' AS label, coalesce(nullif(it->>'category',''), 'Autre') AS pole,
                sum((it->>'amount')::int)::int AS total, sum((it->>'qty')::int)::int AS qty
           FROM invoices i, jsonb_array_elements(i.items) it
          WHERE i.status <> 'annulee' AND i.date >= $1 AND i.date < $2
          GROUP BY label, pole ORDER BY total DESC LIMIT 15`, [start, end]),
      q(`SELECT category, sum(amount)::int AS total, count(*)::int AS n FROM expenses
          WHERE cancelled_at IS NULL AND date >= $1 AND date < $2 GROUP BY category ORDER BY total DESC`, [start, end]),
      q(`SELECT coalesce(nullif(insurer,''), 'Assurance') AS insurer, sum(insurance_amount)::int AS total, count(*)::int AS n FROM invoices
          WHERE status <> 'annulee' AND insurance_amount > 0 AND date >= $1 AND date < $2 GROUP BY 1 ORDER BY total DESC`, [start, end]),
      q(`SELECT count(*)::int AS n, coalesce(sum(total - paid),0)::int AS total FROM invoices
          WHERE status IN ('impayee','partielle') AND date >= $1 AND date < $2`, [start, end]),
      q(`SELECT count(*)::int AS n, count(DISTINCT coalesce(patient_id, patient_name))::int AS patients,
                coalesce(sum((SELECT sum((it->>'qty')::int) FROM jsonb_array_elements(items) it)),0)::int AS actes
           FROM invoices WHERE status <> 'annulee' AND date >= $1 AND date < $2`, [start, end]),
      q(`SELECT coalesce(sum(amount),0)::int AS total FROM payments WHERE cancelled = false AND at >= $1::date AND at < $2::date`, [per.prevStart, per.prevEnd]),
      q(`SELECT coalesce(sum(amount),0)::int AS total FROM expenses WHERE cancelled_at IS NULL AND date >= $1 AND date < $2`, [per.prevStart, per.prevEnd]),
      q(`SELECT coalesce(sum(total),0)::int AS total, count(*)::int AS n FROM invoices WHERE status <> 'annulee' AND date >= $1 AND date < $2`, [per.prevStart, per.prevEnd]),
    ]);
    // Toutes les étapes de la période, même sans mouvement, pour une courbe continue.
    const keys = [];
    if (unit === 'day') {
      for (let d = start; d < end; d = addDaysYmd(d, 1)) keys.push(d);
    } else {
      let [y, m] = start.slice(0, 7).split('-').map(Number);
      const lastKey = per.last.slice(0, 7);
      for (;;) {
        const k = `${y}-${String(m).padStart(2, '0')}`;
        keys.push(k);
        if (k >= lastKey) break;
        m += 1;
        if (m > 12) { m = 1; y += 1; }
      }
    }
    const val = (rows, k) => (rows.find((r) => r.k === k) || { total: 0 }).total;
    let cumul = 0;
    const series = keys.map((k) => {
      const revenue = val(revBucket, k);
      const expenses = val(expBucket, k);
      cumul += revenue - expenses;
      return { key: k, revenue, expenses, net: revenue - expenses, cumul };
    });
    const revenue = byMethod.reduce((a, r) => a + r.total, 0);
    const expenses = expByCat.reduce((a, r) => a + r.total, 0);
    const b = billed[0];
    const p = passages[0];
    const best = series.filter((x) => x.revenue > 0).sort((a, c) => c.revenue - a.revenue)[0] || null;
    const out = {
      period: { from: start, to: per.last, days: per.days, unit, previous: { from: per.prevStart, to: addDaysYmd(per.prevEnd, -1) } },
      totals: {
        revenue,
        expenses,
        net: revenue - expenses,
        margin: revenue ? Math.round(((revenue - expenses) / revenue) * 100) : 0,
        billed: b.total,
        gross: b.gross,
        discount: b.discount,
        insurance: b.insurance,
        invoices: b.n,
        recovery: b.total ? Math.min(100, Math.round((revenue / b.total) * 100)) : 0,
        passages: p.n,
        patients: p.patients,
        actes: p.actes,
        basket: p.n ? Math.round(b.total / p.n) : 0,
        unpaid: unpaid[0].total,
        unpaidCount: unpaid[0].n,
        dailyAverage: Math.round(revenue / per.days),
      },
      previous: { revenue: prevRev[0].total, expenses: prevExp[0].total, net: prevRev[0].total - prevExp[0].total, billed: prevBilled[0].total, invoices: prevBilled[0].n },
      best,
      series,
      byMethod: byMethod.map((r) => ({ ...r, label: P.PAYMENT_METHODS[r.method] || r.method })),
      poles,
      services,
      expensesByCategory: expByCat,
      insurers,
      clinic: await getClinic(),
    };
    if (details) {
      const [inv, exp, pay] = await Promise.all([
        q(`SELECT number, date, patient_name, subtotal, discount, insurer, insurance_rate, insurance_amount, total, paid, status, items
             FROM invoices WHERE date >= $1 AND date < $2 ORDER BY date, number`, [start, end]),
        q(`SELECT date, category, label, supplier, amount, method, cancelled_at FROM expenses
            WHERE date >= $1 AND date < $2 ORDER BY date, created_at`, [start, end]),
        q(`SELECT p.at, p.amount, p.method, p.reference, p.cancelled, i.number, i.patient_name FROM payments p
             JOIN invoices i ON i.id = p.invoice_id WHERE p.at >= $1::date AND p.at < $2::date ORDER BY p.at`, [start, end]),
      ]);
      out.details = {
        invoices: inv.map((r) => ({ ...r, date: dstr(r.date), acts: (r.items || []).map((it) => `${it.qty > 1 ? `${it.qty} × ` : ''}${it.label}`).join(', ') })),
        expenses: exp.map((r) => ({ ...r, date: dstr(r.date), methodLabel: P.PAYMENT_METHODS[r.method] || r.method })),
        payments: pay.map((r) => ({ ...r, at: iso(r.at), methodLabel: P.PAYMENT_METHODS[r.method] || r.method })),
      };
      await audit(ctx, 'finances.export', 'report', `${start}_${per.last}`, `Bilan téléchargé du ${start} au ${per.last}`);
    }
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* Hospitalisation : séjours, lits, facturation automatique par jour  */
  /* ---------------------------------------------------------------- */

  const dayDiff = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
  const dstr = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
  const addDaysYmd = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

  /** Jours facturés : le jour d'entrée compte comme jour 1, puis +1 à chaque nouveau jour passé dans la clinique. */
  function daysFor(h, today = todayYmd()) {
    const admitted = dstr(h.admitted_on);
    if (h.status === 'sortie' && h.discharged_on) {
      const end = dstr(h.discharged_on);
      return Math.max(1, dayDiff(admitted, end) + (h.notes && h.notes.includes('[sans-jour-de-sortie]') ? 0 : 1));
    }
    return Math.max(1, dayDiff(admitted, today) + 1);
  }

  function hospOut(h, today = todayYmd()) {
    const admitted = dstr(h.admitted_on);
    const planned = dstr(h.planned_end);
    const days = h.status === 'annulee' ? 0 : daysFor(h, today);
    const plannedDays = Math.max(1, dayDiff(admitted, planned) + 1);
    return {
      id: h.id,
      number: h.number,
      patientId: h.patient_id,
      patientName: h.patient_name,
      patientCode: h.patient_code || null,
      service: h.service,
      room: h.room,
      reason: h.reason,
      practitionerId: h.practitioner_id,
      admittedOn: admitted,
      plannedEnd: planned,
      dischargedOn: dstr(h.discharged_on),
      plannedDays,
      days,
      dailyRate: h.daily_rate,
      amount: days * h.daily_rate,
      insurer: h.insurer,
      insuranceRate: h.insurance_rate,
      invoiceId: h.invoice_id,
      invoiceNumber: h.invoice_number || null,
      paid: h.invoice_paid ?? 0,
      due: h.invoice_total ?? 0,
      status: h.status,
      overdue: h.status === 'en_cours' && today > planned,
      daysLeft: h.status === 'en_cours' ? dayDiff(today, planned) : null,
      notes: (h.notes || '').replace('[sans-jour-de-sortie]', '').trim(),
      createdAt: h.created_at,
      createdBy: h.created_by,
    };
  }

  function hospItem(h, days) {
    const where = [h.service, h.room ? `chambre ${h.room}` : ''].filter(Boolean).join(' · ');
    return {
      tariffId: null,
      code: 'HOSP',
      label: `Hospitalisation${where ? ` — ${where}` : ''} (${dstr(h.admitted_on)} → ${days} jour${days > 1 ? 's' : ''})`,
      category: 'Hospitalisation',
      qty: days,
      unitPrice: h.daily_rate,
      amount: days * h.daily_rate,
    };
  }

  /** Met la facture du séjour au nombre de jours réel (appelé à chaque consultation et au démarrage). */
  async function syncStayInvoice(h, q = (sql, params) => db.query(sql, params)) {
    if (!h.invoice_id || h.status === 'annulee') return;
    const days = daysFor(h);
    const inv = (await q('SELECT * FROM invoices WHERE id = $1', [h.invoice_id]))[0];
    if (!inv || inv.status === 'annulee') return;
    const others = (Array.isArray(inv.items) ? inv.items : []).filter((it) => it.code !== 'HOSP' && !(it.code === 'LIBRE' && it.label === 'Hospitalisation'));
    const items = [hospItem(h, days), ...others];
    const subtotal = items.reduce((t, it) => t + it.amount, 0);
    const discount = Math.min(subtotal, inv.discount || 0);
    const insuranceAmount = Math.round(((subtotal - discount) * h.insurance_rate) / 100);
    const total = subtotal - discount - insuranceAmount;
    if (days === h.billed_days && subtotal === inv.subtotal && insuranceAmount === inv.insurance_amount && inv.insurer === h.insurer) return;
    await q(
      `UPDATE invoices SET items = $2::jsonb, subtotal = $3, insurer = $4, insurance_rate = $5, insurance_amount = $6, total = $7,
         status = $8 WHERE id = $1`,
      [inv.id, JSON.stringify(items), subtotal, h.insurer, h.insurance_rate, insuranceAmount, total, total === 0 ? 'payee' : statusFor(total, inv.paid)],
    );
    await q('UPDATE hospitalizations SET billed_days = $2, updated_at = now() WHERE id = $1', [h.id, days]);
  }

  let lastAccrual = 0;
  async function accrueHospitalizations({ force = false } = {}) {
    if (!force && Date.now() - lastAccrual < 60_000) return;
    lastAccrual = Date.now();
    const rows = await db.query(`SELECT * FROM hospitalizations WHERE status = 'en_cours'`);
    for (const h of rows) await syncStayInvoice(h);
  }

  const HOSP_SELECT = `SELECT h.*, p.code AS patient_code, i.number AS invoice_number, i.paid AS invoice_paid, i.total AS invoice_total
      FROM hospitalizations h LEFT JOIN patients p ON p.id = h.patient_id LEFT JOIN invoices i ON i.id = h.invoice_id`;

  async function getStayRow(id) {
    const rows = await db.query(`${HOSP_SELECT} WHERE h.id = $1`, [txt(id, 60)]);
    if (!rows[0]) fail(404, 'Hospitalisation introuvable.');
    return rows[0];
  }

  async function listHospitalizations(ctx, { status = 'en_cours', patientId } = {}) {
    await accrueHospitalizations({ force: true });
    const cond = [];
    const params = [];
    if (status && status !== 'tous') {
      params.push(txt(status, 20));
      cond.push(`h.status = $${params.length}`);
    }
    if (patientId) {
      params.push(txt(patientId, 60));
      cond.push(`h.patient_id = $${params.length}`);
    }
    const rows = await db.query(`${HOSP_SELECT}${cond.length ? ` WHERE ${cond.join(' AND ')}` : ''} ORDER BY h.status = 'en_cours' DESC, h.admitted_on DESC LIMIT 300`, params);
    const visible = (r) => scopeAllows(ctx, r.service) || r.practitioner_id === ctx.user.id;
    const items = rows.filter(visible).map((r) => hospOut(r));
    // Les compteurs portent toujours sur les séjours en cours, quel que soit l'onglet affiché.
    const activeRows = status === 'en_cours' && !patientId ? rows : await db.query(`${HOSP_SELECT} WHERE h.status = 'en_cours'`);
    const active = activeRows.filter(visible).map((r) => hospOut(r));
    return {
      items,
      stats: {
        active: active.length,
        overdue: active.filter((x) => x.overdue).length,
        endingToday: active.filter((x) => x.daysLeft === 0).length,
        accrued: active.reduce((t, x) => t + x.amount, 0),
        dailyTotal: active.reduce((t, x) => t + x.dailyRate, 0),
      },
    };
  }

  async function getHospitalization(ctx, id) {
    await accrueHospitalizations({ force: true });
    const r = await getStayRow(id);
    if (!scopeAllows(ctx, r.service) && r.practitioner_id !== ctx.user.id) fail(403, 'Séjour hors de vos services.');
    return hospOut(r);
  }

  async function admitPatient(ctx, input) {
    const patient = await getPatientRow(txt(input.patientId, 60));
    const service = txt(input.service, 80);
    if (service && !scopeAllows(ctx, service)) fail(403, 'Service hors de votre périmètre.');
    const open = await db.query(`SELECT number FROM hospitalizations WHERE patient_id = $1 AND status = 'en_cours'`, [patient.id]);
    if (open.length) fail(409, `Ce patient est déjà hospitalisé (séjour ${open[0].number}).`);
    const admittedOn = ymd(input.admittedOn) || todayYmd();
    let plannedEnd = ymd(input.plannedEnd);
    if (!plannedEnd) {
      const nights = int(input.durationDays, { min: 1, max: 365, def: 0 });
      if (!nights) fail(400, 'Indiquez la durée prévue ou la date de fin.');
      plannedEnd = addDaysYmd(admittedOn, nights - 1);
    }
    if (plannedEnd < admittedOn) fail(400, 'La date de fin doit être après la date d’entrée.');
    const dailyRate = int(input.dailyRate, { min: 0, max: 10_000_000 });
    if (!dailyRate) fail(400, 'Indiquez le montant par jour.');
    const insuranceRate = int(input.insuranceRate ?? patient.coverage_rate, { min: 0, max: 100 });
    const insurer = insuranceRate ? txt(input.insurer ?? patient.insurer, 120) : '';
    if (input.deposit && int(input.deposit.amount) > 0) {
      const plannedNet = Math.round((Math.max(1, dayDiff(admittedOn, plannedEnd) + 1) * dailyRate * (100 - insuranceRate)) / 100);
      if (int(input.deposit.amount) > plannedNet) fail(400, `L’avance ne peut pas dépasser la part patient du séjour prévu (${plannedNet} FCFA).`);
    }
    const id = sec.newId('hos');
    const name = fullName(patient);
    const year = new Date().getUTCFullYear();
    const room = txt(input.room, 40);
    // Facture du séjour : ouverte dès l'entrée, mise à jour automatiquement chaque jour.
    const inv = await createInvoice(ctx, {
      patientId: patient.id,
      items: [{ label: 'Hospitalisation', qty: 1, unitPrice: dailyRate }],
      insurer,
      insuranceRate,
      payment: null,
      notes: 'Séjour d’hospitalisation — facture mise à jour automatiquement chaque jour.',
    });
    const number = await db.tx(async (q) => {
      const n = await nextNumber(q, `hospitalisation-${year}`);
      const num = `HOSP-${year}-${String(n).padStart(4, '0')}`;
      await q(
        `INSERT INTO hospitalizations (id, number, patient_id, patient_name, service, room, reason, practitioner_id, admitted_on, planned_end,
           daily_rate, insurer, insurance_rate, invoice_id, billed_days, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,0,'en_cours',$15,$16)`,
        [id, num, patient.id, name, service, room, txt(input.reason, 300), txt(input.practitionerId, 60) || null, admittedOn, plannedEnd,
          dailyRate, insurer, insuranceRate, inv.id, txt(input.notes, 1000), ctx.actor.name],
      );
      await q('UPDATE invoices SET date = $2 WHERE id = $1', [inv.id, admittedOn]);
      return num;
    });
    await syncStayInvoice((await db.query('SELECT * FROM hospitalizations WHERE id = $1', [id]))[0]);
    if (input.deposit && int(input.deposit.amount) > 0) await addPayment(ctx, inv.id, input.deposit);
    await audit(ctx, 'hospitalisation.entree', 'hospitalization', id, `Hospitalisation ${number} : ${name} — ${dailyRate} FCFA/jour, fin prévue le ${plannedEnd}`);
    return getHospitalization(ctx, id);
  }

  async function updateHospitalization(ctx, id, input) {
    const h = await getStayRow(id);
    if (!scopeAllows(ctx, h.service) && h.practitioner_id !== ctx.user.id) fail(403, 'Séjour hors de vos services.');
    if (h.status !== 'en_cours') fail(409, 'Ce séjour est clôturé.');
    const plannedEnd = input.plannedEnd !== undefined ? ymd(input.plannedEnd) : dstr(h.planned_end);
    if (!plannedEnd || plannedEnd < dstr(h.admitted_on)) fail(400, 'Date de fin invalide.');
    const dailyRate = input.dailyRate !== undefined ? int(input.dailyRate, { min: 1, max: 10_000_000, def: h.daily_rate }) : h.daily_rate;
    const insuranceRate = input.insuranceRate !== undefined ? int(input.insuranceRate, { min: 0, max: 100 }) : h.insurance_rate;
    const insurer = input.insurer !== undefined ? txt(input.insurer, 120) : h.insurer;
    await db.query(
      `UPDATE hospitalizations SET planned_end = $2, daily_rate = $3, room = $4, reason = $5, notes = $6, insurer = $7, insurance_rate = $8, updated_at = now()
        WHERE id = $1`,
      [h.id, plannedEnd, dailyRate, input.room !== undefined ? txt(input.room, 40) : h.room, input.reason !== undefined ? txt(input.reason, 300) : h.reason,
        input.notes !== undefined ? txt(input.notes, 1000) : h.notes, insuranceRate ? insurer : '', insuranceRate],
    );
    const changes = [];
    if (plannedEnd !== dstr(h.planned_end)) changes.push(`fin prévue ${dstr(h.planned_end)} → ${plannedEnd}`);
    if (dailyRate !== h.daily_rate) changes.push(`tarif ${h.daily_rate} → ${dailyRate} FCFA/jour`);
    await syncStayInvoice((await db.query('SELECT * FROM hospitalizations WHERE id = $1', [h.id]))[0]);
    await audit(ctx, 'hospitalisation.modification', 'hospitalization', h.id, `Séjour ${h.number} modifié${changes.length ? ` : ${changes.join(', ')}` : ''}`);
    return getHospitalization(ctx, h.id);
  }

  async function dischargePatient(ctx, id, input = {}) {
    const h = await getStayRow(id);
    if (!scopeAllows(ctx, h.service) && h.practitioner_id !== ctx.user.id) fail(403, 'Séjour hors de vos services.');
    if (h.status !== 'en_cours') fail(409, 'Ce séjour est déjà clôturé.');
    const on = ymd(input.date) || todayYmd();
    if (on < dstr(h.admitted_on)) fail(400, 'La date de sortie précède l’entrée.');
    const notes = `${h.notes || ''}${input.skipLastDay ? ' [sans-jour-de-sortie]' : ''}`.trim();
    await db.query(`UPDATE hospitalizations SET status = 'sortie', discharged_on = $2, notes = $3, updated_at = now() WHERE id = $1`, [h.id, on, notes]);
    const row = (await db.query('SELECT * FROM hospitalizations WHERE id = $1', [h.id]))[0];
    await syncStayInvoice(row);
    await audit(ctx, 'hospitalisation.sortie', 'hospitalization', h.id, `Sortie ${h.number} : ${h.patient_name} le ${on} — ${daysFor(row)} jour(s) facturé(s)`);
    return getHospitalization(ctx, h.id);
  }

  async function cancelHospitalization(ctx, id, reason) {
    const h = await getStayRow(id);
    if (h.status !== 'en_cours') fail(409, 'Seul un séjour en cours peut être annulé.');
    const why = txt(reason, 300);
    if (!why) fail(400, 'Le motif d’annulation est obligatoire.');
    if (h.invoice_id) {
      const inv = (await db.query('SELECT status FROM invoices WHERE id = $1', [h.invoice_id]))[0];
      if (inv && inv.status !== 'annulee') await cancelInvoice(ctx, h.invoice_id, `Hospitalisation annulée : ${why}`);
    }
    await db.query(`UPDATE hospitalizations SET status = 'annulee', updated_at = now() WHERE id = $1`, [h.id]);
    await audit(ctx, 'hospitalisation.annulation', 'hospitalization', h.id, `Séjour ${h.number} annulé — motif : ${why}`);
    return getHospitalization(ctx, h.id);
  }

  async function dailyClose(ctx, { date } = {}) {
    const d = ymd(date) || todayYmd();
    const next = new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    const [byMethod, byCashier, invoices, expenses, cancelled] = await Promise.all([
      db.query(
        `SELECT method, sum(amount)::int AS total, count(*)::int AS n FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY method ORDER BY total DESC`,
        [d, next],
      ),
      db.query(
        `SELECT by_name, sum(amount)::int AS total, count(*)::int AS n FROM payments
          WHERE cancelled = false AND at >= $1::date AND at < $2::date GROUP BY by_name ORDER BY total DESC`,
        [d, next],
      ),
      db.query(
        `SELECT count(*)::int AS n, coalesce(sum(total),0)::int AS total, coalesce(sum(total-paid),0)::int AS due
           FROM invoices WHERE status <> 'annulee' AND date = $1`,
        [d],
      ),
      db.query(
        `SELECT method, sum(amount)::int AS total FROM expenses WHERE cancelled_at IS NULL AND date = $1 GROUP BY method`,
        [d],
      ),
      db.query(`SELECT number, patient_name, total, cancelled_reason, cancelled_by FROM invoices WHERE cancelled_at >= $1::date AND cancelled_at < $2::date`, [d, next]),
    ]);
    const cashIn = (byMethod.find((r) => r.method === 'especes') || {}).total || 0;
    const cashOut = (expenses.find((r) => r.method === 'especes') || {}).total || 0;
    return {
      date: d,
      byMethod: byMethod.map((r) => ({ ...r, label: P.PAYMENT_METHODS[r.method] || r.method })),
      byCashier,
      invoices: invoices[0],
      expenses: expenses.map((r) => ({ ...r, label: P.PAYMENT_METHODS[r.method] || r.method })),
      total: byMethod.reduce((s, r) => s + r.total, 0),
      cashExpected: cashIn - cashOut,
      cancelled,
      clinic: await getClinic(),
    };
  }

  function csvCell(v) {
    const s = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // neutralise les formules (injection CSV)
    return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  }

  async function exportCsv(ctx, { month } = {}) {
    const m = ym(month) || todayYmd().slice(0, 7);
    const { start, end } = monthRange(m);
    const inv = await db.query(
      `SELECT number, date, patient_name, subtotal, discount, insurer, insurance_amount, total, paid, status, created_by
         FROM invoices WHERE date >= $1 AND date < $2 ORDER BY date, number`,
      [start, end],
    );
    const exp = await db.query(
      `SELECT date, category, label, supplier, amount, method, created_by, cancelled_at FROM expenses
        WHERE date >= $1 AND date < $2 ORDER BY date`,
      [start, end],
    );
    const lines = [
      ['Type', 'Date', 'Référence', 'Patient / Libellé', 'Catégorie', 'Brut', 'Remise', 'Assurance', 'Part assurance', 'Net patient', 'Encaissé', 'Statut', 'Saisi par'],
      ...inv.map((i) => ['Facture', i.date, i.number, i.patient_name, '', i.subtotal, i.discount, i.insurer, i.insurance_amount, i.total, i.paid, i.status, i.created_by]),
      ...exp.map((e) => ['Dépense', e.date, '', `${e.label}${e.supplier ? ` (${e.supplier})` : ''}`, e.category, '', '', '', '', -e.amount, '', e.cancelled_at ? 'annulée' : P.PAYMENT_METHODS[e.method] || e.method, e.created_by]),
    ];
    await audit(ctx, 'finances.export', 'report', m, `Export comptable du mois ${m}`);
    return `﻿${lines.map((l) => l.map(csvCell).join(';')).join('\r\n')}`;
  }

  /* ---------------------------------------------------------------- */
  /* Tableau de bord & recherche                                       */
  /* ---------------------------------------------------------------- */

  async function dashboard(ctx, perms) {
    const out = { date: todayYmd() };
    if (perms.hospitalisation) out.hospitalized = (await db.query(`SELECT count(*)::int AS n FROM hospitalizations WHERE status = 'en_cours'`))[0].n;
    if (perms.agenda) {
      out.board = await board(ctx, out.date);
      const upcoming = await listAppointments(ctx, {
        from: out.date,
        to: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      });
      out.week = upcoming.filter((a) => !['annule', 'absent'].includes(a.status)).length;
    }
    if (perms.caisse) {
      const close = await dailyClose(ctx, { date: out.date });
      out.cash = { total: close.total, invoices: close.invoices, byMethod: close.byMethod };
      const open = await db.query(
        `SELECT count(*)::int AS n, coalesce(sum(total - paid),0)::int AS total FROM invoices WHERE status IN ('impayee','partielle')`,
      );
      out.unpaid = open[0];
    }
    if (perms.finances) {
      const s = await financeSummary(ctx, {});
      out.month = { revenue: s.revenue, expenses: s.expenses, net: s.net, previous: s.previous, byDay: s.byDay };
    }
    if (perms.demandes) {
      const r = await listRequests(ctx);
      out.requests = {
        appointments: r.appointments.length,
        quotes: r.quotes.filter((x) => x.status === 'nouveau').length,
      };
    }
    if (perms.dossier) {
      out.exams = (await listExams(ctx, { status: 'ouverts' })).slice(0, 8);
      const drafts = await db.query(
        `SELECT e.id, e.patient_id, e.service, e.created_at, p.last_name, p.first_name FROM encounters e
           JOIN patients p ON p.id = e.patient_id WHERE e.status = 'brouillon' AND e.practitioner_id = $1
          ORDER BY e.created_at DESC LIMIT 10`,
        [ctx.user.id],
      );
      out.drafts = drafts.map((d) => ({ id: d.id, patientId: d.patient_id, service: d.service, createdAt: iso(d.created_at), patientName: fullName(d) }));
    }
    if (perms.patients) {
      const c = await db.query(`SELECT count(*)::int AS n FROM patients WHERE archived = false`);
      out.patients = c[0].n;
    }
    return out;
  }

  async function search(ctx, q, perms) {
    const term = txt(q, 80);
    if (term.length < 2) return { patients: [], appointments: [], invoices: [] };
    const out = { patients: [], appointments: [], invoices: [] };
    if (perms.patients) out.patients = (await listPatients(ctx, { q: term, limit: 8 })).items;
    if (perms.caisse) out.invoices = await listInvoices(ctx, { q: term, limit: 5 });
    if (perms.agenda) {
      const norm = `%${sec.normalizeSearch(term)}%`;
      const rows = await db.query(
        `${APPT_SELECT} WHERE lower(a.name) LIKE $1 OR replace(a.phone,' ','') LIKE $2
          ORDER BY a.date DESC NULLS LAST LIMIT 8`,
        [norm, `%${term.replace(/\s/g, '')}%`],
      );
      const names = await practitionerNames();
      out.appointments = rows.filter((a) => scopeAllows(ctx, a.service)).map((a) => appointmentOut(a, names));
    }
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* Sauvegarde (superviseur)                                          */
  /* ---------------------------------------------------------------- */

  async function backup(ctx) {
    const tables = [
      'patients',
      'appointments',
      'encounters',
      'prescriptions',
      'exams',
      'invoices',
      'payments',
      'expenses',
      'tariffs',
      'settings',
      'site_requests',
      'hospitalizations',
      'trash',
      'counters',
    ];
    const data = {};
    for (const t of tables) data[t] = await db.query(`SELECT * FROM ${t}`);
    data.users = await db.query(
      `SELECT id, email, name, title, phone, role, is_practitioner, color, status, permissions, services, created_at FROM users`,
    );
    data.audit_log = await db.query(`SELECT * FROM audit_log ORDER BY seq`);
    await audit(ctx, 'supervision.sauvegarde', 'backup', '', 'Sauvegarde complète téléchargée (données médicales restées chiffrées)');
    return {
      format: 'pms-sokhna-backup-v1',
      exportedAt: new Date().toISOString(),
      exportedBy: ctx.actor.name,
      note: 'Les champs *_enc restent chiffrés (AES-256-GCM). Conservez la clé DATA_ENCRYPTION_KEY séparément.',
      data,
    };
  }

  return {
    HttpError,
    bootstrapClinic,
    getClinic,
    services,
    updateClinic,
    practitioners,
    createPatient,
    updatePatient,
    getPatient,
    listPatients,
    getDossier,
    updateMedical,
    createEncounter,
    getEncounter,
    updateEncounter,
    validateEncounter,
    addAddendum,
    deleteDraftEncounter,
    createPrescription,
    getPrescription,
    createExam,
    listExams,
    updateExam,
    listAppointments,
    createAppointment,
    updateAppointment,
    setAppointmentStatus,
    board,
    publicAppointmentRequest,
    publicQuoteRequest,
    listRequests,
    updateRequest,
    listTariffs,
    saveTariff,
    createInvoice,
    getInvoice,
    addPayment,
    cancelInvoice,
    listInvoices,
    listExpenses,
    createExpense,
    cancelExpense,
    financeSummary,
    financeBoard,
    financeReport,
    accrueHospitalizations,
    listHospitalizations,
    getHospitalization,
    admitPatient,
    updateHospitalization,
    dischargePatient,
    cancelHospitalization,
    dailyClose,
    exportCsv,
    dashboard,
    search,
    backup,
  };
}

module.exports = { createClinicService, HttpError, APPOINTMENT_STATUSES };

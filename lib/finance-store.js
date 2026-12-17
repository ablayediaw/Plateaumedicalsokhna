const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PAYMENT_METHODS = new Set([
  'especes',
  'wave',
  'orange_money',
  'carte',
  'ipm_assurance',
  'virement',
]);

const PAYMENT_METHOD_LABELS = {
  especes: 'Espèces',
  wave: 'Wave',
  orange_money: 'Orange Money',
  carte: 'Carte bancaire',
  ipm_assurance: 'IPM / Assurance',
  virement: 'Virement',
};

const SERVICE_CATEGORIES = [
  'Consultations',
  'Imagerie',
  'Biologie médicale',
  'Bien-être & Rééducation',
  'PMS Optique',
  'Suppléments',
];

const EXPENSE_CATEGORIES = [
  'Consommables médicaux',
  'Réactifs laboratoire',
  'Salaires & honoraires',
  'Maintenance imagerie',
  'Loyer, eau & électricité',
  'Approvisionnement optique',
  'Frais administratifs',
  'Autres charges',
];

const OFFICIAL_CATALOG_VERSION = 2;

// Strictly aligned with the 18 official services listed on Plateau Médical SOKHNA + PMS Optique (no invented services)
const DEFAULT_TARIFFS = [
  { code: 'PMS-MED', name: 'Médecine Générale', category: 'Consultations', price: 10000 },
  { code: 'PMS-BIO', name: 'Biologie médicale', category: 'Biologie médicale', price: 15000 },
  { code: 'PMS-DIA', name: 'Diabétologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-PED', name: 'Pédiatrie', category: 'Consultations', price: 15000 },
  { code: 'PMS-MAS', name: 'Chaise de massage', category: 'Bien-être & Rééducation', price: 5000 },
  { code: 'PMS-OPH', name: 'Ophtalmologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-GAS', name: 'Gastro-entérologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-ORL', name: 'ORL', category: 'Consultations', price: 20000 },
  { code: 'PMS-PRN', name: 'Consultation prénatale', category: 'Consultations', price: 15000 },
  { code: 'PMS-CAR', name: 'Cardiologie', category: 'Consultations', price: 25000 },
  { code: 'PMS-GYN', name: 'Gynécologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-RHU', name: 'Rhumatologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-URO', name: 'Urologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-END', name: 'Endocrinologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-ECH', name: 'Échographie', category: 'Imagerie', price: 25000 },
  { code: 'PMS-LUN', name: 'Lunetterie médicale', category: 'PMS Optique', price: 45000 },
  { code: 'PMS-KIN', name: 'Kinésithérapie', category: 'Bien-être & Rééducation', price: 15000 },
  { code: 'PMS-RAD', name: 'Radiographie', category: 'Imagerie', price: 20000 },
  { code: 'PMS-OPT', name: 'PMS Optique', category: 'PMS Optique', price: 45000 },
];

const PRACTITIONERS = [
  'Dr Moussa Gaye (Radiologue)',
  'Dr Mame Diarra FALL (Médecin chef)',
  'Dr Idy Kébé (Médecin généraliste)',
  'Mme Djabou GAYE (Biologiste)',
  'M. Pape Ndiaye (Infirmier)',
  'Mme Adama Diop (Sage-femme)',
  'Mme Awa Gaye (Sage-femme)',
  'Mme Adja Diop (Sage-femme)',
  'PMS Optique (Opticien)',
];

function cleanStr(val, maxLen = 250) {
  if (val == null) return '';
  return String(val).trim().slice(0, maxLen);
}

function cleanAmount(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.min(n, 500_000_000));
}

function cleanQty(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(50, Math.round(n));
}

function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function currentMonthYm() {
  return new Date().toISOString().slice(0, 7);
}

function normalizeDateYmd(raw) {
  const s = cleanStr(raw, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return todayYmd();
}

function normalizeMonthFilter(raw) {
  const s = cleanStr(raw, 20).toLowerCase();
  if (s === 'all') return 'all';
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  return currentMonthYm();
}

function formatFcfa(amount) {
  const rounded = Math.round(Number(amount) || 0);
  return `${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
}

function buildPatientNotificationMessage(visit) {
  const lines = [
    `Bonjour ${visit.patientName},`,
    `Merci pour votre passage au Plateau Médical SOKHNA (Almadies 2, Rufisque, Dakar).`,
    ``,
    `Dossier patient : ${visit.patientCode}`,
    `Reçu n° : ${visit.invoiceNumber}`,
    `Date : ${visit.visitDate}`,
    ``,
    `Prestations réalisées :`,
  ];
  for (const item of visit.items || []) {
    const qtyPrefix = item.quantity > 1 ? `${item.quantity} × ` : '';
    const suppTag = item.isSupplement ? '[Supplément] ' : '';
    const detailSuffix = item.details ? ` (${item.details})` : '';
    lines.push(`- ${suppTag}${qtyPrefix}${item.serviceName}${detailSuffix} : ${formatFcfa(item.lineTotal)}`);
  }
  if (visit.discount > 0) {
    lines.push(`Remise : -${formatFcfa(visit.discount)}`);
  }
  if (visit.insuranceCoverage > 0) {
    lines.push(`Prise en charge IPM/Assurance : -${formatFcfa(visit.insuranceCoverage)}`);
  }
  lines.push(``);
  lines.push(`Total facturé : ${formatFcfa(visit.totalAmount)}`);
  lines.push(`Montant réglé : ${formatFcfa(visit.amountPaid)} (${PAYMENT_METHOD_LABELS[visit.paymentMethod] || visit.paymentMethod})`);
  if (visit.balanceDue > 0) {
    lines.push(`Reste à régler : ${formatFcfa(visit.balanceDue)}`);
  } else {
    lines.push(`Statut : Soldé`);
  }
  lines.push(``);
  lines.push(`Pour toute question : 33 817 73 17 / 77 900 53 62 — Ouvert 24h/24.`);
  return lines.join('\n');
}

function createDefaultTariffList() {
  return DEFAULT_TARIFFS.map((t, idx) => ({
    id: `tar_${idx + 1}`,
    code: t.code,
    name: t.name,
    category: t.category,
    price: t.price,
    active: true,
    updatedAt: new Date().toISOString(),
  }));
}

function computeVisitFinancials(rawItems, discountInput, insuranceInput, amountPaidInput, paymentStatusHint) {
  const items = [];
  for (const raw of Array.isArray(rawItems) ? rawItems : []) {
    const serviceName = cleanStr(raw.serviceName || raw.name, 140);
    if (!serviceName) continue;
    const isSupplement = Boolean(raw.isSupplement || raw.category === 'Suppléments');
    const category = SERVICE_CATEGORIES.includes(raw.category)
      ? raw.category
      : isSupplement
      ? 'Suppléments'
      : 'Consultations';
    const unitPrice = cleanAmount(raw.unitPrice ?? raw.price);
    const quantity = cleanQty(raw.quantity);
    const lineTotal = unitPrice * quantity;
    const details = cleanStr(raw.details || raw.description || '', 220);
    items.push({
      tariffId: cleanStr(raw.tariffId || raw.id, 60) || null,
      serviceCode: cleanStr(raw.serviceCode || raw.code, 30) || (isSupplement ? 'SUPP' : ''),
      serviceName,
      category,
      details,
      isSupplement,
      unitPrice,
      quantity,
      lineTotal,
    });
  }

  const grossAmount = items.reduce((sum, it) => sum + it.lineTotal, 0);
  const discount = Math.min(grossAmount, cleanAmount(discountInput));
  const totalAmount = Math.max(0, grossAmount - discount);
  const insuranceCoverage = Math.min(totalAmount, cleanAmount(insuranceInput));
  const patientDue = Math.max(0, totalAmount - insuranceCoverage);

  let amountPaid;
  if (amountPaidInput === undefined || amountPaidInput === null || amountPaidInput === '') {
    amountPaid = paymentStatusHint === 'impaye' ? 0 : patientDue;
  } else {
    amountPaid = Math.min(patientDue, cleanAmount(amountPaidInput));
  }

  const balanceDue = Math.max(0, patientDue - amountPaid);
  let paymentStatus = 'paye';
  if (patientDue === 0 && totalAmount > 0 && insuranceCoverage === totalAmount) {
    paymentStatus = 'paye';
  } else if (balanceDue === 0) {
    paymentStatus = 'paye';
  } else if (amountPaid > 0) {
    paymentStatus = 'partiel';
  } else {
    paymentStatus = 'impaye';
  }

  return {
    items,
    grossAmount,
    discount,
    totalAmount,
    insuranceCoverage,
    patientDue,
    amountPaid,
    balanceDue,
    paymentStatus,
  };
}

function createFinanceStore(options = {}) {
  const dataFile =
    options.dataFile !== undefined
      ? options.dataFile
      : path.join(options.rootDir || path.resolve(__dirname, '..'), 'data', 'clinic-finance.json');
  const persistToDisk = options.persistToDisk !== false && Boolean(dataFile);

  const state = {
    catalogVersion: OFFICIAL_CATALOG_VERSION,
    lastResetAt: null,
    patientSeq: 0,
    invoiceSeq: 0,
    tariffs: createDefaultTariffList(),
    patients: [],
    visits: [],
    expenses: [],
    audit: [],
  };

  function loadFromDisk() {
    if (!persistToDisk) return;
    try {
      if (!fs.existsSync(dataFile)) return;
      const raw = fs.readFileSync(dataFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.lastResetAt === 'string' && parsed.lastResetAt) state.lastResetAt = parsed.lastResetAt;
        if (Number.isInteger(parsed.patientSeq) && parsed.patientSeq >= 0) state.patientSeq = parsed.patientSeq;
        if (Number.isInteger(parsed.invoiceSeq) && parsed.invoiceSeq >= 0) state.invoiceSeq = parsed.invoiceSeq;
        const storedVersion = Number(parsed.catalogVersion) || 1;
        if (storedVersion >= OFFICIAL_CATALOG_VERSION && Array.isArray(parsed.tariffs) && parsed.tariffs.length > 0) {
          state.tariffs = parsed.tariffs;
        } else {
          state.tariffs = createDefaultTariffList();
          state.catalogVersion = OFFICIAL_CATALOG_VERSION;
        }
        if (Array.isArray(parsed.patients)) state.patients = parsed.patients;
        if (Array.isArray(parsed.visits)) state.visits = parsed.visits;
        if (Array.isArray(parsed.expenses)) state.expenses = parsed.expenses;
        if (Array.isArray(parsed.audit)) state.audit = parsed.audit.slice(0, 200);
      }
    } catch {
      // Fall back safely to clean state in memory if file cannot be read
    }
  }

  function saveToDisk() {
    if (!persistToDisk) return;
    try {
      const dir = path.dirname(dataFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const payload = JSON.stringify(state, null, 2);
      const tmpFile = `${dataFile}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpFile, payload, 'utf8');
      try {
        fs.renameSync(tmpFile, dataFile);
      } catch {
        fs.writeFileSync(dataFile, payload, 'utf8');
        try {
          if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        } catch {}
      }
    } catch {
      // On read-only serverless runtimes (e.g. Vercel), keep state live in memory without crashing
    }
  }

  loadFromDisk();

  function logAudit(actor, action, entityType, entityId, summary) {
    state.audit.unshift({
      id: makeId('faud'),
      actor: cleanStr(actor || 'Équipe', 100),
      action: cleanStr(action, 40),
      entityType: cleanStr(entityType, 40),
      entityId: cleanStr(entityId, 60),
      summary: cleanStr(summary, 240),
      createdAt: new Date().toISOString(),
    });
    if (state.audit.length > 250) state.audit.length = 250;
  }

  function nextPatientCode() {
    state.patientSeq += 1;
    return `PMS-PAT-${String(state.patientSeq).padStart(4, '0')}`;
  }

  function nextInvoiceNumber(visitDate) {
    state.invoiceSeq += 1;
    const ym = String(visitDate || todayYmd()).slice(0, 7).replace('-', '');
    return `FAC-${ym}-${String(state.invoiceSeq).padStart(4, '0')}`;
  }

  // --- Patients ---
  function findPatientById(id) {
    return state.patients.find((p) => p.id === id) || null;
  }

  function createPatient(payload = {}, actor = 'Accueil') {
    const name = cleanStr(payload.name, 140);
    const phone = cleanStr(payload.phone, 40);
    if (!name) return { error: 'Le nom complet du patient est obligatoire.' };
    if (!phone) return { error: 'Le numéro de téléphone du patient est obligatoire.' };

    const patient = {
      id: makeId('pat'),
      code: nextPatientCode(),
      name,
      phone,
      email: cleanStr(payload.email, 140),
      gender: ['homme', 'femme', ''].includes(cleanStr(payload.gender, 20).toLowerCase())
        ? cleanStr(payload.gender, 20).toLowerCase()
        : '',
      birthDate: cleanStr(payload.birthDate, 30),
      address: cleanStr(payload.address, 180),
      bloodGroup: cleanStr(payload.bloodGroup, 10),
      insuranceType: cleanStr(payload.insuranceType || 'Particulier', 40),
      insuranceName: cleanStr(payload.insuranceName, 120),
      allergies: cleanStr(payload.allergies, 200),
      notes: cleanStr(payload.notes, 400),
      createdAt: new Date().toISOString(),
    };

    state.patients.unshift(patient);
    logAudit(actor, 'create_patient', 'patient', patient.id, `Patient enregistré : ${patient.name} (${patient.code})`);
    saveToDisk();
    return { patient };
  }

  function updatePatient(id, payload = {}, actor = 'Accueil') {
    const p = findPatientById(id);
    if (!p) return { notFound: true };
    if (payload.name !== undefined) {
      const n = cleanStr(payload.name, 140);
      if (!n) return { error: 'Le nom du patient ne peut pas être vide.' };
      p.name = n;
    }
    if (payload.phone !== undefined) p.phone = cleanStr(payload.phone, 40);
    if (payload.email !== undefined) p.email = cleanStr(payload.email, 140);
    if (payload.gender !== undefined) {
      const g = cleanStr(payload.gender, 20).toLowerCase();
      if (['homme', 'femme', ''].includes(g)) p.gender = g;
    }
    if (payload.birthDate !== undefined) p.birthDate = cleanStr(payload.birthDate, 30);
    if (payload.address !== undefined) p.address = cleanStr(payload.address, 180);
    if (payload.bloodGroup !== undefined) p.bloodGroup = cleanStr(payload.bloodGroup, 10);
    if (payload.insuranceType !== undefined) p.insuranceType = cleanStr(payload.insuranceType, 40);
    if (payload.insuranceName !== undefined) p.insuranceName = cleanStr(payload.insuranceName, 120);
    if (payload.allergies !== undefined) p.allergies = cleanStr(payload.allergies, 200);
    if (payload.notes !== undefined) p.notes = cleanStr(payload.notes, 400);

    // Keep cached patient name/phone updated on visits
    for (const v of state.visits) {
      if (v.patientId === p.id) {
        v.patientName = p.name;
        v.patientPhone = p.phone;
      }
    }

    logAudit(actor, 'update_patient', 'patient', p.id, `Fiche patient mise à jour : ${p.name} (${p.code})`);
    saveToDisk();
    return { patient: p };
  }

  function listPatients(query = {}) {
    const q = cleanStr(query.q, 100).toLowerCase();
    const visitSummaryByPatient = new Map();
    for (const v of state.visits) {
      if (v.voided) continue;
      const cur = visitSummaryByPatient.get(v.patientId) || {
        visitCount: 0,
        totalBilled: 0,
        totalPaid: 0,
        balanceDue: 0,
        lastVisitDate: null,
        lastServices: [],
      };
      cur.visitCount += 1;
      cur.totalBilled += v.totalAmount;
      cur.totalPaid += v.amountPaid;
      cur.balanceDue += v.balanceDue;
      if (!cur.lastVisitDate || v.visitDate > cur.lastVisitDate) {
        cur.lastVisitDate = v.visitDate;
        cur.lastServices = v.items.map((i) => i.serviceName);
      }
      visitSummaryByPatient.set(v.patientId, cur);
    }

    let rows = state.patients.map((p) => {
      const stats = visitSummaryByPatient.get(p.id) || {
        visitCount: 0,
        totalBilled: 0,
        totalPaid: 0,
        balanceDue: 0,
        lastVisitDate: null,
        lastServices: [],
      };
      return { ...p, ...stats };
    });

    if (q) {
      rows = rows.filter((p) =>
        `${p.code} ${p.name} ${p.phone} ${p.email} ${p.address} ${p.insuranceName}`
          .toLowerCase()
          .includes(q),
      );
    }
    return rows;
  }

  function getPatientProfile(patientId) {
    const patient = findPatientById(patientId);
    if (!patient) return null;
    const visits = state.visits
      .filter((v) => v.patientId === patientId && !v.voided)
      .map((v) => ({ ...v, notificationMessage: buildPatientNotificationMessage(v) }));
    const totalBilled = visits.reduce((s, v) => s + v.totalAmount, 0);
    const totalPaid = visits.reduce((s, v) => s + v.amountPaid, 0);
    const balanceDue = visits.reduce((s, v) => s + v.balanceDue, 0);
    return {
      patient,
      summary: {
        visitCount: visits.length,
        totalBilled,
        totalPaid,
        balanceDue,
      },
      visits,
    };
  }

  // --- Tariffs ---
  function listTariffs() {
    return state.tariffs.map((t) => ({ ...t }));
  }

  function upsertTariff(payload = {}, actor = 'Admin') {
    const id = cleanStr(payload.id, 60);
    const name = cleanStr(payload.name, 140);
    if (!name) return { error: 'Le libellé du service est obligatoire.' };
    const category = SERVICE_CATEGORIES.includes(payload.category) ? payload.category : 'Consultations';
    const price = cleanAmount(payload.price);
    const code =
      cleanStr(payload.code, 30).toUpperCase() ||
      `SRV-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    if (id) {
      const existing = state.tariffs.find((t) => t.id === id);
      if (!existing) return { notFound: true };
      existing.name = name;
      existing.category = category;
      existing.price = price;
      existing.code = code;
      if (payload.active !== undefined) existing.active = Boolean(payload.active);
      existing.updatedAt = new Date().toISOString();
      logAudit(actor, 'update_tariff', 'tariff', existing.id, `Tarif mis à jour : ${existing.name} (${formatFcfa(existing.price)})`);
      saveToDisk();
      return { tariff: { ...existing } };
    }

    const tariff = {
      id: makeId('tar'),
      code,
      name,
      category,
      price,
      active: payload.active !== false,
      updatedAt: new Date().toISOString(),
    };
    state.tariffs.push(tariff);
    logAudit(actor, 'create_tariff', 'tariff', tariff.id, `Nouveau service ajouté : ${tariff.name} (${formatFcfa(tariff.price)})`);
    saveToDisk();
    return { tariff: { ...tariff } };
  }

  // --- Visits / Billing / Patient Notification ---
  function recordVisit(payload = {}, actor = 'Accueil') {
    let patient = null;
    if (payload.patientId) {
      patient = findPatientById(payload.patientId);
      if (!patient) return { error: 'Patient sélectionné introuvable.' };
    } else if (payload.patient && typeof payload.patient === 'object') {
      const created = createPatient(payload.patient, actor);
      if (created.error) return { error: created.error };
      patient = created.patient;
    } else if (payload.patientName && payload.patientPhone) {
      // Match existing patient by exact normalized phone + name or register a new one
      const normPhone = cleanStr(payload.patientPhone, 40).replace(/\s+/g, '');
      const normName = cleanStr(payload.patientName, 140).toLowerCase();
      patient = state.patients.find(
        (p) => p.phone.replace(/\s+/g, '') === normPhone && p.name.toLowerCase() === normName,
      );
      if (!patient) {
        const created = createPatient(
          {
            name: payload.patientName,
            phone: payload.patientPhone,
            email: payload.patientEmail,
            address: payload.patientAddress,
            gender: payload.patientGender,
            birthDate: payload.patientBirthDate,
            insuranceType: payload.insuranceType,
            insuranceName: payload.insuranceName,
          },
          actor,
        );
        if (created.error) return { error: created.error };
        patient = created.patient;
      }
    } else {
      return { error: 'Veuillez identifier un patient (nom et téléphone) ou en sélectionner un existant.' };
    }

    // Hydrate any tariff-backed items with authoritative server prices unless explicit custom unitPrice passed
    const resolvedItems = (Array.isArray(payload.items) ? payload.items : []).map((raw) => {
      if (raw.tariffId) {
        const t = state.tariffs.find((x) => x.id === raw.tariffId);
        if (t) {
          return {
            tariffId: t.id,
            serviceCode: t.code,
            serviceName: raw.serviceName ? cleanStr(raw.serviceName, 140) : t.name,
            category: t.category,
            details: cleanStr(raw.details || raw.description || '', 220),
            isSupplement: false,
            unitPrice: raw.unitPrice !== undefined && raw.unitPrice !== '' ? raw.unitPrice : t.price,
            quantity: raw.quantity || 1,
          };
        }
      }
      return raw;
    });

    const financials = computeVisitFinancials(
      resolvedItems,
      payload.discount,
      payload.insuranceCoverage,
      payload.amountPaid,
      payload.paymentStatus,
    );

    if (financials.items.length === 0) {
      return { error: 'Ajoutez au moins un service ou acte médical effectué par le patient.' };
    }

    const paymentMethod = PAYMENT_METHODS.has(payload.paymentMethod)
      ? payload.paymentMethod
      : 'especes';
    const visitDate = normalizeDateYmd(payload.visitDate);
    const invoiceNumber = nextInvoiceNumber(visitDate);

    const visit = {
      id: makeId('vis'),
      invoiceNumber,
      patientId: patient.id,
      patientCode: patient.code,
      patientName: patient.name,
      patientPhone: patient.phone,
      patientAddress: patient.address || '',
      visitDate,
      practitioner: cleanStr(payload.practitioner, 120) || 'Non précisé',
      items: financials.items,
      grossAmount: financials.grossAmount,
      discount: financials.discount,
      totalAmount: financials.totalAmount,
      insuranceCoverage: financials.insuranceCoverage,
      insuranceName: cleanStr(payload.insuranceName || patient.insuranceName, 120),
      patientDue: financials.patientDue,
      amountPaid: financials.amountPaid,
      balanceDue: financials.balanceDue,
      paymentMethod,
      paymentStatus: financials.paymentStatus,
      notes: cleanStr(payload.notes, 400),
      sourceRdvId: cleanStr(payload.sourceRdvId, 60) || null,
      notifiedAt: null,
      notifiedChannel: null,
      voided: false,
      createdBy: cleanStr(actor, 100),
      createdAt: new Date().toISOString(),
    };

    state.visits.unshift(visit);
    logAudit(
      actor,
      'record_visit',
      'visit',
      visit.id,
      `Passage facturé ${visit.invoiceNumber} — ${patient.name} (${visit.items.map((i) => i.serviceName).join(', ')}) : ${formatFcfa(visit.totalAmount)}`,
    );
    saveToDisk();

    return {
      visit: {
        ...visit,
        notificationMessage: buildPatientNotificationMessage(visit),
      },
      patient,
    };
  }

  function updateVisit(id, payload = {}, actor = 'Accueil') {
    const visit = state.visits.find((v) => v.id === id);
    if (!visit) return { notFound: true };

    if (payload.voided === true) {
      visit.voided = true;
      logAudit(actor, 'void_visit', 'visit', visit.id, `Facture annulée : ${visit.invoiceNumber} (${visit.patientName})`);
      saveToDisk();
      return { visit: { ...visit, notificationMessage: buildPatientNotificationMessage(visit) } };
    }

    if (payload.markNotified) {
      const ch = ['whatsapp', 'sms', 'imprime', 'email'].includes(payload.notifiedChannel)
        ? payload.notifiedChannel
        : 'whatsapp';
      visit.notifiedAt = new Date().toISOString();
      visit.notifiedChannel = ch;
      logAudit(actor, 'notify_patient', 'visit', visit.id, `Patient notifié (${ch}) pour ${visit.invoiceNumber}`);
    }

    if (payload.settleBalance === true) {
      visit.amountPaid = visit.patientDue;
      visit.balanceDue = 0;
      visit.paymentStatus = 'paye';
      if (PAYMENT_METHODS.has(payload.paymentMethod)) {
        visit.paymentMethod = payload.paymentMethod;
      }
      logAudit(actor, 'settle_visit', 'visit', visit.id, `Solde encaissé pour ${visit.invoiceNumber} (${visit.patientName})`);
    } else if (payload.addPayment !== undefined) {
      const extra = cleanAmount(payload.addPayment);
      visit.amountPaid = Math.min(visit.patientDue, visit.amountPaid + extra);
      visit.balanceDue = Math.max(0, visit.patientDue - visit.amountPaid);
      visit.paymentStatus = visit.balanceDue === 0 ? 'paye' : visit.amountPaid > 0 ? 'partiel' : 'impaye';
      if (PAYMENT_METHODS.has(payload.paymentMethod)) {
        visit.paymentMethod = payload.paymentMethod;
      }
      logAudit(actor, 'partial_payment', 'visit', visit.id, `Paiement ${formatFcfa(extra)} enregistré sur ${visit.invoiceNumber}`);
    }

    saveToDisk();
    return { visit: { ...visit, notificationMessage: buildPatientNotificationMessage(visit) } };
  }

  function listVisits(query = {}) {
    const month = normalizeMonthFilter(query.month || 'all');
    const q = cleanStr(query.q, 100).toLowerCase();
    const status = cleanStr(query.status, 20).toLowerCase();
    const service = cleanStr(query.service, 140).toLowerCase();

    let rows = state.visits.filter((v) => !v.voided);
    if (month !== 'all') {
      rows = rows.filter((v) => v.visitDate.startsWith(month));
    }
    if (status && ['paye', 'partiel', 'impaye'].includes(status)) {
      rows = rows.filter((v) => v.paymentStatus === status);
    }
    if (service) {
      rows = rows.filter((v) =>
        v.items.some((it) => it.serviceName.toLowerCase().includes(service)),
      );
    }
    if (q) {
      rows = rows.filter((v) =>
        `${v.invoiceNumber} ${v.patientCode} ${v.patientName} ${v.patientPhone} ${v.practitioner} ${v.items.map((i) => i.serviceName).join(' ')}`
          .toLowerCase()
          .includes(q),
      );
    }

    return rows.map((v) => ({
      ...v,
      notificationMessage: buildPatientNotificationMessage(v),
    }));
  }

  // --- Expenses ---
  function addExpense(payload = {}, actor = 'Admin') {
    const label = cleanStr(payload.label, 160);
    const amount = cleanAmount(payload.amount);
    if (!label) return { error: 'Le libellé de la dépense est obligatoire.' };
    if (amount <= 0) return { error: 'Le montant de la dépense doit être supérieur à 0 FCFA.' };

    const category = EXPENSE_CATEGORIES.includes(payload.category)
      ? payload.category
      : 'Autres charges';
    const paymentMethod = PAYMENT_METHODS.has(payload.paymentMethod)
      ? payload.paymentMethod
      : 'especes';

    const expense = {
      id: makeId('exp'),
      date: normalizeDateYmd(payload.date),
      label,
      category,
      amount,
      paymentMethod,
      notes: cleanStr(payload.notes, 300),
      createdBy: cleanStr(actor, 100),
      createdAt: new Date().toISOString(),
    };
    state.expenses.unshift(expense);
    logAudit(actor, 'add_expense', 'expense', expense.id, `Dépense enregistrée : ${label} (${formatFcfa(amount)})`);
    saveToDisk();
    return { expense };
  }

  function deleteExpense(id, actor = 'Admin') {
    const idx = state.expenses.findIndex((e) => e.id === id);
    if (idx === -1) return { notFound: true };
    const [removed] = state.expenses.splice(idx, 1);
    logAudit(actor, 'delete_expense', 'expense', id, `Dépense supprimée : ${removed.label}`);
    saveToDisk();
    return { ok: true };
  }

  function listExpenses(monthInput = 'all') {
    const month = normalizeMonthFilter(monthInput || 'all');
    if (month === 'all') return state.expenses.map((e) => ({ ...e }));
    return state.expenses.filter((e) => e.date.startsWith(month)).map((e) => ({ ...e }));
  }

  // --- Real-Time Analytics & Monthly Financial Report ---
  function getAnalytics(monthInput = currentMonthYm(), operationalSummary = {}) {
    const month = normalizeMonthFilter(monthInput);
    const activeVisits = state.visits.filter((v) => !v.voided);
    const periodVisits =
      month === 'all' ? activeVisits : activeVisits.filter((v) => v.visitDate.startsWith(month));
    const periodExpenses =
      month === 'all' ? state.expenses : state.expenses.filter((e) => e.date.startsWith(month));

    const totalBilled = periodVisits.reduce((s, v) => s + v.totalAmount, 0);
    const totalCollected = periodVisits.reduce((s, v) => s + v.amountPaid, 0);
    const totalInsuranceDue = periodVisits.reduce((s, v) => s + v.insuranceCoverage, 0);
    const totalPatientBalance = periodVisits.reduce((s, v) => s + v.balanceDue, 0);
    const totalExpenses = periodExpenses.reduce((s, e) => s + e.amount, 0);
    const netResult = totalCollected - totalExpenses;
    const netMarginPct = totalCollected > 0 ? Math.round((netResult / totalCollected) * 100) : 0;

    const uniquePatientsSet = new Set(periodVisits.map((v) => v.patientId));
    const totalActs = periodVisits.reduce(
      (s, v) => s + v.items.reduce((is, it) => is + it.quantity, 0),
      0,
    );
    const averageTicket = periodVisits.length > 0 ? Math.round(totalBilled / periodVisits.length) : 0;

    // Service aggregation (count + revenue)
    const serviceMap = new Map();
    const categoryMap = new Map();
    const paymentMap = new Map();
    const practitionerMap = new Map();
    const dailyMap = new Map();

    for (const v of periodVisits) {
      // Payment method totals (actual collected)
      const pmKey = v.paymentMethod || 'especes';
      const pmCur = paymentMap.get(pmKey) || {
        method: pmKey,
        label: PAYMENT_METHOD_LABELS[pmKey] || pmKey,
        count: 0,
        amount: 0,
      };
      pmCur.count += 1;
      pmCur.amount += v.amountPaid;
      paymentMap.set(pmKey, pmCur);

      // Practitioner totals
      const prKey = v.practitioner || 'Non précisé';
      const prCur = practitionerMap.get(prKey) || { practitioner: prKey, visits: 0, acts: 0, revenue: 0 };
      prCur.visits += 1;
      prCur.revenue += v.totalAmount;

      // Daily revenue
      const dayCur = dailyMap.get(v.visitDate) || { date: v.visitDate, billed: 0, collected: 0, expenses: 0, net: 0, visits: 0 };
      dayCur.billed += v.totalAmount;
      dayCur.collected += v.amountPaid;
      dayCur.visits += 1;
      dailyMap.set(v.visitDate, dayCur);

      // Distribute visit discount proportionally across items for accurate net revenue per service
      const discountRatio = v.grossAmount > 0 ? v.totalAmount / v.grossAmount : 1;

      for (const it of v.items) {
        const netItemRev = Math.round(it.lineTotal * discountRatio);
        prCur.acts += it.quantity;

        const sKey = it.serviceName;
        const sCur = serviceMap.get(sKey) || {
          serviceName: it.serviceName,
          category: it.category,
          count: 0,
          revenue: 0,
          unitPrice: it.unitPrice,
        };
        sCur.count += it.quantity;
        sCur.revenue += netItemRev;
        sCur.unitPrice = it.unitPrice;
        serviceMap.set(sKey, sCur);

        const cCur = categoryMap.get(it.category) || { category: it.category, count: 0, revenue: 0 };
        cCur.count += it.quantity;
        cCur.revenue += netItemRev;
        categoryMap.set(it.category, cCur);
      }

      practitionerMap.set(prKey, prCur);
    }

    const serviceStats = Array.from(serviceMap.values()).map((s) => ({
      ...s,
      demandSharePct: totalActs > 0 ? Math.round((s.count / totalActs) * 100) : 0,
      revenueSharePct: totalBilled > 0 ? Math.round((s.revenue / totalBilled) * 100) : 0,
      avgPrice: s.count > 0 ? Math.round(s.revenue / s.count) : s.unitPrice,
    }));

    const topServicesByDemand = [...serviceStats].sort(
      (a, b) => b.count - a.count || b.revenue - a.revenue,
    );
    const topServicesByRevenue = [...serviceStats].sort(
      (a, b) => b.revenue - a.revenue || b.count - a.count,
    );

    const byCategory = Array.from(categoryMap.values())
      .map((c) => ({
        ...c,
        revenueSharePct: totalBilled > 0 ? Math.round((c.revenue / totalBilled) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const byPaymentMethod = Array.from(paymentMap.values())
      .map((p) => ({
        ...p,
        sharePct: totalCollected > 0 ? Math.round((p.amount / totalCollected) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const byPractitioner = Array.from(practitionerMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );

    const expensesByCategoryMap = new Map();
    for (const e of periodExpenses) {
      const cur = expensesByCategoryMap.get(e.category) || { category: e.category, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += e.amount;
      expensesByCategoryMap.set(e.category, cur);

      const dayExp = dailyMap.get(e.date) || { date: e.date, billed: 0, collected: 0, expenses: 0, net: 0, visits: 0 };
      dayExp.expenses += e.amount;
      dailyMap.set(e.date, dayExp);
    }
    const expensesByCategory = Array.from(expensesByCategoryMap.values())
      .map((c) => ({
        ...c,
        sharePct: totalExpenses > 0 ? Math.round((c.amount / totalExpenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Build daily series for curves (revenue, expenses, net)
    const dailySeries = Array.from(dailyMap.values())
      .map((d) => ({ ...d, net: d.collected - d.expenses }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Available months dropdown options
    const monthsSet = new Set([currentMonthYm()]);
    for (const v of activeVisits) monthsSet.add(v.visitDate.slice(0, 7));
    for (const e of state.expenses) monthsSet.add(e.date.slice(0, 7));
    const availableMonths = Array.from(monthsSet).sort((a, b) => b.localeCompare(a));

    // Continuous 6-month historical comparison ending at selected (or current) month
    const anchorYm = month === 'all' ? currentMonthYm() : month;
    const [anchorY, anchorM] = anchorYm.split('-').map((n) => parseInt(n, 10));
    const sixMonthKeys = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const dt = new Date(Date.UTC(anchorY, anchorM - 1 - offset, 1));
      const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      sixMonthKeys.push(ym);
    }

    const monthlyRollup = new Map();
    for (const m of sixMonthKeys) {
      monthlyRollup.set(m, { month: m, billed: 0, collected: 0, expenses: 0, net: 0, visits: 0 });
    }
    for (const v of activeVisits) {
      const m = v.visitDate.slice(0, 7);
      const r = monthlyRollup.get(m);
      if (r) {
        r.billed += v.totalAmount;
        r.collected += v.amountPaid;
        r.visits += 1;
      }
    }
    for (const e of state.expenses) {
      const m = e.date.slice(0, 7);
      const r = monthlyRollup.get(m);
      if (r) r.expenses += e.amount;
    }
    const monthlyTrend = sixMonthKeys.map((m) => {
      const r = monthlyRollup.get(m);
      return { ...r, net: r.collected - r.expenses };
    });

    const today = todayYmd();
    const todayMs = Date.parse(`${today}T00:00:00Z`) || Date.now();
    const unpaidVisitsRaw = periodVisits.filter((v) => v.balanceDue > 0);
    const unpaidVisits = unpaidVisitsRaw
      .map((v) => {
        const vMs = Date.parse(`${v.visitDate}T00:00:00Z`) || todayMs;
        const daysSince = Math.max(0, Math.round((todayMs - vMs) / 86400000));
        return {
          id: v.id,
          invoiceNumber: v.invoiceNumber,
          visitDate: v.visitDate,
          patientId: v.patientId,
          patientName: v.patientName,
          patientCode: v.patientCode,
          patientPhone: v.patientPhone,
          totalAmount: v.totalAmount,
          amountPaid: v.amountPaid,
          balanceDue: v.balanceDue,
          paymentStatus: v.paymentStatus,
          paymentMethod: v.paymentMethod,
          daysSince,
        };
      })
      .sort((a, b) => b.balanceDue - a.balanceDue || b.daysSince - a.daysSince);

    const todayVisits = activeVisits.filter((v) => v.visitDate === today);
    const todayCollected = todayVisits.reduce((s, v) => s + v.amountPaid, 0);
    const todayExpenses = state.expenses
      .filter((e) => e.date === today)
      .reduce((s, e) => s + e.amount, 0);
    const todayNetCash = todayCollected - todayExpenses;

    const todayPmMap = new Map();
    for (const v of todayVisits) {
      const pmKey = v.paymentMethod || 'especes';
      const cur = todayPmMap.get(pmKey) || {
        method: pmKey,
        label: PAYMENT_METHOD_LABELS[pmKey] || pmKey,
        count: 0,
        amount: 0,
      };
      cur.count += 1;
      cur.amount += v.amountPaid;
      todayPmMap.set(pmKey, cur);
    }
    const todayByPaymentMethod = Array.from(todayPmMap.values()).sort((a, b) => b.amount - a.amount);

    const patientBillable = Math.max(0, totalBilled - totalInsuranceDue);
    const collectionRatePct =
      patientBillable > 0 ? Math.min(100, Math.round((totalCollected / patientBillable) * 100)) : 0;
    const ipmClaimsCount = periodVisits.filter((v) => v.insuranceCoverage > 0).length;

    return {
      month,
      availableMonths,
      kpis: {
        totalBilled,
        totalCollected,
        totalInsuranceDue,
        totalPatientBalance,
        totalExpenses,
        netResult,
        netMarginPct,
        collectionRatePct,
        visitCount: periodVisits.length,
        totalActs,
        averageTicket,
        uniquePatientsInPeriod: uniquePatientsSet.size,
        totalRegisteredPatients: state.patients.length,
        todayVisitsCount: todayVisits.length,
        todayCollected,
        todayExpenses,
        todayNetCash,
        unpaidCount: unpaidVisits.length,
        ipmClaimsCount,
        pendingRdvs: Number(operationalSummary.pendingRdvs) || 0,
        totalRdvs: Number(operationalSummary.totalRdvs) || 0,
        pendingQuotes: Number(operationalSummary.pendingQuotes) || 0,
        totalQuotes: Number(operationalSummary.totalQuotes) || 0,
      },
      topRequestedService: topServicesByDemand[0] || null,
      topRevenueService: topServicesByRevenue[0] || null,
      topServicesByDemand,
      topServicesByRevenue,
      byCategory,
      byPaymentMethod,
      todayByPaymentMethod,
      byPractitioner,
      expensesByCategory,
      dailySeries,
      monthlyTrend,
      unpaidVisits: unpaidVisits.slice(0, 12),
      recentVisits: periodVisits.slice(0, 8).map((v) => ({
        ...v,
        notificationMessage: buildPatientNotificationMessage(v),
      })),
      recentAudit: state.audit.slice(0, 12),
    };
  }

  function buildMonthlyCsv(monthInput = currentMonthYm()) {
    const month = normalizeMonthFilter(monthInput);
    const visits = listVisits({ month });
    const expenses = listExpenses(month);
    const esc = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = [
      ['Type', 'Date', 'Référence', 'Patient / Libellé', 'Dossier', 'Téléphone', 'Services / Catégorie', 'Praticien', 'Facturé (FCFA)', 'IPM/Assurance (FCFA)', 'Encaissé (FCFA)', 'Reste dû (FCFA)', 'Dépense (FCFA)', 'Mode', 'Statut']
        .map(esc)
        .join(';'),
    ];

    for (const v of visits) {
      lines.push(
        [
          'Recette',
          v.visitDate,
          v.invoiceNumber,
          v.patientName,
          v.patientCode,
          v.patientPhone,
          v.items
            .map((i) => `${i.isSupplement ? '[Supplément] ' : ''}${i.serviceName}${i.details ? ' - ' + i.details : ''} (${i.quantity}x${i.unitPrice})`)
            .join(' + '),
          v.practitioner,
          v.totalAmount,
          v.insuranceCoverage,
          v.amountPaid,
          v.balanceDue,
          0,
          PAYMENT_METHOD_LABELS[v.paymentMethod] || v.paymentMethod,
          v.paymentStatus,
        ]
          .map(esc)
          .join(';'),
      );
    }

    for (const e of expenses) {
      lines.push(
        [
          'Dépense',
          e.date,
          e.id,
          e.label,
          '',
          '',
          e.category,
          e.createdBy,
          0,
          0,
          0,
          0,
          e.amount,
          PAYMENT_METHOD_LABELS[e.paymentMethod] || e.paymentMethod,
          'charge',
        ]
          .map(esc)
          .join(';'),
      );
    }

    // UTF-8 BOM for direct French Excel opening
    return `\uFEFF${lines.join('\n')}\n`;
  }

  function syncSnapshot(snapshot = {}, actor = 'Synchronisation') {
    const counts = { patients: 0, visits: 0, expenses: 0, tariffs: 0 };
    if (!snapshot || typeof snapshot !== 'object') {
      return { synced: counts, lastResetAt: state.lastResetAt };
    }

    const savedAt = typeof snapshot.savedAt === 'string' ? snapshot.savedAt : '';
    if (state.lastResetAt && (!savedAt || savedAt < state.lastResetAt)) {
      return { synced: counts, lastResetAt: state.lastResetAt, ignoredStale: true };
    }

    let changed = false;

    const existingPatIds = new Set(state.patients.map((p) => p.id));
    const existingPatCodes = new Set(state.patients.map((p) => p.code));
    for (const rawP of Array.isArray(snapshot.patients) ? snapshot.patients.slice(0, 2000) : []) {
      if (!rawP || typeof rawP !== 'object') continue;
      const id = cleanStr(rawP.id, 60);
      const name = cleanStr(rawP.name, 140);
      const phone = cleanStr(rawP.phone, 40);
      if (!id || !name || !phone) continue;
      const code = cleanStr(rawP.code, 40) || nextPatientCode();
      const seqMatch = /^PMS-PAT-(\d+)$/.exec(code);
      if (seqMatch) {
        state.patientSeq = Math.max(state.patientSeq, parseInt(seqMatch[1], 10) || 0);
      }
      if (!existingPatIds.has(id) && !existingPatCodes.has(code)) {
        state.patients.push({
          id,
          code,
          name,
          phone,
          email: cleanStr(rawP.email, 140),
          gender: ['homme', 'femme', ''].includes(cleanStr(rawP.gender, 20).toLowerCase())
            ? cleanStr(rawP.gender, 20).toLowerCase()
            : '',
          birthDate: cleanStr(rawP.birthDate, 30),
          address: cleanStr(rawP.address, 180),
          bloodGroup: cleanStr(rawP.bloodGroup, 10),
          insuranceType: cleanStr(rawP.insuranceType || 'Particulier', 40),
          insuranceName: cleanStr(rawP.insuranceName, 120),
          allergies: cleanStr(rawP.allergies, 200),
          notes: cleanStr(rawP.notes, 400),
          createdAt: cleanStr(rawP.createdAt, 40) || new Date().toISOString(),
        });
        existingPatIds.add(id);
        existingPatCodes.add(code);
        counts.patients += 1;
        changed = true;
      }
    }

    const existingVisitById = new Map(state.visits.map((v) => [v.id, v]));
    const existingVisitNums = new Set(state.visits.map((v) => v.invoiceNumber));
    for (const rawV of Array.isArray(snapshot.visits) ? snapshot.visits.slice(0, 4000) : []) {
      if (!rawV || typeof rawV !== 'object') continue;
      const id = cleanStr(rawV.id, 60);
      const patientName = cleanStr(rawV.patientName, 140);
      if (!id || !patientName) continue;
      const invoiceNumber = cleanStr(rawV.invoiceNumber, 50) || nextInvoiceNumber(rawV.visitDate);
      const invMatch = /-(\d+)$/.exec(invoiceNumber);
      if (invMatch) {
        state.invoiceSeq = Math.max(state.invoiceSeq, parseInt(invMatch[1], 10) || 0);
      }

      const match = existingVisitById.get(id);
      if (!match && !existingVisitNums.has(invoiceNumber)) {
        const calc = computeVisitFinancials(
          rawV.items,
          rawV.discount,
          rawV.insuranceCoverage,
          rawV.amountPaid,
        );
        if (calc.items.length === 0) continue;
        const pm = PAYMENT_METHODS.has(rawV.paymentMethod) ? rawV.paymentMethod : 'especes';
        const restored = {
          id,
          invoiceNumber,
          patientId: cleanStr(rawV.patientId, 60),
          patientCode: cleanStr(rawV.patientCode, 40),
          patientName,
          patientPhone: cleanStr(rawV.patientPhone, 40),
          patientAddress: cleanStr(rawV.patientAddress, 180),
          visitDate: normalizeDateYmd(rawV.visitDate),
          practitioner: cleanStr(rawV.practitioner, 120) || 'Non précisé',
          items: calc.items,
          grossAmount: calc.grossAmount,
          discount: calc.discount,
          totalAmount: calc.totalAmount,
          insuranceCoverage: calc.insuranceCoverage,
          insuranceName: cleanStr(rawV.insuranceName, 120),
          patientDue: calc.patientDue,
          amountPaid: calc.amountPaid,
          balanceDue: calc.balanceDue,
          paymentMethod: pm,
          paymentStatus: calc.paymentStatus,
          notes: cleanStr(rawV.notes, 400),
          sourceRdvId: cleanStr(rawV.sourceRdvId, 60) || null,
          notifiedAt: cleanStr(rawV.notifiedAt, 40) || null,
          notifiedChannel: cleanStr(rawV.notifiedChannel, 40) || null,
          voided: Boolean(rawV.voided),
          createdBy: cleanStr(rawV.createdBy || actor, 100),
          createdAt: cleanStr(rawV.createdAt, 40) || new Date().toISOString(),
        };
        state.visits.push(restored);
        existingVisitById.set(id, restored);
        existingVisitNums.add(invoiceNumber);
        counts.visits += 1;
        changed = true;
      } else if (match) {
        let updatedVisit = false;
        if (rawV.voided === true && !match.voided) {
          match.voided = true;
          updatedVisit = true;
        }
        const inPaid = cleanAmount(rawV.amountPaid);
        if (inPaid > match.amountPaid && inPaid <= match.patientDue) {
          match.amountPaid = inPaid;
          match.balanceDue = Math.max(0, match.patientDue - match.amountPaid);
          match.paymentStatus = match.balanceDue === 0 ? 'paye' : 'partiel';
          updatedVisit = true;
        }
        if (updatedVisit) {
          counts.visits += 1;
          changed = true;
        }
      }
    }

    if (changed) {
      state.patients.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      state.visits.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    }

    const existingExpIds = new Set(state.expenses.map((e) => e.id));
    for (const rawE of Array.isArray(snapshot.expenses) ? snapshot.expenses.slice(0, 3000) : []) {
      if (!rawE || typeof rawE !== 'object') continue;
      const id = cleanStr(rawE.id, 60);
      const label = cleanStr(rawE.label, 180);
      const amount = cleanAmount(rawE.amount);
      if (!id || !label || amount <= 0 || existingExpIds.has(id)) continue;
      state.expenses.push({
        id,
        date: normalizeDateYmd(rawE.date),
        category: EXPENSE_CATEGORIES.includes(rawE.category) ? rawE.category : 'Autres charges',
        label,
        amount,
        paymentMethod: PAYMENT_METHODS.has(rawE.paymentMethod) ? rawE.paymentMethod : 'especes',
        notes: cleanStr(rawE.notes, 300),
        createdBy: cleanStr(rawE.createdBy || actor, 100),
        createdAt: cleanStr(rawE.createdAt, 40) || new Date().toISOString(),
      });
      existingExpIds.add(id);
      counts.expenses += 1;
      changed = true;
    }
    if (counts.expenses > 0) {
      state.expenses.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    }

    for (const rawT of Array.isArray(snapshot.tariffs) ? snapshot.tariffs.slice(0, 200) : []) {
      if (!rawT || typeof rawT !== 'object') continue;
      const id = cleanStr(rawT.id, 60);
      const name = cleanStr(rawT.name, 140);
      if (!name) continue;
      const existingT =
        state.tariffs.find((t) => (id && t.id === id) || (rawT.code && t.code === cleanStr(rawT.code, 30)));
      if (!existingT) {
        state.tariffs.push({
          id: id || makeId('tar'),
          code: cleanStr(rawT.code, 30) || `PMS-${state.tariffs.length + 1}`,
          name,
          category: SERVICE_CATEGORIES.includes(rawT.category) ? rawT.category : 'Consultations',
          price: cleanAmount(rawT.price),
          active: rawT.active !== false,
          updatedAt: cleanStr(rawT.updatedAt, 40) || new Date().toISOString(),
        });
        counts.tariffs += 1;
        changed = true;
      } else if (
        rawT.updatedAt &&
        (!existingT.updatedAt || String(rawT.updatedAt) > String(existingT.updatedAt))
      ) {
        existingT.price = cleanAmount(rawT.price);
        if (rawT.active !== undefined) existingT.active = Boolean(rawT.active);
        existingT.updatedAt = cleanStr(rawT.updatedAt, 40);
        counts.tariffs += 1;
        changed = true;
      }
    }

    if (changed) {
      logAudit(
        actor,
        'sync_snapshot',
        'finance',
        'sync',
        `Synchronisation automatique (${counts.patients} patient(s), ${counts.visits} reçu(s), ${counts.expenses} dépense(s))`,
      );
      saveToDisk();
    }

    return { synced: counts, lastResetAt: state.lastResetAt };
  }

  function resetAll(actor = 'Admin') {
    state.lastResetAt = new Date().toISOString();
    state.patientSeq = 0;
    state.invoiceSeq = 0;
    state.patients = [];
    state.visits = [];
    state.expenses = [];
    state.audit = [];
    if (actor) {
      logAudit(actor, 'reset', 'finance', 'all', 'Données financières et dossiers patients remis à zéro');
    }
    saveToDisk();
  }

  return {
    SERVICE_CATEGORIES,
    EXPENSE_CATEGORIES,
    PAYMENT_METHOD_LABELS,
    PRACTITIONERS,
    getLastResetAt: () => state.lastResetAt,
    listTariffs,
    upsertTariff,
    listPatients,
    createPatient,
    updatePatient,
    getPatientProfile,
    listVisits,
    recordVisit,
    updateVisit,
    listExpenses,
    addExpense,
    deleteExpense,
    getAnalytics,
    buildMonthlyCsv,
    syncSnapshot,
    resetAll,
  };
}

module.exports = {
  createFinanceStore,
  computeVisitFinancials,
  buildPatientNotificationMessage,
  formatFcfa,
  DEFAULT_TARIFFS,
  SERVICE_CATEGORIES,
  EXPENSE_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  PRACTITIONERS,
};

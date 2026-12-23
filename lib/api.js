'use strict';

/**
 * API de l'Espace Clinique (/api/auth, /api/clinic, /api/supervision) + formulaires publics du site.
 * Chaque requête : session vérifiée en base, droits du module contrôlés, action tracée dans le journal d'audit.
 */

const express = require('express');
const sec = require('./security');
const P = require('./permissions');
const { openDatabase } = require('./db');
const { createAuthService } = require('./auth-service');
const { createClinicService, HttpError, APPOINTMENT_STATUSES } = require('./clinic-service');
const { createTrashService, TrashError } = require('./trash-service');
const { verifyChain } = require('./audit');

const COOKIE = 'pms_sid';

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

function sameOrigin(req) {
  const hosts = new Set();
  for (const raw of [req.get('x-forwarded-host'), req.get('host')]) {
    if (!raw) continue;
    for (const h of String(raw).split(',')) hosts.add(h.trim().toLowerCase().replace(/:(80|443)$/, ''));
  }
  const origin = req.get('origin');
  if (origin) {
    try {
      return hosts.has(new URL(origin).host.toLowerCase().replace(/:(80|443)$/, ''));
    } catch {
      return false;
    }
  }
  const site = String(req.get('sec-fetch-site') || '').toLowerCase();
  return !site || site === 'same-origin' || site === 'none';
}

/** Limiteur simple en mémoire (complète le verrouillage en base, qui fonctionne aussi en serverless). */
function rateLimiter({ windowMs, max }) {
  const hits = new Map();
  const check = (key) => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, n: 1 });
      if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
      return true;
    }
    entry.n += 1;
    return entry.n <= max;
  };
  /** Vérifie sans compter (pour ne compter que les échecs). */
  check.allowed = (key) => {
    const entry = hits.get(key);
    return !entry || Date.now() - entry.start > windowMs || entry.n < max;
  };
  return check;
}

function createApiRouter(options = {}) {
  const env = options.env || process.env;
  const router = express.Router();
  let services = null;
  let initError = null;
  let lastFailure = 0;
  const isPermanent = (err) => err && ['NO_KEY', 'DB_NOT_CONFIGURED'].includes(err.code);
  // La base gratuite se met en veille : la première connexion à son réveil échoue parfois.
  // On réessaie jusqu'à 4 fois (≈ 1 s, 2 s, 3 s d'attente) avant d'afficher une erreur.
  async function start() {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const out = await startOnce();
      if (out || isPermanent(initError) || options.memoryDb || options.db) return out;
      if (attempt < 4) await new Promise((r) => setTimeout(r, attempt * 1000));
    }
    return null;
  }
  async function startOnce() {
    let db = null;
    try {
      const cipher = sec.createCipher(options.encryptionKey || env.DATA_ENCRYPTION_KEY);
      if (!cipher.ready) {
        const err = new Error(
          'Clé de chiffrement absente : ajoutez DATA_ENCRYPTION_KEY (32 octets en base64) dans les variables d’environnement.',
        );
        err.code = 'NO_KEY';
        throw err;
      }
      db = options.db || (await openDatabase({ memory: options.memoryDb, rootDir: options.rootDir, env }));
      const auth = createAuthService({ db, cipher, env });
      const clinic = createClinicService({ db, cipher });
      await auth.bootstrapUsers();
      await auth.syncFixedPasswords();
      await clinic.bootstrapClinic();
      const trash = createTrashService({ db, auth });
      services = { db, auth, clinic, trash };
      initError = null;
      return services;
    } catch (err) {
      initError = err;
      lastFailure = Date.now();
      if (!options.quiet) console.error('[espace-clinique] Initialisation impossible :', err.message);
      if (db && !options.db) {
        try {
          await db.close();
        } catch {}
      }
      return null;
    }
  }
  // Une panne passagère (base en veille, réseau) ne bloque plus l'espace : on réessaie à la requête suivante.
  let init = start();
  let starting = false;
  async function ensureReady() {
    if (services) return services;
    await init;
    if (!services && !isPermanent(initError) && !starting) {
      // Une seule relance à la fois, partagée par toutes les requêtes en attente.
      starting = true;
      init = start().finally(() => {
        starting = false;
      });
    }
    await init;
    return services;
  }

  router.ready = init;

  router.use(async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    await ensureReady();
    if (!services) {
      return res.status(503).json({
        error: 'L’espace clinique est momentanément indisponible (configuration serveur incomplète).',
        detail: initError && ['DB_NOT_CONFIGURED', 'NO_KEY'].includes(initError.code) ? initError.message : undefined,
      });
    }
    req.svc = services;
    return next();
  });

  const loginLimiter = rateLimiter({ windowMs: 10 * 60_000, max: 40 });
  const publicLimiter = rateLimiter({ windowMs: 10 * 60_000, max: 12 });

  const meta = (req) => ({ ip: req.ip || '', ua: req.get('user-agent') || '' });

  function setCookie(req, res, token, maxAgeSec) {
    const secure = req.secure || String(req.get('x-forwarded-proto') || '').startsWith('https');
    res.setHeader(
      'Set-Cookie',
      `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`,
    );
  }

  function clearCookie(req, res) {
    setCookie(req, res, '', 0);
  }

  const wrap = (fn) => async (req, res) => {
    try {
      const out = await fn(req, res);
      if (out === undefined || res.headersSent) return;
      if (out && typeof out === 'object' && 'status' in out && typeof out.status === 'number' && ('error' in out || out.__raw)) {
        const { status, __raw, ...body } = out;
        return res.status(status).json(body);
      }
      return res.json(out);
    } catch (err) {
      if (err instanceof HttpError || err instanceof TrashError) return res.status(err.status).json({ error: err.message, ...err.extra });
      if (!options.quiet) console.error('[espace-clinique]', err);
      return res.status(500).json({ error: 'Erreur interne. L’incident a été enregistré.' });
    }
  };

  /** Protection CSRF : en-tête applicatif obligatoire + même origine sur toutes les actions. */
  function guard(req, res, next) {
    const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (mutation && (req.get('x-pms-request') !== '1' || !sameOrigin(req))) {
      return res.status(403).json({ error: 'Requête refusée (origine non autorisée).' });
    }
    return next();
  }

  async function loadSession(req, res, next) {
    const token = parseCookies(req.get('cookie'))[COOKIE];
    const ctx = token ? await req.svc.auth.authenticate(token) : null;
    if (ctx && ctx.expired) {
      clearCookie(req, res);
      return res.status(401).json({ error: 'Session expirée après inactivité. Reconnectez-vous.', code: 'expired' });
    }
    if (!ctx) {
      if (token) clearCookie(req, res);
      return res.status(401).json({ error: 'Connexion requise.', code: 'auth' });
    }
    req.auth = ctx;
    req.ctx = { user: ctx.user, actor: req.svc.auth.actorOf(ctx.user), ip: req.ip || '' };
    return next();
  }

  function requireActive(req, res, next) {
    if (req.auth.session.stage !== 'active') {
      return res.status(403).json({ error: 'Terminez d’abord la connexion sécurisée.', code: 'stage', stage: req.auth.session.stage });
    }
    return next();
  }

  const need = (moduleKey, level = 'lecture') => (req, res, next) => {
    if (!P.can(req.auth.user, moduleKey, level)) {
      const label = P.MODULES.find((m) => m.key === moduleKey)?.label || moduleKey;
      return res.status(403).json({
        error: `Accès refusé : ${level === 'ecriture' ? 'modification' : 'consultation'} du module « ${label} » non autorisée pour votre compte.`,
        code: 'forbidden',
      });
    }
    return next();
  };

  function supervisor(req, res, next) {
    if (!P.isSupervisor(req.auth.user)) return res.status(403).json({ error: 'Réservé au superviseur.', code: 'forbidden' });
    return next();
  }

  /** Catalogue des organismes : liste sénégalaise + organismes ajoutés dans Paramètres (taux indicatifs). */
  function insurerCatalog(clinicInfo) {
    const rates = (clinicInfo && clinicInfo.insurerRates) || {};
    const out = P.INSURERS_SN.map((i) => ({ ...i, rate: Number.isFinite(rates[i.name]) ? rates[i.name] : i.rate }));
    const known = new Set(out.map((i) => i.name.toLowerCase()));
    for (const name of (clinicInfo && clinicInfo.insurers) || []) {
      const low = String(name).toLowerCase();
      if (known.has(low) || out.some((i) => i.name.toLowerCase().startsWith(`${low} `) || i.name.toLowerCase().startsWith(`${low} (`))) continue;
      out.push({ name, rate: Number.isFinite(rates[name]) ? rates[name] : 80, note: 'Organisme ajouté dans les paramètres' });
    }
    return out;
  }

  function permsFlags(user) {
    return Object.fromEntries(P.MODULE_KEYS.map((k) => [k, P.can(user, k, 'lecture')]));
  }

  /* ------------------------------------------------------------------ */
  /* Santé & formulaires publics                                         */
  /* ------------------------------------------------------------------ */

  /* Format de page exact pour l'imprimante de tickets (Epson TM-T20II : papier 80 ou 58 mm, coupe auto) */
  router.get('/print/page.css', (req, res) => {
    const w = req.query.w === '58' ? 58 : 80;
    const hgt = Math.min(2000, Math.max(40, Math.ceil(Number(req.query.h) || 200)));
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    // Les « margin boxes » vides désactivent l’en-tête et le pied de page ajoutés par Chrome (date, titre, adresse).
    res.send(`@page { size: ${w}mm ${hgt}mm; margin: 0; @top-left{content:''} @top-center{content:''} @top-right{content:''} @bottom-left{content:''} @bottom-center{content:''} @bottom-right{content:''} }\n`);
  });
  router.get('/health', (req, res) => res.json({ ok: true, database: req.svc.db.kind }));

  // Formulaires du site public : pas de session, mais limitation de débit et validation stricte.
  const publicForm = (handler) =>
    wrap(async (req, res) => {
      if (!sameOrigin(req)) return { status: 403, error: 'Requête refusée (origine non autorisée).' };
      if (!publicLimiter(req.ip || '')) return { status: 429, error: 'Trop de demandes. Réessayez plus tard.' };
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (body.website) return res.status(201).json({ ok: true }); // pot de miel anti-robots
      const out = await handler(body, req.ip || '');
      res.status(201);
      return { ok: true, id: out.id };
    });

  // Mêmes adresses que l'ancien site : les formulaires publics continuent de fonctionner sans modification.
  router.post('/appointments', publicForm((body, ip) => services.clinic.publicAppointmentRequest(body, ip)));
  router.post('/quotes', publicForm((body, ip) => services.clinic.publicQuoteRequest(body, ip)));

  // Toutes les autres routes : en-tête applicatif + même origine obligatoires pour toute action.
  router.use(guard);

  /* ------------------------------------------------------------------ */
  /* Authentification                                                    */
  /* ------------------------------------------------------------------ */

  router.post(
    '/auth/login',
    wrap(async (req, res) => {
      const { email, password } = req.body || {};
      const out = await req.svc.auth.login({ email, password, ...meta(req) });
      if (out.status !== 200) {
        // Seuls les échecs comptent : un poste partagé n'est jamais bloqué pour un bon mot de passe.
        if (!loginLimiter(req.ip || '')) return { status: 429, error: 'Trop de tentatives incorrectes depuis ce poste. Patientez quelques minutes.' };
        return { status: out.status, error: out.error };
      }
      const policy = await req.svc.auth.getPolicy();
      setCookie(req, res, out.token, policy.sessionHours * 3600);
      return { stage: out.stage, user: out.user };
    }),
  );

  router.get(
    '/auth/me',
    loadSession,
    wrap(async (req) => {
      const { auth, clinic } = req.svc;
      const policy = await auth.getPolicy();
      const user = auth.publicUser(req.auth.user);
      const clinicInfo = await clinic.getClinic();
      return {
        stage: req.auth.session.stage,
        user,
        supervisor: P.isSupervisor(req.auth.user),
        access: permsFlags(req.auth.user),
        mfaRequired: auth.mfaRequired(req.auth.user, policy),
        session: { id: req.auth.session.id, createdAt: req.auth.session.createdAt, idleMinutes: policy.idleMinutes },
        clinic: { name: clinicInfo.name },
      };
    }),
  );

  router.post(
    '/auth/logout',
    loadSession,
    wrap(async (req, res) => {
      await req.svc.auth.logout(req.auth);
      clearCookie(req, res);
      return { ok: true };
    }),
  );

  router.post(
    '/auth/password',
    loadSession,
    wrap(async (req) => {
      if (!['password', 'active'].includes(req.auth.session.stage)) return { status: 403, error: 'Étape non autorisée.' };
      const { current, next } = req.body || {};
      return req.svc.auth.changePassword(req.auth, { current, next }, meta(req));
    }),
  );

  router.post(
    '/auth/mfa/setup',
    loadSession,
    wrap(async (req) => {
      if (!['mfa_setup', 'active'].includes(req.auth.session.stage)) return { status: 403, error: 'Étape non autorisée.' };
      if (req.auth.user.mfa_enabled) return { status: 400, error: 'Double vérification déjà active.' };
      return req.svc.auth.startMfaSetup(req.auth);
    }),
  );

  router.post(
    '/auth/mfa/confirm',
    loadSession,
    wrap(async (req) => {
      if (!['mfa_setup', 'active'].includes(req.auth.session.stage)) return { status: 403, error: 'Étape non autorisée.' };
      const out = await req.svc.auth.confirmMfaSetup(req.auth, (req.body || {}).code, meta(req));
      return out.status === 200 ? { stage: out.stage, user: out.user, recoveryCodes: out.recoveryCodes } : out;
    }),
  );

  router.post(
    '/auth/mfa/verify',
    loadSession,
    wrap(async (req, res) => {
      if (req.auth.session.stage !== 'mfa') return { status: 403, error: 'Étape non autorisée.' };
      const out = await req.svc.auth.verifyMfa(req.auth, req.body || {}, meta(req));
      if (out.restart) clearCookie(req, res);
      return out.status === 200 ? { stage: out.stage, user: out.user } : out;
    }),
  );

  router.post(
    '/auth/mfa/disable',
    loadSession,
    requireActive,
    wrap(async (req) => {
      const out = await req.svc.auth.disableOwnMfa(req.auth, (req.body || {}).password, meta(req));
      return out.status === 200 ? { ok: true } : out;
    }),
  );

  router.get(
    '/auth/sessions',
    loadSession,
    requireActive,
    wrap(async (req) => ({ sessions: await req.svc.auth.listOwnSessions(req.auth) })),
  );

  router.delete(
    '/auth/sessions/:id',
    loadSession,
    requireActive,
    wrap(async (req) => {
      const own = await req.svc.auth.listOwnSessions(req.auth);
      if (!own.some((s) => s.id === req.params.id)) return { status: 404, error: 'Session introuvable.' };
      await req.svc.auth.revokeSessionById(req.params.id, req.ctx.actor, 'Fermée par l’utilisateur');
      return { ok: true };
    }),
  );

  /* ------------------------------------------------------------------ */
  /* Espace clinique                                                     */
  /* ------------------------------------------------------------------ */

  const clinic = express.Router();
  clinic.use(loadSession, requireActive);
  // Facturation journalière des séjours : recalculée au plus une fois par minute, à la première requête venue.
  clinic.use(async (req, res, next) => {
    try {
      await req.svc.clinic.accrueHospitalizations();
    } catch (err) {
      if (!options.quiet) console.error('[hospitalisation] facturation journalière :', err.message);
    }
    next();
  });
  const C = (req) => req.svc.clinic;

  clinic.get(
    '/meta',
    wrap(async (req) => {
      const [info, practitioners, tariffs] = await Promise.all([
        C(req).getClinic(),
        C(req).practitioners(),
        P.can(req.auth.user, 'caisse') || P.can(req.auth.user, 'parametres') ? C(req).listTariffs({ all: true }) : [],
      ]);
      return {
        clinic: info,
        services: info.services,
        practitioners,
        tariffs,
        paymentMethods: P.PAYMENT_METHODS,
        insurerCatalog: insurerCatalog(info),
        expenseCategories: P.EXPENSE_CATEGORIES,
        modules: P.MODULES,
        appointmentStatuses: APPOINTMENT_STATUSES,
      };
    }),
  );

  // Hospitalisation
  clinic.get('/hospitalizations', need('hospitalisation'), wrap(async (req) => {
    const out = await C(req).listHospitalizations(req.ctx, req.query);
    if (!P.can(req.auth.user, 'finances')) {
      delete out.stats.accrued; // totaux de recettes : réservés à la Finance
      delete out.stats.dailyTotal;
    }
    return out;
  }));
  clinic.get('/hospitalizations/:id', need('hospitalisation'), wrap(async (req) => C(req).getHospitalization(req.ctx, req.params.id)));
  clinic.post('/hospitalizations', need('hospitalisation', 'ecriture'), wrap(async (req, res) => {
    const out = await C(req).admitPatient(req.ctx, req.body || {});
    res.status(201);
    return out;
  }));
  clinic.patch('/hospitalizations/:id', need('hospitalisation', 'ecriture'), wrap(async (req) => C(req).updateHospitalization(req.ctx, req.params.id, req.body || {})));
  clinic.post('/hospitalizations/:id/discharge', need('hospitalisation', 'ecriture'), wrap(async (req) => C(req).dischargePatient(req.ctx, req.params.id, req.body || {})));
  clinic.post('/hospitalizations/:id/cancel', need('hospitalisation', 'ecriture'), wrap(async (req) => C(req).cancelHospitalization(req.ctx, req.params.id, (req.body || {}).reason)));

  clinic.get('/dashboard', wrap(async (req) => C(req).dashboard(req.ctx, permsFlags(req.auth.user))));
  clinic.get('/search', wrap(async (req) => C(req).search(req.ctx, req.query.q, permsFlags(req.auth.user))));

  // Patients
  clinic.get('/patients', need('patients'), wrap(async (req) => C(req).listPatients(req.ctx, req.query)));
  clinic.post('/patients', need('patients', 'ecriture'), wrap(async (req, res) => {
    const p = await C(req).createPatient(req.ctx, req.body || {});
    res.status(201);
    return p;
  }));
  clinic.get('/patients/:id', need('patients'), wrap(async (req) => C(req).getPatient(req.ctx, req.params.id)));
  clinic.patch('/patients/:id', need('patients', 'ecriture'), wrap(async (req) => C(req).updatePatient(req.ctx, req.params.id, req.body || {})));
  clinic.get(
    '/patients/:id/dossier',
    need('dossier'),
    wrap(async (req) => C(req).getDossier(req.ctx, req.params.id, { canBilling: P.can(req.auth.user, 'caisse') })),
  );
  clinic.put('/patients/:id/medical', need('dossier', 'ecriture'), wrap(async (req) => C(req).updateMedical(req.ctx, req.params.id, req.body || {})));

  // Agenda & salle d'attente
  clinic.get('/board', need('agenda'), wrap(async (req) => C(req).board(req.ctx, req.query.date)));
  clinic.get('/appointments', need('agenda'), wrap(async (req) => ({ items: await C(req).listAppointments(req.ctx, req.query) })));
  clinic.post('/appointments', need('agenda', 'ecriture'), wrap(async (req, res) => {
    const a = await C(req).createAppointment(req.ctx, req.body || {});
    res.status(201);
    return a;
  }));
  clinic.patch('/appointments/:id', need('agenda', 'ecriture'), wrap(async (req) => C(req).updateAppointment(req.ctx, req.params.id, req.body || {})));
  clinic.post(
    '/appointments/:id/status',
    need('agenda', 'ecriture'),
    wrap(async (req) => C(req).setAppointmentStatus(req.ctx, req.params.id, (req.body || {}).status, (req.body || {}).reason)),
  );

  // Consultations, ordonnances, examens
  clinic.post('/encounters', need('dossier', 'ecriture'), wrap(async (req, res) => {
    const e = await C(req).createEncounter(req.ctx, req.body || {});
    res.status(201);
    return e;
  }));
  clinic.get('/encounters/:id', need('dossier'), wrap(async (req) => C(req).getEncounter(req.ctx, req.params.id)));
  clinic.patch('/encounters/:id', need('dossier', 'ecriture'), wrap(async (req) => C(req).updateEncounter(req.ctx, req.params.id, req.body || {})));
  clinic.post('/encounters/:id/validate', need('dossier', 'ecriture'), wrap(async (req) => C(req).validateEncounter(req.ctx, req.params.id)));
  clinic.post('/encounters/:id/addendum', need('dossier', 'ecriture'), wrap(async (req) => C(req).addAddendum(req.ctx, req.params.id, (req.body || {}).text)));
  clinic.delete('/encounters/:id', need('dossier', 'ecriture'), wrap(async (req) => C(req).deleteDraftEncounter(req.ctx, req.params.id)));
  clinic.post('/prescriptions', need('dossier', 'ecriture'), wrap(async (req, res) => {
    const r = await C(req).createPrescription(req.ctx, req.body || {});
    res.status(201);
    return r;
  }));
  clinic.get('/prescriptions/:id', need('dossier'), wrap(async (req) => C(req).getPrescription(req.ctx, req.params.id)));
  clinic.get('/exams', need('dossier'), wrap(async (req) => ({ items: await C(req).listExams(req.ctx, req.query) })));
  clinic.post('/exams', need('dossier', 'ecriture'), wrap(async (req, res) => {
    const x = await C(req).createExam(req.ctx, req.body || {});
    res.status(201);
    return x;
  }));
  clinic.patch('/exams/:id', need('dossier', 'ecriture'), wrap(async (req) => C(req).updateExam(req.ctx, req.params.id, req.body || {})));

  // Caisse
  clinic.get('/invoices', need('caisse'), wrap(async (req) => ({ items: await C(req).listInvoices(req.ctx, req.query) })));
  clinic.post('/invoices', need('caisse', 'ecriture'), wrap(async (req, res) => {
    const i = await C(req).createInvoice(req.ctx, req.body || {});
    res.status(201);
    return i;
  }));
  clinic.get('/invoices/:id', need('caisse'), wrap(async (req) => C(req).getInvoice(req.ctx, req.params.id)));
  clinic.post('/invoices/:id/payments', need('caisse', 'ecriture'), wrap(async (req) => C(req).addPayment(req.ctx, req.params.id, req.body || {})));
  clinic.post('/invoices/:id/cancel', need('caisse', 'ecriture'), wrap(async (req) => C(req).cancelInvoice(req.ctx, req.params.id, (req.body || {}).reason)));
  clinic.get('/cash/close', need('caisse'), wrap(async (req) => C(req).dailyClose(req.ctx, req.query)));

  // Finances
  clinic.get('/expenses', need('finances'), wrap(async (req) => ({ items: await C(req).listExpenses(req.ctx, req.query) })));
  clinic.post('/expenses', need('finances', 'ecriture'), wrap(async (req, res) => {
    const e = await C(req).createExpense(req.ctx, req.body || {});
    res.status(201);
    return e;
  }));
  clinic.post('/expenses/:id/cancel', need('finances', 'ecriture'), wrap(async (req) => C(req).cancelExpense(req.ctx, req.params.id)));
  clinic.get('/finances/summary', need('finances'), wrap(async (req) => C(req).financeSummary(req.ctx, req.query)));
  clinic.get('/finances/board', need('finances'), wrap(async (req) => C(req).financeBoard(req.ctx, req.query)));
  clinic.get('/finances/report', need('finances'), wrap(async (req) => C(req).financeReport(req.ctx, req.query)));
  clinic.get(
    '/finances/report.xlsx',
    need('finances'),
    wrap(async (req, res) => {
      const { buildFinanceWorkbook, reportFileName } = require('./finance-report-xlsx');
      const report = await C(req).financeReport(req.ctx, req.query, { details: true });
      const file = buildFinanceWorkbook(report, report.clinic);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${reportFileName(report.period)}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(file);
    }),
  );
  clinic.get(
    '/finances/export.csv',
    need('finances'),
    wrap(async (req, res) => {
      const month = String(req.query.month || '').replace(/[^0-9-]/g, '').slice(0, 7);
      const csv = await C(req).exportCsv(req.ctx, { month });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="pms-sokhna-compta-${month || 'mois'}.csv"`);
      res.status(200).send(csv);
    }),
  );

  // Demandes du site
  clinic.get('/requests', need('demandes'), wrap(async (req) => C(req).listRequests(req.ctx, { includeArchived: req.query.all === '1' })));
  clinic.patch('/requests/:id', need('demandes', 'ecriture'), wrap(async (req) => C(req).updateRequest(req.ctx, req.params.id, req.body || {})));

  // Paramètres
  clinic.get('/tariffs', need('parametres'), wrap(async (req) => ({ items: await C(req).listTariffs({ all: true }) })));
  clinic.post('/tariffs', need('parametres', 'ecriture'), wrap(async (req) => C(req).saveTariff(req.ctx, null, req.body || {})));
  clinic.patch('/tariffs/:id', need('parametres', 'ecriture'), wrap(async (req) => C(req).saveTariff(req.ctx, req.params.id, req.body || {})));
  clinic.put('/settings/clinic', need('parametres', 'ecriture'), wrap(async (req) => C(req).updateClinic(req.ctx, req.body || {})));

  /* Suppression protégée (code du superviseur) et corbeille */
  const T = (req) => req.svc.trash;
  clinic.get('/trash', need('suppression'), wrap(async (req) => ({ items: await T(req).list(), kinds: T(req).KINDS, periodKinds: Object.fromEntries(Object.entries(T(req).PERIOD_KINDS).map(([k, v]) => [k, v.label])) })));
  clinic.post('/delete', need('suppression', 'ecriture'), wrap(async (req) => T(req).deleteOne(req.ctx, req.body || {})));
  clinic.post('/delete/many', need('suppression', 'ecriture'), wrap(async (req) => T(req).deleteMany(req.ctx, req.body || {})));
  clinic.post('/trash/restore-many', need('suppression', 'ecriture'), wrap(async (req) => T(req).restoreMany(req.ctx, (req.body || {}).ids, (req.body || {}).code)));
  clinic.post('/trash/purge-many', need('suppression', 'ecriture'), wrap(async (req) => T(req).purgeMany(req.ctx, (req.body || {}).ids, (req.body || {}).code)));
  clinic.post('/delete/period/preview', need('suppression', 'ecriture'), wrap(async (req) => T(req).previewPeriod(req.ctx, req.body || {})));
  clinic.post('/delete/period', need('suppression', 'ecriture'), wrap(async (req) => T(req).deletePeriod(req.ctx, req.body || {})));
  clinic.post('/trash/:id/restore', need('suppression', 'ecriture'), wrap(async (req) => T(req).restore(req.ctx, req.params.id, (req.body || {}).code)));
  clinic.post('/trash/:id/purge', need('suppression', 'ecriture'), wrap(async (req) => T(req).purge(req.ctx, req.params.id, (req.body || {}).code)));

  router.use('/clinic', clinic);

  /* ------------------------------------------------------------------ */
  /* Supervision (superviseur uniquement)                                */
  /* ------------------------------------------------------------------ */

  const sup = express.Router();
  sup.use(loadSession, requireActive, supervisor);
  const A = (req) => req.svc.auth;

  sup.get('/overview', wrap(async (req) => {
    const overview = await A(req).securityOverview();
    const integrity = await verifyChain(req.svc.db);
    const recent = await req.svc.db.query(
      `SELECT seq, at, user_name, action, summary FROM audit_log WHERE action LIKE 'acces.%' OR action LIKE 'securite.%'
        ORDER BY seq DESC LIMIT 8`,
    );
    return { ...overview, integrity, recent, database: req.svc.db.kind };
  }));
  sup.get('/meta', wrap(async (req) => ({
    modules: P.MODULES,
    roles: Object.entries(P.ROLE_PRESETS).map(([key, r]) => ({ key, ...r })),
    services: await C(req).services(),
    levels: P.LEVEL_NAMES,
  })));
  sup.get('/users', wrap(async (req) => ({ items: await A(req).listUsers() })));
  sup.post('/users', wrap(async (req, res) => {
    const out = await A(req).createUser(req.ctx.actor, req.body || {}, await C(req).services(), req.ctx.ip);
    if (out.status !== 201) return out;
    res.status(201);
    return { user: out.user, temporaryPassword: out.temporaryPassword };
  }));
  sup.get('/users/:id', wrap(async (req) => {
    const user = await A(req).getUser(req.params.id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    const activity = await req.svc.db.query(
      `SELECT seq, at, action, summary, ip FROM audit_log WHERE user_id = $1 ORDER BY seq DESC LIMIT 40`,
      [req.params.id],
    );
    const sessions = (await A(req).listSessions()).filter((s) => s.userId === req.params.id);
    const logins = await req.svc.db.query(
      `SELECT at, success, reason, ip FROM login_events WHERE user_id = $1 ORDER BY at DESC LIMIT 15`,
      [req.params.id],
    );
    return { user, activity, sessions, logins };
  }));
  sup.patch('/users/:id', wrap(async (req) => {
    const out = await A(req).updateUser(req.ctx.actor, req.params.id, req.body || {}, await C(req).services(), req.ctx.ip);
    return out.status === 200 ? { user: out.user } : out;
  }));
  sup.post('/users/:id/suspend', wrap(async (req) => {
    const out = await A(req).setUserStatus(req.ctx.actor, req.params.id, 'suspendu', (req.body || {}).reason, req.ctx.ip, req.auth.session.id);
    return out.status === 200 ? { user: out.user } : out;
  }));
  sup.post('/users/:id/activate', wrap(async (req) => {
    const out = await A(req).setUserStatus(req.ctx.actor, req.params.id, 'actif', '', req.ctx.ip, req.auth.session.id);
    return out.status === 200 ? { user: out.user } : out;
  }));
  sup.post('/users/:id/unlock', wrap(async (req) => {
    const out = await A(req).unlockUser(req.ctx.actor, req.params.id, req.ctx.ip);
    return out.status === 200 ? { user: out.user } : out;
  }));
  sup.post('/users/:id/reset-password', wrap(async (req) => {
    if (req.params.id === req.auth.user.id) return { status: 400, error: 'Changez votre propre mot de passe depuis « Mon compte ».' };
    const out = await A(req).resetUserPassword(req.ctx.actor, req.params.id, req.ctx.ip);
    return out.status === 200 ? { user: out.user, temporaryPassword: out.temporaryPassword } : out;
  }));
  sup.post('/users/:id/reset-mfa', wrap(async (req) => {
    if (req.params.id === req.auth.user.id) return { status: 400, error: 'Un autre superviseur doit réinitialiser votre double vérification.' };
    const out = await A(req).resetUserMfa(req.ctx.actor, req.params.id, req.ctx.ip);
    return out.status === 200 ? { user: out.user } : out;
  }));
  sup.post('/users/:id/revoke-sessions', wrap(async (req) => {
    const user = await A(req).getUser(req.params.id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    const except = req.params.id === req.auth.user.id ? req.auth.session.id : null;
    const closed = await A(req).revokeUserSessions(req.params.id, req.ctx.actor, 'Fermée par le superviseur', except);
    await require('./audit').appendAudit(req.svc.db, {
      actor: req.ctx.actor,
      action: 'acces.sessions_fermees',
      entity: 'user',
      entityId: req.params.id,
      summary: `${closed} session(s) de ${user.name} fermée(s) à distance`,
      ip: req.ctx.ip,
    });
    return { closed };
  }));
  sup.get('/sessions', wrap(async (req) => ({
    items: await A(req).listSessions({ includeEnded: req.query.ended === '1' }),
    currentId: req.auth.session.id,
  })));
  sup.delete('/sessions/:id', wrap(async (req) => {
    if (req.params.id === req.auth.session.id) return { status: 400, error: 'Utilisez « Se déconnecter » pour votre propre session.' };
    const out = await A(req).revokeSession(req.ctx.actor, req.params.id, req.ctx.ip);
    return out.status === 200 ? { ok: true } : out;
  }));
  sup.post('/sessions/revoke-all', wrap(async (req) => {
    const out = await A(req).revokeAllSessions(req.ctx.actor, req.auth.session.id, req.ctx.ip);
    return { closed: out.closed };
  }));
  sup.get('/logins', wrap(async (req) => ({
    items: await A(req).listLoginEvents({ limit: req.query.limit, failuresOnly: req.query.failures === '1' }),
  })));

  async function queryAudit(req, { limit = 100 } = {}) {
    const params = [];
    const cond = [];
    const add = (sql, value) => {
      params.push(value);
      cond.push(sql.replace('?', `$${params.length}`));
    };
    if (req.query.user) add('user_id = ?', String(req.query.user));
    if (req.query.action) add('action LIKE ?', `${String(req.query.action).replace(/[%_]/g, '')}%`);
    if (req.query.entity && req.query.entityId) {
      add('entity = ?', String(req.query.entity));
      add('entity_id = ?', String(req.query.entityId));
    }
    if (req.query.patient) {
      params.push(String(req.query.patient));
      cond.push(`((entity = 'patient' AND entity_id = $${params.length}) OR meta->>'patientId' = $${params.length})`);
    }
    if (req.query.q) add('lower(summary) LIKE ?', `%${String(req.query.q).toLowerCase().replace(/[%_]/g, '')}%`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '')) add('at >= ?::date', req.query.from);
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '')) add(`at < (?::date + interval '1 day')`, req.query.to);
    const before = Number(req.query.before);
    if (Number.isFinite(before) && before > 0) add('seq < ?', before);
    params.push(limit);
    return req.svc.db.query(
      `SELECT seq, at, user_id, user_name, user_role, action, entity, entity_id, summary, ip
         FROM audit_log ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY seq DESC LIMIT $${params.length}`,
      params,
    );
  }

  sup.get('/audit', wrap(async (req) => {
    const rows = await queryAudit(req, { limit: Math.min(200, Math.max(10, Number(req.query.limit) || 80)) });
    return { items: rows.map((r) => ({ ...r, seq: Number(r.seq) })) };
  }));
  sup.get('/audit/verify', wrap(async (req) => verifyChain(req.svc.db)));
  sup.get('/audit/export.csv', wrap(async (req, res) => {
    const rows = await queryAudit(req, { limit: 20000 });
    const cell = (v) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = [['N°', 'Date', 'Utilisateur', 'Rôle', 'Action', 'Objet', 'Détail', 'Adresse IP']].concat(
      rows.map((r) => [r.seq, new Date(r.at).toISOString(), r.user_name, r.user_role, r.action, `${r.entity} ${r.entity_id}`.trim(), r.summary, r.ip]),
    );
    await require('./audit').appendAudit(req.svc.db, {
      actor: req.ctx.actor,
      action: 'supervision.export_journal',
      summary: `Export du journal d’audit (${rows.length} lignes)`,
      ip: req.ctx.ip,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pms-sokhna-journal-audit.csv"');
    res.status(200).send(`﻿${lines.map((l) => l.map(cell).join(';')).join('\r\n')}`);
  }));
  sup.get('/policy', wrap(async (req) => A(req).getPolicy()));
  sup.put('/policy', wrap(async (req) => A(req).updatePolicy(req.ctx.actor, req.body || {}, req.ctx.ip)));
  /* État de la base et exports lisibles (Excel) — superviseur uniquement */
  const DB_TABLES = {
    patients: { label: 'Patients', cols: 'code, last_name, first_name, sex, birth_date, phone, phone2, email, address, profession, insurer, insurance_number, coverage_rate, archived, created_at, created_by' },
    appointments: { label: 'Rendez-vous', cols: 'id, date, time, name, phone, service, status, source, reason, arrived_at, finished_at, created_at, created_by' },
    invoices: { label: 'Factures', cols: 'number, date, patient_name, subtotal, discount, insurer, insurance_rate, insurance_amount, total, paid, status, cancelled_reason, created_at, created_by' },
    payments: { label: 'Paiements', cols: "(SELECT number FROM invoices i WHERE i.id = invoice_id) AS facture, amount, method, reference, at, by_name, cancelled" },
    expenses: { label: 'Dépenses', cols: 'date, category, label, amount, method, supplier, created_at, created_by, cancelled_at' },
    hospitalizations: { label: 'Hospitalisations', cols: 'number, patient_name, service, room, reason, admitted_on, planned_end, discharged_on, daily_rate, billed_days, insurer, insurance_rate, status, created_at, created_by' },
    site_requests: { label: 'Demandes du site', cols: 'kind, name, phone, email, status, created_at, handled_by, handled_at' },
    encounters: { label: 'Consultations (contenu chiffré)', cols: 'id, service, status, created_at, created_by, validated_at' },
    exams: { label: 'Examens (contenu chiffré)', cols: 'category, label, service, urgent, status, requested_at, result_at' },
    trash: { label: 'Corbeille', cols: 'kind, label, summary, reason, item_count, deleted_at, deleted_by_name, restored_at, restored_by_name' },
    audit_log: { label: 'Journal d’audit', cols: 'seq, at, user_name, user_role, action, summary, ip' },
  };
  sup.get('/database', wrap(async (req) => {
    const db = req.svc.db;
    const tables = [];
    for (const [name, def] of Object.entries(DB_TABLES)) tables.push({ name, label: def.label, count: (await db.query(`SELECT count(*)::int AS n FROM ${name}`))[0].n });
    const last = await db.query(`SELECT max(at) AS at FROM audit_log WHERE action = 'supervision.sauvegarde'`);
    const where = db.kind === 'postgres' ? 'Base PostgreSQL en ligne (Neon) — sauvegardes automatiques chez l’hébergeur' : db.kind === 'pglite' ? 'Base PostgreSQL sur cet ordinateur (dossier data/pgdata)' : 'Mémoire temporaire (démonstration) — effacée à l’arrêt';
    return { kind: db.kind, where, durable: db.kind !== 'memory', tables, lastBackupAt: last[0] && last[0].at ? new Date(last[0].at).toISOString() : null };
  }));
  sup.get('/export/:table.csv', wrap(async (req, res) => {
    const def = DB_TABLES[req.params.table];
    if (!def) return { status: 404, error: 'Table inconnue.' };
    const rows = await req.svc.db.query(`SELECT ${def.cols} FROM ${req.params.table} ORDER BY 1`);
    const cell = (v) => {
      if (v === null || v === undefined) return '';
      const raw = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
      const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
      return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const head = rows[0] ? Object.keys(rows[0]) : def.cols.split(',').map((c) => c.trim().split(' ').pop());
    const lines = [head.map(cell).join(';'), ...rows.map((r) => head.map((k) => cell(r[k])).join(';'))];
    await require('./audit').appendAudit(req.svc.db, { actor: req.ctx.actor, action: 'supervision.export_table', summary: `Export Excel : ${def.label} (${rows.length} lignes)`, ip: req.ctx.ip });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="pms-sokhna-${req.params.table}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.status(200).send(`\ufeff${lines.join('\r\n')}`);
  }));
  sup.get('/backup', wrap(async (req, res) => {
    const data = await C(req).backup(req.ctx);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="pms-sokhna-sauvegarde-${new Date().toISOString().slice(0, 10)}.json"`);
    res.status(200).send(JSON.stringify(data));
  }));

  router.use('/supervision', sup);

  router.use((_req, res) => res.status(404).json({ error: 'Route API introuvable.' }));
  return router;
}

module.exports = { createApiRouter, parseCookies, COOKIE };

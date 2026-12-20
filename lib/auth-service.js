'use strict';

/**
 * Comptes, connexions, sessions et double vérification de l'Espace Clinique.
 * Toutes les sessions sont stockées en base : le superviseur peut les voir et les couper à tout moment.
 */

const crypto = require('node:crypto');
const qrcode = require('qrcode-generator');
const sec = require('./security');
const P = require('./permissions');
const { appendAudit } = require('./audit');

const DEFAULT_POLICY = {
  idleMinutes: 60,
  sessionHours: 12,
  maxFailedAttempts: 5,
  lockMinutes: 15,
  ipFailLimit: 30,
  mfaRoles: [],
};

const PENDING_SESSION_MINUTES = 15;

function describeUserAgent(ua = '') {
  const s = String(ua);
  let browser = 'Navigateur';
  if (/Edg\//.test(s)) browser = 'Edge';
  else if (/OPR\//.test(s)) browser = 'Opera';
  else if (/SamsungBrowser/.test(s)) browser = 'Samsung Internet';
  else if (/Chrome\//.test(s)) browser = 'Chrome';
  else if (/Firefox\//.test(s)) browser = 'Firefox';
  else if (/Safari\//.test(s)) browser = 'Safari';
  let os = 'Appareil inconnu';
  if (/iPhone/.test(s)) os = 'iPhone';
  else if (/iPad/.test(s)) os = 'iPad';
  else if (/Android/.test(s)) os = 'Android';
  else if (/Windows/.test(s)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(s)) os = 'Mac';
  else if (/Linux/.test(s)) os = 'Linux';
  return `${browser} · ${os}`;
}

function toIso(v) {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

function createAuthService({ db, cipher, env = process.env }) {
  let policyCache = null;
  let policyCachedAt = 0;

  async function getPolicy() {
    if (policyCache && Date.now() - policyCachedAt < 15_000) return policyCache;
    const rows = await db.query(`SELECT value FROM settings WHERE key = 'security'`);
    policyCache = { ...DEFAULT_POLICY, ...(rows[0] ? rows[0].value : {}) };
    policyCachedAt = Date.now();
    return policyCache;
  }

  async function updatePolicy(actor, input, ip) {
    const current = await getPolicy();
    const clamp = (v, min, max, d) => {
      const n = Math.round(Number(v));
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
    };
    const mfaRoles = Array.isArray(input.mfaRoles)
      ? [...new Set(input.mfaRoles.filter((r) => P.ROLE_KEYS.includes(r)))]
      : current.mfaRoles;
    const next = {
      idleMinutes: clamp(input.idleMinutes, 5, 480, current.idleMinutes),
      sessionHours: clamp(input.sessionHours, 1, 24, current.sessionHours),
      maxFailedAttempts: clamp(input.maxFailedAttempts, 3, 20, current.maxFailedAttempts),
      lockMinutes: clamp(input.lockMinutes, 1, 1440, current.lockMinutes),
      ipFailLimit: clamp(input.ipFailLimit, 10, 500, current.ipFailLimit),
      mfaRoles,
    };
    await db.query(
      `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('security', $1::jsonb, now(), $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
      [JSON.stringify(next), actor.name],
    );
    policyCache = null;
    await appendAudit(db, {
      actor,
      action: 'securite.politique',
      entity: 'settings',
      entityId: 'security',
      summary: 'Politique de sécurité modifiée',
      meta: next,
      ip,
    });
    return next;
  }

  function mfaRequired(user, policy) {
    return (policy.mfaRoles || []).includes(user.role);
  }

  function computeStage(user, policy, mfaVerified) {
    if (user.mfa_enabled && !mfaVerified) return 'mfa';
    if (user.must_change_password) return 'password';
    if (mfaRequired(user, policy) && !user.mfa_enabled) return 'mfa_setup';
    return 'active';
  }

  function publicUser(u, extra = {}) {
    if (!u) return null;
    const preset = P.ROLE_PRESETS[u.role];
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      title: u.title,
      phone: u.phone,
      role: u.role,
      roleLabel: preset ? preset.label : u.role,
      isPractitioner: Boolean(u.is_practitioner),
      color: u.color || '',
      status: u.status,
      permissions: P.normalizePermissions(u.permissions, u.role),
      services: Array.isArray(u.services) ? u.services : ['*'],
      mfaEnabled: Boolean(u.mfa_enabled),
      mustChangePassword: Boolean(u.must_change_password),
      hasPassword: Boolean(u.password_hash),
      lastLoginAt: toIso(u.last_login_at),
      lastLoginIp: u.last_login_ip || '',
      lockedUntil: u.locked_until && new Date(u.locked_until) > new Date() ? toIso(u.locked_until) : null,
      failedAttempts: u.failed_attempts || 0,
      suspendedAt: toIso(u.suspended_at),
      suspendedBy: u.suspended_by || '',
      suspendedReason: u.suspended_reason || '',
      createdAt: toIso(u.created_at),
      passwordChangedAt: toIso(u.password_changed_at),
      ...extra,
    };
  }

  async function findUserByEmail(email) {
    const rows = await db.query('SELECT * FROM users WHERE email = $1', [sec.normalizeEmail(email)]);
    return rows[0] || null;
  }

  async function findUserById(id) {
    const rows = await db.query('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] || null;
  }

  async function logLogin({ email, userId = null, success, reason, ip, ua }) {
    await db.query(
      `INSERT INTO login_events (email, user_id, success, reason, ip, user_agent) VALUES ($1,$2,$3,$4,$5,$6)`,
      [String(email || '').slice(0, 160), userId, success, reason, ip || '', String(ua || '').slice(0, 300)],
    );
  }

  /* ---------------------------------------------------------------- */
  /* Mots de passe fixes (FIXED_PASSWORDS / SUPERVISOR_PASSWORD)         */
  /* Réappliqués à chaque démarrage : ils fonctionnent toujours, en     */
  /* local comme en ligne, sans changement imposé à la connexion.       */
  /* ---------------------------------------------------------------- */

  function parseFixedPasswords() {
    const out = new Map();
    for (const part of String(env.FIXED_PASSWORDS || '').split(/[;\n]/)) {
      const i = part.indexOf('=');
      if (i < 1) continue;
      const email = sec.normalizeEmail(part.slice(0, i));
      const password = part.slice(i + 1).trim();
      if (email && password) out.set(email, password);
    }
    const supPwd = String(env.SUPERVISOR_PASSWORD || '').trim();
    if (supPwd) out.set(sec.normalizeEmail(env.SUPERVISOR_EMAIL || 'superviseur@pms.com'), supPwd);
    return out;
  }

  async function syncFixedPasswords() {
    const fixed = parseFixedPasswords();
    if (!fixed.size) return { applied: 0 };
    // Le superviseur se connecte par mot de passe seul : on retire la double vérification obligatoire.
    const rows = await db.query(`SELECT value FROM settings WHERE key = 'security'`);
    if (rows[0] && Array.isArray(rows[0].value.mfaRoles) && rows[0].value.mfaRoles.includes('superviseur')) {
      const value = { ...rows[0].value, mfaRoles: rows[0].value.mfaRoles.filter((r) => r !== 'superviseur') };
      await db.query(`UPDATE settings SET value = $1::jsonb, updated_at = now() WHERE key = 'security'`, [JSON.stringify(value)]);
      policyCache = null;
    }
    let applied = 0;
    for (const [email, password] of fixed) {
      const u = (await db.query('SELECT id, role, password_hash, must_change_password, status, mfa_enabled FROM users WHERE email = $1', [email]))[0];
      if (!u) continue;
      const same = u.password_hash && (await sec.verifyPasswordAsync(password, u.password_hash));
      const dropMfa = u.role === 'superviseur' && u.mfa_enabled;
      if (same && !u.must_change_password && u.status !== 'en_attente' && !dropMfa) continue;
      await db.query(
        `UPDATE users SET password_hash = $2, must_change_password = false, password_changed_at = now(),
           status = CASE WHEN status = 'en_attente' THEN 'actif' ELSE status END,
           failed_attempts = 0, locked_until = NULL,
           mfa_enabled = CASE WHEN $3 THEN false ELSE mfa_enabled END,
           mfa_secret_enc = CASE WHEN $3 THEN NULL ELSE mfa_secret_enc END,
           mfa_pending_enc = CASE WHEN $3 THEN NULL ELSE mfa_pending_enc END,
           updated_at = now()
         WHERE id = $1`,
        [u.id, same ? u.password_hash : await sec.hashPasswordAsync(password), dropMfa],
      );
      if (!same) await db.query(`UPDATE sessions SET revoked_at = now(), revoked_reason = 'Mot de passe fixe réappliqué' WHERE user_id = $1 AND revoked_at IS NULL`, [u.id]);
      applied += 1;
    }
    if (applied) {
      await appendAudit(db, { actor: { id: null, name: 'Système', role: 'systeme' }, action: 'securite.mots_de_passe_fixes', entity: 'users', summary: `${applied} mot(s) de passe fixe(s) appliqué(s) au démarrage` });
    }
    return { applied };
  }

  /* ---------------------------------------------------------------- */
  /* Amorçage : superviseur + équipe officielle                        */
  /* ---------------------------------------------------------------- */

  async function bootstrapUsers() {
    const count = await db.query('SELECT count(*)::int AS n FROM users');
    if (count[0].n > 0) return { created: false };

    const supervisorEmail = sec.normalizeEmail(env.SUPERVISOR_EMAIL || 'superviseur@pms.com');
    const supervisorPassword = String(env.SUPERVISOR_PASSWORD || env.SUPERVISOR_INITIAL_PASSWORD || '').trim();
    const legacySecret = String(env.TEAM_KEYS_SECRET || env.ADMIN_PASSWORD || '').trim();

    await db.tx(async (q) => {
      await q(
        `INSERT INTO users (id, email, name, title, role, is_practitioner, color, status, permissions, services,
          password_hash, must_change_password, created_by)
         VALUES ($1,$2,$3,$4,'superviseur',false,'#0e2a4a',$5,$6::jsonb,'["*"]'::jsonb,$7,true,'Installation')`,
        [
          sec.newId('usr'),
          supervisorEmail,
          env.SUPERVISOR_NAME || 'Superviseur PMS',
          'Supervision des accès',
          supervisorPassword ? 'actif' : 'en_attente',
          JSON.stringify(P.ROLE_PRESETS.superviseur.permissions),
          supervisorPassword ? await sec.hashPasswordAsync(supervisorPassword) : null,
        ],
      );
      for (const member of P.TEAM_DIRECTORY) {
        const preset = P.ROLE_PRESETS[member.role];
        const initial = legacySecret ? sec.deriveLegacyMemberKey(legacySecret, member) : '';
        await q(
          `INSERT INTO users (id, email, name, title, role, is_practitioner, color, status, permissions, services,
            password_hash, must_change_password, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,true,'Installation')`,
          [
            sec.newId('usr'),
            member.email,
            member.name,
            member.title,
            member.role,
            preset.practitioner,
            member.color,
            initial ? 'actif' : 'en_attente',
            JSON.stringify(preset.permissions),
            JSON.stringify(member.services),
            initial ? await sec.hashPasswordAsync(initial) : null,
          ],
        );
      }
    });
    await appendAudit(db, {
      actor: { name: 'Installation', role: 'systeme' },
      action: 'systeme.installation',
      summary: `Espace clinique initialisé : superviseur ${supervisorEmail} + ${P.TEAM_DIRECTORY.length} membres de l’équipe`,
    });
    return { created: true };
  }

  /* ---------------------------------------------------------------- */
  /* Sessions                                                          */
  /* ---------------------------------------------------------------- */

  async function createSession(user, stage, mfaVerified, { ip, ua }) {
    const policy = await getPolicy();
    const token = sec.randomToken(32);
    const minutes = stage === 'active' ? policy.sessionHours * 60 : PENDING_SESSION_MINUTES;
    const id = sec.newId('ses');
    await db.query(
      `INSERT INTO sessions (id, token_hash, user_id, stage, mfa_verified, ip, user_agent, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7, now() + ($8 || ' minutes')::interval)`,
      [id, sec.sha256(token), user.id, stage, mfaVerified, ip || '', String(ua || '').slice(0, 300), String(minutes)],
    );
    return { token, id };
  }

  async function setSessionStage(sessionId, stage, mfaVerified) {
    const policy = await getPolicy();
    const minutes = stage === 'active' ? policy.sessionHours * 60 : PENDING_SESSION_MINUTES;
    await db.query(
      `UPDATE sessions SET stage = $2, mfa_verified = $3, last_seen_at = now(),
         expires_at = CASE WHEN $2 = 'active' THEN now() + ($4 || ' minutes')::interval ELSE expires_at END
       WHERE id = $1`,
      [sessionId, stage, mfaVerified, String(minutes)],
    );
  }

  /** Résout un jeton de session. Renvoie { session, user } ou null. */
  async function authenticate(token) {
    if (!token || typeof token !== 'string' || token.length > 100) return null;
    const rows = await db.query(
      `SELECT s.id AS s_id, s.stage AS s_stage, s.mfa_verified AS s_mfa_verified, s.created_at AS s_created_at,
              s.last_seen_at AS s_last_seen_at, s.expires_at AS s_expires_at, s.ip AS s_ip, s.mfa_failures AS s_mfa_failures,
              u.*
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
      [sec.sha256(token)],
    );
    const row = rows[0];
    if (!row) return null;
    const policy = await getPolicy();
    const session = {
      id: row.s_id,
      stage: row.s_stage,
      mfaVerified: row.s_mfa_verified,
      createdAt: toIso(row.s_created_at),
      lastSeenAt: toIso(row.s_last_seen_at),
      expiresAt: toIso(row.s_expires_at),
      mfaFailures: row.s_mfa_failures,
    };
    if (row.status !== 'actif') {
      await revokeSessionById(session.id, null, 'Compte suspendu');
      return null;
    }
    const idleMs = Date.now() - new Date(row.s_last_seen_at).getTime();
    if (session.stage === 'active' && idleMs > policy.idleMinutes * 60_000) {
      await revokeSessionById(session.id, null, 'Inactivité');
      return { expired: true };
    }
    if (idleMs > 60_000) {
      await db.query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [session.id]);
    }
    return { session, user: row };
  }

  async function revokeSessionById(id, actor, reason) {
    await db.query(
      `UPDATE sessions SET revoked_at = now(), revoked_by = $2, revoked_reason = $3 WHERE id = $1 AND revoked_at IS NULL`,
      [id, actor ? actor.name : null, reason || ''],
    );
  }

  /* ---------------------------------------------------------------- */
  /* Connexion                                                         */
  /* ---------------------------------------------------------------- */

  /** Forme « souple » d'un identifiant : sans accents, minuscules, sans espaces ; « superviseur » → superviseur@pms.com. */
  function looseEmail(value) {
    let v = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
    if (v && !v.includes('@')) v += `@${String(env.TEAM_EMAIL_DOMAIN || 'pms.com').toLowerCase()}`;
    return v;
  }
  /** Mot de passe fixe comparé sans tenir compte des majuscules, accents, espaces ni du point final. */
  const loosePassword = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '').replace(/\.+$/, '');
  function fixedPasswordMatches(email, password) {
    const fixed = parseFixedPasswords().get(email);
    if (!fixed || !password) return false;
    const a = Buffer.from(loosePassword(password));
    const b = Buffer.from(loosePassword(fixed));
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  }

  /** Code de suppression = mot de passe d'un superviseur actif. 5 erreurs en 15 min bloquent l'utilisateur 15 min. */
  const codeFailures = new Map();
  async function checkSupervisorCode(userId, code) {
    const now = Date.now();
    const f = (codeFailures.get(userId) || []).filter((t) => now - t < 15 * 60_000);
    if (f.length >= 5) return 'bloque';
    const typed = String(code || '');
    let ok = false;
    if (typed) {
      const sups = await db.query(`SELECT email, password_hash FROM users WHERE role = 'superviseur' AND status = 'actif'`);
      ok = sups.some((u) => sec.verifyPassword(typed, u.password_hash) || sec.verifyPassword(typed.trim(), u.password_hash) || fixedPasswordMatches(u.email, typed));
    }
    if (ok) codeFailures.delete(userId);
    else codeFailures.set(userId, [...f, now]);
    return ok;
  }

  async function login({ email, password, ip, ua }) {
    const policy = await getPolicy();
    const cleanEmail = looseEmail(email);
    if (!sec.isValidEmail(cleanEmail) || !password) {
      return { status: 400, error: 'Saisissez votre e-mail et votre mot de passe.' };
    }

    const user = await findUserByEmail(cleanEmail);
    const typed = String(password);
    const passwordOk =
      sec.verifyPassword(typed, user ? user.password_hash : null) ||
      (typed.trim() !== typed && sec.verifyPassword(typed.trim(), user ? user.password_hash : null)) ||
      (user ? fixedPasswordMatches(cleanEmail, typed) : false);
    // Un mot de passe correct ouvre toujours la session : les blocages ne freinent que les mauvais essais.
    if (user && passwordOk) return finishLogin(user, cleanEmail, policy, ip, ua);

    const ipFails = await db.query(
      `SELECT count(*)::int AS n FROM login_events WHERE ip = $1 AND success = false AND at > now() - interval '15 minutes'`,
      [ip || ''],
    );
    if (ipFails[0].n >= policy.ipFailLimit) {
      await logLogin({ email: cleanEmail, success: false, reason: 'ip_bloquee', ip, ua });
      return { status: 429, error: 'Trop de tentatives depuis ce poste. Réessayez dans 15 minutes.' };
    }

    if (!user) {
      await logLogin({ email: cleanEmail, success: false, reason: 'inconnu', ip, ua });
      return { status: 401, error: 'E-mail ou mot de passe incorrect.' };
    }
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      await logLogin({ email: cleanEmail, userId: user.id, success: false, reason: 'verrouille', ip, ua });
      const mins = Math.max(1, Math.ceil((new Date(user.locked_until) - Date.now()) / 60000));
      return { status: 423, error: `Compte verrouillé après plusieurs échecs. Réessayez dans ${mins} min ou contactez le superviseur.` };
    }
    if (!passwordOk) {
      const attempts = (user.failed_attempts || 0) + 1;
      const lock = attempts >= policy.maxFailedAttempts;
      await db.query(
        `UPDATE users SET failed_attempts = $2,
           locked_until = CASE WHEN $3 THEN now() + ($4 || ' minutes')::interval ELSE locked_until END
         WHERE id = $1`,
        [user.id, lock ? 0 : attempts, lock, String(policy.lockMinutes)],
      );
      await logLogin({ email: cleanEmail, userId: user.id, success: false, reason: 'mot_de_passe', ip, ua });
      if (lock) {
        await appendAudit(db, {
          actor: { name: 'Système', role: 'systeme' },
          action: 'securite.verrouillage',
          entity: 'user',
          entityId: user.id,
          summary: `Compte ${user.email} verrouillé ${policy.lockMinutes} min après ${policy.maxFailedAttempts} échecs`,
          ip,
        });
        return { status: 423, error: `Compte verrouillé ${policy.lockMinutes} minutes après ${policy.maxFailedAttempts} tentatives.` };
      }
      const left = policy.maxFailedAttempts - attempts;
      return {
        status: 401,
        error: `E-mail ou mot de passe incorrect.${left <= 2 ? ` Encore ${left} essai${left > 1 ? 's' : ''} avant verrouillage.` : ''}`,
      };
    }
    return finishLogin(user, cleanEmail, policy, ip, ua);
  }

  async function finishLogin(user, cleanEmail, policy, ip, ua) {
    if (user.status === 'suspendu') {
      await logLogin({ email: cleanEmail, userId: user.id, success: false, reason: 'suspendu', ip, ua });
      return { status: 403, error: 'Votre accès est suspendu. Contactez le superviseur.' };
    }
    if (user.status !== 'actif') {
      await logLogin({ email: cleanEmail, userId: user.id, success: false, reason: 'en_attente', ip, ua });
      return { status: 403, error: 'Votre compte n’est pas encore activé. Contactez le superviseur.' };
    }

    await db.query(`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1`, [user.id]);
    const stage = computeStage(user, policy, false);
    const { token } = await createSession(user, stage, false, { ip, ua });
    if (stage === 'active') await markLoginSuccess(user, ip, ua);
    else await logLogin({ email: cleanEmail, userId: user.id, success: true, reason: `etape_${stage}`, ip, ua });
    return { status: 200, token, stage, user: publicUser(user) };
  }

  async function markLoginSuccess(user, ip, ua) {
    await db.query(`UPDATE users SET last_login_at = now(), last_login_ip = $2 WHERE id = $1`, [user.id, ip || '']);
    await logLogin({ email: user.email, userId: user.id, success: true, reason: 'ok', ip, ua });
  }

  async function advance(ctx, { ip, ua }) {
    const policy = await getPolicy();
    const fresh = await findUserById(ctx.user.id);
    const stage = computeStage(fresh, policy, ctx.session.mfaVerified);
    await setSessionStage(ctx.session.id, stage, ctx.session.mfaVerified);
    if (stage === 'active') await markLoginSuccess(fresh, ip, ua);
    return { stage, user: publicUser(fresh) };
  }

  async function changePassword(ctx, { current, next }, meta) {
    const user = ctx.user;
    if (ctx.session.stage === 'active' && !sec.verifyPassword(current, user.password_hash)) {
      return { status: 400, error: 'Mot de passe actuel incorrect.' };
    }
    const weak = sec.checkPasswordStrength(next, { email: user.email, name: user.name });
    if (weak) return { status: 400, error: weak };
    if (sec.verifyPassword(next, user.password_hash)) {
      return { status: 400, error: 'Choisissez un mot de passe différent de l’actuel.' };
    }
    await db.query(
      `UPDATE users SET password_hash = $2, must_change_password = false, password_changed_at = now(), updated_at = now()
       WHERE id = $1`,
      [user.id, sec.hashPassword(next)],
    );
    // Les autres sessions de ce compte sont fermées.
    await db.query(
      `UPDATE sessions SET revoked_at = now(), revoked_reason = 'Mot de passe changé' WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL`,
      [user.id, ctx.session.id],
    );
    await appendAudit(db, {
      actor: actorOf(user),
      action: 'compte.mot_de_passe',
      entity: 'user',
      entityId: user.id,
      summary: 'Mot de passe personnel modifié',
      ip: meta.ip,
    });
    if (ctx.session.stage === 'active') return { status: 200, stage: 'active', user: publicUser(await findUserById(user.id)) };
    return { status: 200, ...(await advance(ctx, meta)) };
  }

  async function startMfaSetup(ctx) {
    const secret = sec.generateTotpSecret();
    await db.query('UPDATE users SET mfa_pending_enc = $2 WHERE id = $1', [ctx.user.id, cipher.encrypt(secret)]);
    const uri = sec.buildOtpauthUri(secret, ctx.user.email);
    const qr = qrcode(0, 'M');
    qr.addData(uri);
    qr.make();
    return {
      secret: secret.replace(/(.{4})/g, '$1 ').trim(),
      uri,
      qrSvg: qr.createSvgTag({ cellSize: 5, margin: 3, scalable: true }),
    };
  }

  async function confirmMfaSetup(ctx, code, meta) {
    const fresh = await findUserById(ctx.user.id);
    const secret = fresh.mfa_pending_enc ? cipher.decrypt(fresh.mfa_pending_enc) : null;
    const step = secret ? sec.verifyTotp(secret, code) : null;
    if (!step) return { status: 400, error: 'Code incorrect. Vérifiez l’heure de votre téléphone et réessayez.' };
    const codes = sec.generateRecoveryCodes(8);
    await db.query(
      `UPDATE users SET mfa_enabled = true, mfa_secret_enc = $2, mfa_pending_enc = NULL, mfa_last_step = $3,
         recovery_codes = $4::jsonb, updated_at = now() WHERE id = $1`,
      [fresh.id, cipher.encrypt(secret), step, JSON.stringify(codes.map(sec.hashRecoveryCode))],
    );
    await appendAudit(db, {
      actor: actorOf(fresh),
      action: 'compte.double_verification',
      entity: 'user',
      entityId: fresh.id,
      summary: 'Double vérification activée',
      ip: meta.ip,
    });
    ctx.session.mfaVerified = true;
    await db.query('UPDATE sessions SET mfa_verified = true WHERE id = $1', [ctx.session.id]);
    const result = ctx.session.stage === 'active' ? { stage: 'active', user: publicUser(await findUserById(fresh.id)) } : await advance(ctx, meta);
    return { status: 200, recoveryCodes: codes, ...result };
  }

  async function verifyMfa(ctx, { code, recoveryCode }, meta) {
    const user = await findUserById(ctx.user.id);
    if (!user.mfa_enabled) return { status: 400, error: 'Double vérification non configurée.' };
    let ok = false;
    let usedRecovery = false;
    if (recoveryCode) {
      const hash = sec.hashRecoveryCode(recoveryCode);
      const list = Array.isArray(user.recovery_codes) ? user.recovery_codes : [];
      if (list.includes(hash)) {
        ok = true;
        usedRecovery = true;
        await db.query('UPDATE users SET recovery_codes = $2::jsonb WHERE id = $1', [
          user.id,
          JSON.stringify(list.filter((h) => h !== hash)),
        ]);
      }
    } else {
      const secret = cipher.decrypt(user.mfa_secret_enc);
      const step = sec.verifyTotp(secret, code, { lastStep: user.mfa_last_step });
      if (step) {
        ok = true;
        await db.query('UPDATE users SET mfa_last_step = $2 WHERE id = $1', [user.id, step]);
      }
    }
    if (!ok) {
      const failures = (ctx.session.mfaFailures || 0) + 1;
      await db.query('UPDATE sessions SET mfa_failures = $2 WHERE id = $1', [ctx.session.id, failures]);
      await logLogin({ email: user.email, userId: user.id, success: false, reason: 'mfa_echec', ip: meta.ip, ua: meta.ua });
      if (failures >= 5) {
        await revokeSessionById(ctx.session.id, null, 'Trop d’échecs de double vérification');
        return { status: 401, error: 'Trop de codes incorrects. Reconnectez-vous.', restart: true };
      }
      return { status: 400, error: 'Code incorrect.' };
    }
    ctx.session.mfaVerified = true;
    await db.query('UPDATE sessions SET mfa_verified = true WHERE id = $1', [ctx.session.id]);
    if (usedRecovery) {
      await appendAudit(db, {
        actor: actorOf(user),
        action: 'compte.code_secours',
        entity: 'user',
        entityId: user.id,
        summary: 'Connexion avec un code de secours',
        ip: meta.ip,
      });
    }
    return { status: 200, ...(await advance(ctx, meta)) };
  }

  async function disableOwnMfa(ctx, password, meta) {
    const policy = await getPolicy();
    if (mfaRequired(ctx.user, policy)) return { status: 400, error: 'La double vérification est obligatoire pour votre rôle.' };
    if (!sec.verifyPassword(password, ctx.user.password_hash)) return { status: 400, error: 'Mot de passe incorrect.' };
    await db.query(
      `UPDATE users SET mfa_enabled = false, mfa_secret_enc = NULL, mfa_pending_enc = NULL, recovery_codes = '[]'::jsonb WHERE id = $1`,
      [ctx.user.id],
    );
    await appendAudit(db, {
      actor: actorOf(ctx.user),
      action: 'compte.double_verification',
      entity: 'user',
      entityId: ctx.user.id,
      summary: 'Double vérification désactivée par l’utilisateur',
      ip: meta.ip,
    });
    return { status: 200 };
  }

  async function logout(ctx) {
    await revokeSessionById(ctx.session.id, actorOf(ctx.user), 'Déconnexion');
  }

  function actorOf(user) {
    return { id: user.id, name: user.name, role: user.role };
  }

  async function listOwnSessions(ctx) {
    const rows = await db.query(
      `SELECT id, ip, user_agent, created_at, last_seen_at FROM sessions
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() AND stage = 'active'
        ORDER BY last_seen_at DESC`,
      [ctx.user.id],
    );
    return rows.map((r) => ({
      id: r.id,
      device: describeUserAgent(r.user_agent),
      ip: r.ip,
      createdAt: toIso(r.created_at),
      lastSeenAt: toIso(r.last_seen_at),
      current: r.id === ctx.session.id,
    }));
  }

  /* ---------------------------------------------------------------- */
  /* Supervision                                                       */
  /* ---------------------------------------------------------------- */

  async function activeSupervisorCount(excludeId = null) {
    const rows = await db.query(
      `SELECT count(*)::int AS n FROM users WHERE role = 'superviseur' AND status = 'actif' AND ($1::text IS NULL OR id <> $1)`,
      [excludeId],
    );
    return rows[0].n;
  }

  async function listUsers() {
    const rows = await db.query(
      `SELECT u.*, (SELECT count(*)::int FROM sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL
                     AND s.expires_at > now() AND s.stage = 'active') AS active_sessions,
              (SELECT max(s.last_seen_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen_at
         FROM users u ORDER BY (u.role = 'superviseur') DESC, u.status, u.name`,
    );
    return rows.map((u) => publicUser(u, { activeSessions: u.active_sessions, lastSeenAt: toIso(u.last_seen_at) }));
  }

  async function getUser(id) {
    const u = await findUserById(id);
    return u ? publicUser(u) : null;
  }

  function sanitizeUserInput(input, knownServices) {
    const role = P.ROLE_KEYS.includes(input.role) ? input.role : null;
    const out = {};
    if (input.name !== undefined) out.name = String(input.name || '').trim().slice(0, 120);
    if (input.title !== undefined) out.title = String(input.title || '').trim().slice(0, 160);
    if (input.phone !== undefined) out.phone = String(input.phone || '').trim().slice(0, 40);
    if (input.email !== undefined) out.email = sec.normalizeEmail(input.email);
    if (role) out.role = role;
    if (input.isPractitioner !== undefined) out.is_practitioner = Boolean(input.isPractitioner);
    if (input.color !== undefined) out.color = /^#[0-9a-fA-F]{6}$/.test(input.color || '') ? input.color : '';
    if (input.services !== undefined) out.services = P.normalizeServices(input.services, knownServices);
    if (input.permissions !== undefined) out.permissions = input.permissions;
    return out;
  }

  async function createUser(actor, input, knownServices, ip) {
    const data = sanitizeUserInput(input, knownServices);
    if (!data.name) return { status: 400, error: 'Le nom est obligatoire.' };
    if (!data.email || !sec.isValidEmail(data.email)) return { status: 400, error: 'Adresse e-mail invalide.' };
    if (!data.role) return { status: 400, error: 'Choisissez un profil d’accès.' };
    if (await findUserByEmail(data.email)) return { status: 409, error: 'Un compte existe déjà avec cet e-mail.' };
    const preset = P.ROLE_PRESETS[data.role];
    const permissions = P.normalizePermissions(data.permissions || preset.permissions, data.role);
    const temporaryPassword = sec.generateTemporaryPassword();
    const id = sec.newId('usr');
    await db.query(
      `INSERT INTO users (id, email, name, title, phone, role, is_practitioner, color, status, permissions, services,
         password_hash, must_change_password, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'actif',$9::jsonb,$10::jsonb,$11,true,$12)`,
      [
        id,
        data.email,
        data.name,
        data.title || '',
        data.phone || '',
        data.role,
        data.is_practitioner ?? preset.practitioner,
        data.color || '',
        JSON.stringify(permissions),
        JSON.stringify(data.services || ['*']),
        sec.hashPassword(temporaryPassword),
        actor.name,
      ],
    );
    await appendAudit(db, {
      actor,
      action: 'acces.compte_cree',
      entity: 'user',
      entityId: id,
      summary: `Compte créé : ${data.name} (${data.email}) — profil ${preset.label}`,
      meta: { permissions, services: data.services || ['*'] },
      ip,
    });
    return { status: 201, user: await getUser(id), temporaryPassword };
  }

  async function updateUser(actor, id, input, knownServices, ip) {
    const user = await findUserById(id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    const data = sanitizeUserInput(input, knownServices);
    if (data.email && data.email !== user.email) {
      if (!sec.isValidEmail(data.email)) return { status: 400, error: 'Adresse e-mail invalide.' };
      const other = await findUserByEmail(data.email);
      if (other && other.id !== id) return { status: 409, error: 'Cet e-mail est déjà utilisé.' };
    }
    const nextRole = data.role || user.role;
    if (user.role === 'superviseur' && nextRole !== 'superviseur' && (await activeSupervisorCount(id)) === 0) {
      return { status: 400, error: 'Il doit toujours rester au moins un superviseur actif.' };
    }
    const permissions = P.normalizePermissions(
      data.permissions !== undefined ? data.permissions : data.role && data.role !== user.role ? P.ROLE_PRESETS[nextRole].permissions : user.permissions,
      nextRole,
    );
    const merged = {
      email: data.email || user.email,
      name: data.name || user.name,
      title: data.title ?? user.title,
      phone: data.phone ?? user.phone,
      role: nextRole,
      is_practitioner: data.is_practitioner ?? user.is_practitioner,
      color: data.color ?? user.color,
      services: nextRole === 'superviseur' ? ['*'] : data.services || user.services,
      permissions,
    };
    await db.query(
      `UPDATE users SET email=$2, name=$3, title=$4, phone=$5, role=$6, is_practitioner=$7, color=$8,
         services=$9::jsonb, permissions=$10::jsonb, updated_at=now() WHERE id=$1`,
      [
        id,
        merged.email,
        merged.name,
        merged.title,
        merged.phone,
        merged.role,
        merged.is_practitioner,
        merged.color,
        JSON.stringify(merged.services),
        JSON.stringify(merged.permissions),
      ],
    );
    const changes = [];
    if (merged.role !== user.role) changes.push(`profil ${P.ROLE_PRESETS[user.role]?.label || user.role} → ${P.ROLE_PRESETS[merged.role].label}`);
    if (JSON.stringify(merged.permissions) !== JSON.stringify(P.normalizePermissions(user.permissions, user.role))) changes.push('droits par module');
    if (JSON.stringify(merged.services) !== JSON.stringify(user.services)) changes.push(`services : ${merged.services.includes('*') ? 'tous' : merged.services.join(', ')}`);
    if (merged.email !== user.email) changes.push(`e-mail ${user.email} → ${merged.email}`);
    await appendAudit(db, {
      actor,
      action: 'acces.compte_modifie',
      entity: 'user',
      entityId: id,
      summary: `Compte ${merged.name} modifié${changes.length ? ` (${changes.join(' ; ')})` : ''}`,
      meta: { permissions: merged.permissions, services: merged.services, role: merged.role },
      ip,
    });
    return { status: 200, user: await getUser(id) };
  }

  async function revokeUserSessions(userId, actor, reason, exceptSessionId = null) {
    const rows = await db.query(
      `UPDATE sessions SET revoked_at = now(), revoked_by = $2, revoked_reason = $3
        WHERE user_id = $1 AND revoked_at IS NULL AND ($4::text IS NULL OR id <> $4) RETURNING id`,
      [userId, actor ? actor.name : null, reason, exceptSessionId],
    );
    return rows.length;
  }

  async function setUserStatus(actor, id, status, reason, ip, currentSessionId) {
    const user = await findUserById(id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    if (status === 'suspendu') {
      if (id === actor.id) return { status: 400, error: 'Vous ne pouvez pas suspendre votre propre compte.' };
      if (user.role === 'superviseur' && (await activeSupervisorCount(id)) === 0) {
        return { status: 400, error: 'Impossible de suspendre le dernier superviseur actif.' };
      }
      await db.query(
        `UPDATE users SET status='suspendu', suspended_at=now(), suspended_by=$2, suspended_reason=$3, updated_at=now() WHERE id=$1`,
        [id, actor.name, String(reason || '').slice(0, 300)],
      );
      const closed = await revokeUserSessions(id, actor, 'Compte suspendu');
      await appendAudit(db, {
        actor,
        action: 'acces.compte_suspendu',
        entity: 'user',
        entityId: id,
        summary: `Accès suspendu : ${user.name}${reason ? ` — motif : ${reason}` : ''} (${closed} session(s) fermée(s))`,
        ip,
      });
    } else {
      if (!user.password_hash) return { status: 400, error: 'Générez d’abord un mot de passe temporaire pour ce compte.' };
      await db.query(
        `UPDATE users SET status='actif', suspended_at=NULL, suspended_by=NULL, suspended_reason=NULL,
           failed_attempts=0, locked_until=NULL, updated_at=now() WHERE id=$1`,
        [id],
      );
      await appendAudit(db, {
        actor,
        action: 'acces.compte_active',
        entity: 'user',
        entityId: id,
        summary: `Accès réactivé : ${user.name}`,
        ip,
      });
    }
    void currentSessionId;
    return { status: 200, user: await getUser(id) };
  }

  async function unlockUser(actor, id, ip) {
    const user = await findUserById(id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [id]);
    await appendAudit(db, { actor, action: 'acces.deverrouillage', entity: 'user', entityId: id, summary: `Compte déverrouillé : ${user.name}`, ip });
    return { status: 200, user: await getUser(id) };
  }

  async function resetUserPassword(actor, id, ip) {
    const user = await findUserById(id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    const temporaryPassword = sec.generateTemporaryPassword();
    await db.query(
      `UPDATE users SET password_hash=$2, must_change_password=true, failed_attempts=0, locked_until=NULL,
         status = CASE WHEN status = 'en_attente' THEN 'actif' ELSE status END, updated_at=now() WHERE id=$1`,
      [id, sec.hashPassword(temporaryPassword)],
    );
    const closed = await revokeUserSessions(id, actor, 'Mot de passe réinitialisé');
    await appendAudit(db, {
      actor,
      action: 'acces.mot_de_passe_reinitialise',
      entity: 'user',
      entityId: id,
      summary: `Mot de passe temporaire généré pour ${user.name} (${closed} session(s) fermée(s))`,
      ip,
    });
    return { status: 200, temporaryPassword, user: await getUser(id) };
  }

  async function resetUserMfa(actor, id, ip) {
    const user = await findUserById(id);
    if (!user) return { status: 404, error: 'Compte introuvable.' };
    await db.query(
      `UPDATE users SET mfa_enabled=false, mfa_secret_enc=NULL, mfa_pending_enc=NULL, mfa_last_step=NULL,
         recovery_codes='[]'::jsonb, updated_at=now() WHERE id=$1`,
      [id],
    );
    const closed = await revokeUserSessions(id, actor, 'Double vérification réinitialisée');
    await appendAudit(db, {
      actor,
      action: 'acces.double_verification_reinitialisee',
      entity: 'user',
      entityId: id,
      summary: `Double vérification réinitialisée pour ${user.name} (${closed} session(s) fermée(s))`,
      ip,
    });
    return { status: 200, user: await getUser(id) };
  }

  async function listSessions({ includeEnded = false } = {}) {
    const rows = await db.query(
      `SELECT s.id, s.user_id, s.stage, s.ip, s.user_agent, s.created_at, s.last_seen_at, s.expires_at,
              s.revoked_at, s.revoked_by, s.revoked_reason, u.name, u.email, u.role
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE ${includeEnded ? `s.created_at > now() - interval '7 days'` : `s.revoked_at IS NULL AND s.expires_at > now()`}
        ORDER BY s.last_seen_at DESC LIMIT 300`,
    );
    const policy = await getPolicy();
    return rows.map((r) => {
      const idleMs = Date.now() - new Date(r.last_seen_at).getTime();
      return {
        id: r.id,
        userId: r.user_id,
        userName: r.name,
        userEmail: r.email,
        role: r.role,
        roleLabel: P.ROLE_PRESETS[r.role]?.label || r.role,
        stage: r.stage,
        device: describeUserAgent(r.user_agent),
        ip: r.ip,
        createdAt: toIso(r.created_at),
        lastSeenAt: toIso(r.last_seen_at),
        expiresAt: toIso(r.expires_at),
        revokedAt: toIso(r.revoked_at),
        revokedBy: r.revoked_by || '',
        revokedReason: r.revoked_reason || '',
        idle: idleMs > 10 * 60_000,
        active: !r.revoked_at && new Date(r.expires_at) > new Date() && idleMs <= policy.idleMinutes * 60_000,
      };
    });
  }

  async function revokeSession(actor, id, ip) {
    const rows = await db.query(
      `SELECT s.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.revoked_at IS NULL`,
      [id],
    );
    if (!rows[0]) return { status: 404, error: 'Session introuvable ou déjà fermée.' };
    await revokeSessionById(id, actor, 'Fermée par le superviseur');
    await appendAudit(db, {
      actor,
      action: 'acces.session_fermee',
      entity: 'session',
      entityId: id,
      summary: `Session de ${rows[0].name} fermée à distance`,
      ip,
    });
    return { status: 200 };
  }

  async function revokeAllSessions(actor, exceptSessionId, ip) {
    const rows = await db.query(
      `UPDATE sessions SET revoked_at = now(), revoked_by = $1, revoked_reason = 'Déconnexion générale'
        WHERE revoked_at IS NULL AND id <> $2 RETURNING id`,
      [actor.name, exceptSessionId],
    );
    await appendAudit(db, {
      actor,
      action: 'acces.deconnexion_generale',
      summary: `Déconnexion générale : ${rows.length} session(s) fermée(s)`,
      ip,
    });
    return { status: 200, closed: rows.length };
  }

  async function listLoginEvents({ limit = 200, failuresOnly = false } = {}) {
    const rows = await db.query(
      `SELECT l.id, l.at, l.email, l.user_id, l.success, l.reason, l.ip, l.user_agent, u.name
         FROM login_events l LEFT JOIN users u ON u.id = l.user_id
        ${failuresOnly ? 'WHERE l.success = false' : ''}
        ORDER BY l.at DESC LIMIT $1`,
      [Math.min(1000, Math.max(1, Number(limit) || 200))],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      at: toIso(r.at),
      email: r.email,
      name: r.name || '',
      success: r.success,
      reason: r.reason,
      ip: r.ip,
      device: describeUserAgent(r.user_agent),
    }));
  }

  async function securityOverview() {
    const policy = await getPolicy();
    const [users, sessions, fails, locked, noMfa] = await Promise.all([
      db.query(`SELECT status, count(*)::int AS n FROM users GROUP BY status`),
      db.query(`SELECT count(*)::int AS n, count(DISTINCT user_id)::int AS u FROM sessions
                 WHERE revoked_at IS NULL AND expires_at > now() AND stage = 'active'
                   AND last_seen_at > now() - ($1 || ' minutes')::interval`, [String(policy.idleMinutes)]),
      db.query(`SELECT count(*)::int AS n FROM login_events WHERE success = false AND at > now() - interval '24 hours'`),
      db.query(`SELECT id, name, email, locked_until FROM users WHERE locked_until > now()`),
      db.query(`SELECT id, name, email, role FROM users WHERE status = 'actif' AND mfa_enabled = false`),
    ]);
    const byStatus = Object.fromEntries(users.map((r) => [r.status, r.n]));
    const pending = await db.query(`SELECT id, name, email FROM users WHERE status = 'en_attente' ORDER BY name`);
    const mustChange = await db.query(`SELECT count(*)::int AS n FROM users WHERE status = 'actif' AND must_change_password`);
    return {
      policy,
      users: {
        actif: byStatus.actif || 0,
        suspendu: byStatus.suspendu || 0,
        en_attente: byStatus.en_attente || 0,
      },
      activeSessions: sessions[0].n,
      connectedUsers: sessions[0].u,
      failedLogins24h: fails[0].n,
      locked: locked.map((r) => ({ id: r.id, name: r.name, email: r.email, lockedUntil: toIso(r.locked_until) })),
      withoutMfa: noMfa.filter((r) => mfaRequired(r, policy)).map((r) => ({ id: r.id, name: r.name, email: r.email })),
      pending,
      mustChangePassword: mustChange[0].n,
    };
  }

  return {
    checkSupervisorCode,
    getPolicy,
    updatePolicy,
    publicUser,
    actorOf,
    bootstrapUsers,
    syncFixedPasswords,
    login,
    authenticate,
    changePassword,
    startMfaSetup,
    confirmMfaSetup,
    verifyMfa,
    disableOwnMfa,
    logout,
    listOwnSessions,
    revokeSessionById,
    listUsers,
    getUser,
    createUser,
    updateUser,
    setUserStatus,
    unlockUser,
    resetUserPassword,
    resetUserMfa,
    revokeUserSessions,
    listSessions,
    revokeSession,
    revokeAllSessions,
    listLoginEvents,
    securityOverview,
    mfaRequired,
    findUserById,
  };
}

module.exports = { createAuthService, describeUserAgent, DEFAULT_POLICY };

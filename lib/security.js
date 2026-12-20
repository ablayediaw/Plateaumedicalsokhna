'use strict';

/**
 * Primitives de sécurité de l'Espace Clinique PMS SOKHNA.
 *  - Mots de passe : scrypt (sel unique par compte), comparaison à temps constant.
 *  - Jetons de session : 256 bits aléatoires, seul leur empreinte SHA-256 est stockée.
 *  - Données médicales : chiffrement AES-256-GCM (authentifié) avant écriture en base.
 *  - Double vérification : TOTP RFC 6238 (Google Authenticator, Authy…) + codes de secours.
 */

const crypto = require('crypto');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const MIN_PASSWORD_LENGTH = 10;

/* ------------------------------------------------------------------ */
/* Identifiants & jetons                                               */
/* ------------------------------------------------------------------ */

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString('base64url')}`;
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/* ------------------------------------------------------------------ */
/* Mots de passe                                                       */
/* ------------------------------------------------------------------ */

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

// Empreinte factice utilisée quand le compte n'existe pas : le temps de réponse reste identique.
const DUMMY_HASH = hashPassword(randomToken(16));

function scryptAsync(password, salt, len, opts) {
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key))));
}

async function hashPasswordAsync(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(String(password), salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function verifyPasswordAsync(password, stored) {
  const value = typeof stored === 'string' && stored.startsWith('scrypt$') ? stored : DUMMY_HASH;
  const parts = value.split('$');
  if (parts.length !== 6) return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  let derived;
  try {
    derived = await scryptAsync(String(password ?? ''), Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  } catch {
    return false;
  }
  const ok = derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  return ok && value === stored;
}

function verifyPassword(password, stored) {
  const value = typeof stored === 'string' && stored.startsWith('scrypt$') ? stored : DUMMY_HASH;
  const parts = value.split('$');
  if (parts.length !== 6) return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  let derived;
  try {
    derived = crypto.scryptSync(String(password ?? ''), Buffer.from(saltB64, 'base64'), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
  } catch {
    return false;
  }
  const ok = derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  return ok && value === stored;
}

function checkPasswordStrength(password, { email = '', name = '' } = {}) {
  const pwd = String(password ?? '');
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    return `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`;
  }
  if (pwd.length > 200) return 'Le mot de passe est trop long.';
  if (!/[A-Za-zÀ-ÿ]/.test(pwd) || !/[0-9]/.test(pwd)) {
    return 'Le mot de passe doit mélanger des lettres et des chiffres.';
  }
  const lower = pwd.toLowerCase();
  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) {
    return 'Le mot de passe ne doit pas contenir votre adresse e-mail.';
  }
  const parts = String(name)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4);
  if (parts.some((w) => lower.normalize('NFD').replace(/[̀-ͯ]/g, '').includes(w))) {
    return 'Le mot de passe ne doit pas contenir votre nom.';
  }
  if (/^(.)\1+$/.test(pwd) || /(azerty|qwerty|123456|motdepasse|password|sokhna)/i.test(pwd)) {
    return 'Ce mot de passe est trop facile à deviner.';
  }
  return null;
}

const READABLE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

function generateTemporaryPassword() {
  // Ex. « Pms-k7Qm-4Xa9-tR2e » : lisible, 3 groupes aléatoires (~ 71 bits).
  const pick = (n) => {
    const bytes = crypto.randomBytes(n);
    let out = '';
    for (let i = 0; i < n; i++) out += READABLE_ALPHABET[bytes[i] % READABLE_ALPHABET.length];
    return out;
  };
  let pwd;
  do {
    pwd = `Pms-${pick(4)}-${pick(4)}-${pick(4)}`;
  } while (!/[0-9]/.test(pwd));
  return pwd;
}

/* ------------------------------------------------------------------ */
/* Chiffrement des données médicales                                   */
/* ------------------------------------------------------------------ */

function parseEncryptionKey(raw) {
  if (!raw) return null;
  const value = String(raw).trim();
  let buf = null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) buf = Buffer.from(value, 'hex');
  else {
    try {
      buf = Buffer.from(value, 'base64');
    } catch {
      buf = null;
    }
  }
  if (!buf || buf.length !== 32) return null;
  return buf;
}

function createCipher(rawKey) {
  const key = parseEncryptionKey(rawKey);
  return {
    ready: Boolean(key),
    encrypt(value) {
      if (!key) throw new Error('DATA_ENCRYPTION_KEY manquante ou invalide.');
      if (value === null || value === undefined) return null;
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
      const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
    },
    decrypt(payload, fallback = null) {
      if (!payload) return fallback;
      if (!key) throw new Error('DATA_ENCRYPTION_KEY manquante ou invalide.');
      const parts = String(payload).split(':');
      if (parts.length !== 4 || parts[0] !== 'v1') return fallback;
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1], 'base64'));
      decipher.setAuthTag(Buffer.from(parts[2], 'base64'));
      const pt = Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64')), decipher.final()]);
      return JSON.parse(pt.toString('utf8'));
    },
  };
}

/* ------------------------------------------------------------------ */
/* TOTP (RFC 6238) & codes de secours                                  */
/* ------------------------------------------------------------------ */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function totpAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

function currentTotpStep(now = Date.now()) {
  return Math.floor(now / 1000 / 30);
}

/**
 * Vérifie un code TOTP avec une tolérance de ±1 période (30 s).
 * Retourne le pas utilisé (pour empêcher la réutilisation) ou null.
 */
function verifyTotp(secret, code, { lastStep = null, now = Date.now() } = {}) {
  const clean = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean) || !secret) return null;
  const step = currentTotpStep(now);
  for (const delta of [0, -1, 1]) {
    const candidate = step + delta;
    if (lastStep !== null && candidate <= Number(lastStep)) continue;
    if (safeEqual(totpAt(secret, candidate), clean)) return candidate;
  }
  return null;
}

function buildOtpauthUri(secret, accountName, issuer = 'PMS SOKHNA') {
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

function generateRecoveryCodes(count = 8) {
  const codes = [];
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j++) raw += alphabet[bytes[j] & 31];
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

function normalizeRecoveryCode(code) {
  return String(code ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashRecoveryCode(code) {
  return sha256(`pms-recovery:${normalizeRecoveryCode(code)}`);
}

/* ------------------------------------------------------------------ */
/* Compatibilité : clés personnelles de la fiche ACCES-EQUIPE.txt       */
/* ------------------------------------------------------------------ */

const ACCESS_KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function buildMemberKeyPrefix(member) {
  const ascii = String(member.name || member.email || 'PMS')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split('@')[0]
    .replace(/[^a-zA-Z\s.-]/g, ' ');
  const tokens = ascii
    .split(/[\s.-]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => !['dr', 'm', 'mr', 'mme', 'mlle'].includes(t.toLowerCase()));
  if (tokens.length === 0) return 'PMS';
  const selected = tokens.length <= 2 ? tokens : [tokens[0], tokens[tokens.length - 1]];
  return selected
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('')
    .slice(0, 14);
}

/** Recalcule la clé personnelle déjà distribuée (fiche ACCES-EQUIPE.txt) pour la première connexion. */
function deriveLegacyMemberKey(masterSecret, member) {
  const secret = String(masterSecret || '').trim();
  const email = String(member.email || '').trim().toLowerCase();
  if (!secret || !email) return '';
  const digest = crypto.createHmac('sha256', secret).update(`pms-sokhna-member-key-v1:${email}`).digest();
  let raw = '';
  for (let i = 0; i < 8; i++) raw += ACCESS_KEY_ALPHABET[digest[i] & 31];
  return `${buildMemberKeyPrefix(member)}-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

/* ------------------------------------------------------------------ */
/* Divers                                                              */
/* ------------------------------------------------------------------ */

function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@.+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

function isValidEmail(value) {
  const v = normalizeEmail(value);
  return v.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

module.exports = {
  hashPasswordAsync,
  verifyPasswordAsync,
  MIN_PASSWORD_LENGTH,
  newId,
  randomToken,
  sha256,
  safeEqual,
  hashPassword,
  verifyPassword,
  checkPasswordStrength,
  generateTemporaryPassword,
  createCipher,
  parseEncryptionKey,
  generateTotpSecret,
  totpAt,
  currentTotpStep,
  verifyTotp,
  buildOtpauthUri,
  base32Encode,
  base32Decode,
  generateRecoveryCodes,
  hashRecoveryCode,
  normalizeRecoveryCode,
  deriveLegacyMemberKey,
  normalizeSearch,
  normalizeEmail,
  isValidEmail,
};

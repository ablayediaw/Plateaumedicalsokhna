// Briques de sécurité : mots de passe, chiffrement, double vérification, chemins bloqués.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const sec = require('../lib/security');
const { isBlockedPath } = require('../server');

test('mots de passe : hachage scrypt salé et vérification', () => {
  const h1 = sec.hashPassword('Correct-Horse-42');
  const h2 = sec.hashPassword('Correct-Horse-42');
  assert.match(h1, /^scrypt\$/);
  assert.notEqual(h1, h2, 'sel aléatoire');
  assert.ok(sec.verifyPassword('Correct-Horse-42', h1));
  assert.ok(!sec.verifyPassword('correct-horse-42', h1));
  assert.ok(!sec.verifyPassword('Correct-Horse-42', null));
});

test('mots de passe : règles de robustesse', () => {
  assert.ok(sec.checkPasswordStrength('court1'), 'trop court');
  assert.ok(sec.checkPasswordStrength('abcdefghijkl'), 'sans chiffre');
  assert.ok(sec.checkPasswordStrength('Moussa-2026-Pms', { name: 'Moussa Gaye', email: 'moussa.gaye@pms.com' }), 'contient le nom');
  assert.equal(sec.checkPasswordStrength('Baobab-Rufisque-73'), null);
});

test('chiffrement AES-256-GCM : aller-retour, données illisibles, altération détectée', () => {
  const cipher = sec.createCipher(crypto.randomBytes(32).toString('base64'));
  assert.ok(cipher.ready);
  const enc = cipher.encrypt({ allergies: 'Pénicilline' });
  assert.ok(!enc.includes('Pénicilline'));
  assert.deepEqual(cipher.decrypt(enc), { allergies: 'Pénicilline' });
  const parts = enc.split(':');
  const ct = Buffer.from(parts[3], 'base64');
  ct[0] ^= 1;
  parts[3] = ct.toString('base64');
  assert.throws(() => cipher.decrypt(parts.join(':')));
  const other = sec.createCipher(crypto.randomBytes(32).toString('base64'));
  assert.throws(() => other.decrypt(enc), 'une autre clé ne peut pas lire');
  assert.ok(!sec.createCipher('').ready, 'clé absente refusée');
});

test('double vérification TOTP : code valide, fenêtre, rejeu refusé', () => {
  const secret = sec.generateTotpSecret();
  const step = sec.currentTotpStep();
  const code = sec.totpAt(secret, step);
  assert.match(code, /^\d{6}$/);
  const used = sec.verifyTotp(secret, code);
  assert.ok(used);
  assert.equal(sec.verifyTotp(secret, code, { lastStep: used }), null, 'même code réutilisé');
  assert.equal(sec.verifyTotp(secret, sec.totpAt(secret, step - 10)), null, 'code trop ancien');
  assert.equal(sec.verifyTotp(secret, '000000x'), null);
});

test('codes de secours : 8 codes uniques, hachés', () => {
  const codes = sec.generateRecoveryCodes(8);
  assert.equal(new Set(codes).size, 8);
  assert.equal(sec.hashRecoveryCode(codes[0]), sec.hashRecoveryCode(codes[0].toLowerCase()));
  assert.ok(!sec.hashRecoveryCode(codes[0]).includes(codes[0]));
});

test('fichiers sensibles jamais servis', () => {
  for (const p of ['/.env', '/.env.local', '/ACCES-EQUIPE.txt', '/acces-equipe.txt', '/data/pgdata/base', '/lib/auth-service.js', '/legacy/admin.html',
    '/tests/helpers.js', '/package.json', '/server.js', '/README.md', '/scripts/demo.js', '/node_modules/pg/package.json', '/%2e%2e/etc/passwd']) {
    assert.equal(isBlockedPath(p), true, p);
  }
  for (const p of ['/', '/index.html', '/admin/app.css', '/admin/js/main.js', '/assets/pms/logo.webp', '/robots.txt']) {
    assert.equal(isBlockedPath(p), false, p);
  }
});

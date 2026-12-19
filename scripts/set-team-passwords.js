#!/usr/bin/env node
// Génère un mot de passe « Nom-1234-Abc » pour chaque membre de l'équipe (base locale ou DATABASE_URL),
// impose son changement à la première connexion et écrit la fiche ACCES-EQUIPE.txt (jamais affichée).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { openDatabase } = require('../lib/db');
const sec = require('../lib/security');
const P = require('../lib/permissions');

const ROOT = path.resolve(__dirname, '..');
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '');
const LETTERS = 'abcdefghjkmnpqrstuvwxyz';
function makePassword(name) {
  const words = name.replace(/^(Dr|M\.|Mme)\s+/i, '').split(/\s+/);
  const last = strip(words[words.length - 1]);
  const nom = last.charAt(0).toUpperCase() + last.slice(1).toLowerCase();
  const digits = String(crypto.randomInt(1000, 10000));
  const tail = Array.from({ length: 3 }, (_, i) => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
  return `${nom}-${digits}-${tail.charAt(0).toUpperCase()}${tail.slice(1)}`;
}

// Variante demandée par la direction : NomPrénom + numéro d'ordre (ex. NomPrenom1), sans accents.
function nomPrenom(name, n) {
  const words = name.replace(/^(Dr|M\.|Mme)\s+/i, '').split(/\s+/).map(strip);
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  return `${cap(words[words.length - 1])}${words.slice(0, -1).map(cap).join('')}${n}.`;
}

(async () => {
  const db = await openDatabase({ rootDir: ROOT, env: process.env });
  const lines = [];
  const simple = process.argv.includes('--nom-prenom');
  for (const [i, m] of P.TEAM_DIRECTORY.entries()) {
    const pwd = simple ? nomPrenom(m.name, i + 1) : makePassword(m.name);
    const rows = await db.query(
      `UPDATE users SET password_hash = $2, must_change_password = true, status = CASE WHEN status = 'en_attente' THEN 'actif' ELSE status END,
         failed_attempts = 0, locked_until = NULL, updated_at = now() WHERE email = $1 RETURNING id`,
      [m.email, sec.hashPassword(pwd)],
    );
    if (!rows.length) { console.error(`Compte introuvable : ${m.email}`); continue; }
    await db.query(`UPDATE sessions SET revoked_at = now(), revoked_reason = 'Nouveau mot de passe' WHERE user_id = $1 AND revoked_at IS NULL`, [rows[0].id]);
    lines.push(`${m.name.padEnd(26)} ${m.email.padEnd(32)} ${pwd}`);
  }
  const file = path.join(ROOT, 'ACCES-EQUIPE.txt');
  fs.writeFileSync(file, [
    'ESPACE CLINIQUE — PLATEAU MÉDICAL SOKHNA — ACCÈS DE L’ÉQUIPE',
    `Généré le ${new Date().toLocaleString('fr-FR')} — CONFIDENTIEL, ne pas envoyer par e-mail ou WhatsApp.`,
    'Adresse : /admin  ·  Chaque personne devra choisir son propre mot de passe à la première connexion.',
    '',
    'NOM                        E-MAIL                           MOT DE PASSE PROVISOIRE',
    ...lines,
    '',
    'Superviseur : superviseur@pms.com — mot de passe initial : SUPERVISOR_INITIAL_PASSWORD dans le fichier .env',
    '(double vérification à configurer avec votre téléphone à la première connexion).',
    '',
  ].join('\n'), { mode: 0o600 });
  await db.close();
  console.log(`${lines.length} mots de passe enregistrés dans ACCES-EQUIPE.txt`);
})().catch((e) => { console.error(e.message); process.exit(1); });

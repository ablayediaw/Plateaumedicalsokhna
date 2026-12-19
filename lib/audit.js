'use strict';

/**
 * Journal d'audit chaîné (« infalsifiable ») :
 * chaque entrée contient l'empreinte SHA-256 de la précédente. Toute modification
 * ou suppression a posteriori d'une ligne casse la chaîne et est détectée par verifyChain().
 */

const crypto = require('crypto');

// jsonb réordonne les clés : on sérialise avec des clés triées pour un hachage stable.
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = stable(value[key]);
    return out;
  }
  return value;
}

function canonical(entry) {
  return JSON.stringify(stable([
    entry.at,
    entry.user_id || '',
    entry.user_name || '',
    entry.user_role || '',
    entry.action,
    entry.entity || '',
    entry.entity_id || '',
    entry.summary || '',
    entry.meta || {},
    entry.ip || '',
  ]));
}

function chainHash(prevHash, entry) {
  return crypto.createHash('sha256').update(`${prevHash}|${canonical(entry)}`).digest('hex');
}

function toIso(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Ajoute une entrée. `q` est une fonction de requête (dans ou hors transaction).
 * actor : { id, name, role } — ip : adresse du poste.
 */
async function appendAudit(db, { actor, action, entity = '', entityId = '', summary = '', meta = {}, ip = '' }) {
  return db.tx(async (q) => {
    const head = await q('SELECT last_hash FROM audit_head WHERE id = 1 FOR UPDATE');
    const prevHash = head[0] ? head[0].last_hash : 'GENESIS';
    const entry = {
      at: new Date().toISOString(),
      user_id: actor?.id || null,
      user_name: actor?.name || 'Système',
      user_role: actor?.role || '',
      action,
      entity,
      entity_id: entityId ? String(entityId) : '',
      summary: String(summary || '').slice(0, 500),
      meta: meta && typeof meta === 'object' ? meta : {},
      ip: ip || '',
    };
    const hash = chainHash(prevHash, entry);
    await q(
      `INSERT INTO audit_log (at, user_id, user_name, user_role, action, entity, entity_id, summary, meta, ip, prev_hash, hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12)`,
      [
        entry.at,
        entry.user_id,
        entry.user_name,
        entry.user_role,
        entry.action,
        entry.entity,
        entry.entity_id,
        entry.summary,
        JSON.stringify(entry.meta),
        entry.ip,
        prevHash,
        hash,
      ],
    );
    await q('UPDATE audit_head SET last_hash = $1 WHERE id = 1', [hash]);
    return hash;
  });
}

/** Recalcule toute la chaîne et signale la première rupture éventuelle. */
async function verifyChain(db) {
  let prev = 'GENESIS';
  let checked = 0;
  let lastSeq = 0;
  const batch = 2000;
  for (;;) {
    const rows = await db.query(
      `SELECT seq, at, user_id, user_name, user_role, action, entity, entity_id, summary, meta, ip, prev_hash, hash
       FROM audit_log WHERE seq > $1 ORDER BY seq ASC LIMIT ${batch}`,
      [lastSeq],
    );
    if (!rows.length) break;
    for (const row of rows) {
      const entry = { ...row, at: toIso(row.at) };
      if (row.prev_hash !== prev || chainHash(prev, entry) !== row.hash) {
        return { ok: false, checked, brokenAt: Number(row.seq), at: entry.at };
      }
      prev = row.hash;
      checked += 1;
      lastSeq = Number(row.seq);
    }
    if (rows.length < batch) break;
  }
  const head = await db.query('SELECT last_hash FROM audit_head WHERE id = 1');
  if (head[0] && head[0].last_hash !== prev) {
    return { ok: false, checked, brokenAt: null, reason: 'Des entrées récentes ont été supprimées.' };
  }
  return { ok: true, checked };
}

module.exports = { appendAudit, verifyChain };

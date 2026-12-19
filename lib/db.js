'use strict';

/**
 * Accès base de données PostgreSQL.
 *  - En ligne (Vercel) : PostgreSQL managé (Neon) via DATABASE_URL / POSTGRES_URL, connexion chiffrée TLS.
 *  - En local : PostgreSQL embarqué (PGlite) stocké dans data/pgdata — même dialecte SQL, mêmes requêtes.
 */

const path = require('path');
const { MIGRATIONS } = require('./schema');

function resolveDatabaseUrl(env = process.env) {
  return (
    env.DATABASE_URL ||
    env.POSTGRES_URL ||
    env.POSTGRES_PRISMA_URL ||
    env.DATABASE_URL_UNPOOLED ||
    ''
  ).trim();
}

async function openPg(url) {
  const { Pool, types } = require('pg');
  // COUNT(*) & co. renvoient des bigint : on les convertit en nombres JS (volumes d'une clinique).
  types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
  types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
  // Les dates (sans heure) restent des chaînes AAAA-MM-JJ : aucun décalage de fuseau.
  types.setTypeParser(1082, (v) => v);
  const needsTls = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.PG_POOL_MAX || 4),
    idleTimeoutMillis: 10_000,
    // Base gratuite Neon : réveil de quelques secondes après une période d'inactivité.
    connectionTimeoutMillis: 20_000,
    ...(needsTls ? { ssl: { rejectUnauthorized: true } } : {}),
  });
  return {
    kind: 'postgres',
    async query(text, params = []) {
      const res = await pool.query(text, params);
      return res.rows;
    },
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(async (text, params = []) => (await client.query(text, params)).rows);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {}
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

async function openPglite(dataDir) {
  // Chargement dynamique : le moteur embarqué n'est jamais inclus dans la fonction serveur en ligne.
  const moduleName = '@electric-sql/pglite';
  const { PGlite, types } = require(moduleName);
  const parsers = {
    [types.INT8]: (v) => (v === null ? null : Number(v)),
    [types.NUMERIC]: (v) => (v === null ? null : Number(v)),
    [types.DATE]: (v) => v,
  };
  if (dataDir) {
    // Dossier privé (lecture/écriture réservées au compte qui fait tourner le serveur).
    require('fs').mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  }
  const db = dataDir ? new PGlite(dataDir, { parsers }) : new PGlite({ parsers });
  await db.waitReady;
  return {
    kind: dataDir ? 'pglite' : 'memory',
    async query(text, params = []) {
      const res = await db.query(text, params);
      return res.rows;
    },
    async tx(fn) {
      return db.transaction(async (t) => fn(async (text, params = []) => (await t.query(text, params)).rows));
    },
    async close() {
      await db.close();
    },
  };
}

async function migrate(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version integer PRIMARY KEY,
    name text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const done = new Set((await db.query('SELECT version FROM schema_migrations')).map((r) => r.version));
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue;
    await db.tx(async (q) => {
      // Verrou : deux démarrages simultanés (serverless) n'appliquent jamais la même migration deux fois.
      await q('SELECT pg_advisory_xact_lock(7243001)');
      const already = await q('SELECT 1 FROM schema_migrations WHERE version = $1', [m.version]);
      if (already.length) return;
      for (const statement of m.sql) await q(statement);
      await q('INSERT INTO schema_migrations (version, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        m.version,
        m.name,
      ]);
    });
  }
}

/**
 * Ouvre la base selon l'environnement.
 * options.memory = true → base éphémère en mémoire (tests automatisés).
 */
async function openDatabase(options = {}) {
  const env = options.env || process.env;
  const url = options.url !== undefined ? options.url : resolveDatabaseUrl(env);
  let db;
  if (url) {
    db = await openPg(url);
  } else if (options.memory) {
    db = await openPglite(null);
  } else {
    if (env.VERCEL || env.NODE_ENV === 'production') {
      const err = new Error(
        'Base de données non configurée : ajoutez DATABASE_URL (Neon / Vercel Postgres) dans les variables d’environnement.',
      );
      err.code = 'DB_NOT_CONFIGURED';
      throw err;
    }
    const dataDir = options.dataDir || path.join(options.rootDir || path.resolve(__dirname, '..'), 'data', 'pgdata');
    db = await openPglite(dataDir);
  }
  await migrate(db);
  return db;
}

module.exports = { openDatabase, resolveDatabaseUrl };

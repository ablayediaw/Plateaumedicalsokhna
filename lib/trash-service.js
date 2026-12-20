'use strict';

/**
 * Suppression protégée et corbeille.
 *  - Rien n'est effacé sans trace : chaque suppression copie les lignes concernées (et leurs dépendances)
 *    dans la table « trash », puis les retire des tables de travail, dans une seule transaction.
 *  - Une suppression se restaure telle quelle (mêmes identifiants, mêmes numéros de facture).
 *  - L'effacement définitif depuis la corbeille est réservé au superviseur.
 *  - Toute action demande le code du superviseur (son mot de passe) et est inscrite au journal d'audit.
 */

const { appendAudit } = require('./audit');
const sec = require('./security');

class TrashError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.extra = {};
  }
}

// Ordre de suppression (les enfants d'abord) ; la restauration suit l'ordre inverse.
const DELETE_ORDER = ['payments', 'hospitalizations', 'invoices', 'prescriptions', 'exams', 'encounters', 'appointments', 'patients', 'expenses', 'site_requests'];
const TABLES = new Set(DELETE_ORDER);

const KINDS = {
  patient: 'Patient et tout son dossier',
  invoice: 'Facture et ses paiements',
  appointment: 'Rendez-vous',
  expense: 'Dépense',
  request: 'Demande du site',
  hospitalization: 'Hospitalisation et sa facture',
};

const PERIOD_KINDS = {
  appointments: { label: 'Rendez-vous', table: 'appointments', date: 'date' },
  invoices: { label: 'Factures et paiements', table: 'invoices', date: 'date' },
  expenses: { label: 'Dépenses', table: 'expenses', date: 'date' },
  requests: { label: 'Demandes du site', table: 'site_requests', date: "(created_at AT TIME ZONE 'UTC')::date" },
  hospitalizations: { label: 'Hospitalisations', table: 'hospitalizations', date: 'admitted_on' },
  patients: { label: 'Patients créés sur la période (avec tout leur dossier)', table: 'patients', date: "(created_at AT TIME ZONE 'UTC')::date" },
};
const ALL_ORDER = ['hospitalizations', 'invoices', 'appointments', 'expenses', 'requests', 'patients'];

const isYmd = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function createTrashService({ db, auth }) {
  /* ------------------------------------------------------------ */
  /* Collecte des lignes à retirer                                 */
  /* ------------------------------------------------------------ */
  function collector() {
    const rows = new Map(DELETE_ORDER.map((t) => [t, new Map()]));
    return {
      rows,
      async add(table, where, params) {
        if (!TABLES.has(table)) throw new Error(`table ${table}`);
        const found = await db.query(`SELECT to_jsonb(t.*) AS row FROM ${table} t WHERE ${where}`, params);
        for (const { row } of found) rows.get(table).set(row.id, row);
        return found.map((f) => f.row);
      },
      ids(table) {
        return [...rows.get(table).keys()];
      },
      count() {
        let n = 0;
        for (const m of rows.values()) n += m.size;
        return n;
      },
    };
  }

  async function collectPatient(c, id) {
    const [p] = await c.add('patients', 't.id = $1', [id]);
    if (!p) throw new TrashError(404, 'Patient introuvable.');
    await c.add('hospitalizations', 't.patient_id = $1', [id]);
    await c.add('invoices', 't.patient_id = $1', [id]);
    for (const h of c.rows.get('hospitalizations').values()) if (h.invoice_id) await c.add('invoices', 't.id = $1', [h.invoice_id]);
    if (c.ids('invoices').length) await c.add('payments', 't.invoice_id = ANY($1)', [c.ids('invoices')]);
    await c.add('appointments', 't.patient_id = $1', [id]);
    await c.add('encounters', 't.patient_id = $1', [id]);
    await c.add('prescriptions', 't.patient_id = $1', [id]);
    await c.add('exams', 't.patient_id = $1', [id]);
    return `${p.last_name} ${p.first_name} (${p.code})`;
  }

  async function collectInvoice(c, id, { allowStay = false } = {}) {
    const [inv] = await c.add('invoices', 't.id = $1', [id]);
    if (!inv) throw new TrashError(404, 'Facture introuvable.');
    if (!allowStay) {
      const stay = await db.query('SELECT number FROM hospitalizations WHERE invoice_id = $1', [id]);
      if (stay[0]) {
        c.rows.get('invoices').delete(id);
        throw new TrashError(409, `Cette facture appartient au séjour ${stay[0].number} : supprimez l’hospitalisation (sa facture partira avec).`);
      }
    }
    await c.add('payments', 't.invoice_id = $1', [id]);
    return `facture ${inv.number} — ${inv.patient_name || 'sans nom'} (${inv.total} FCFA)`;
  }

  async function collectHospitalization(c, id) {
    const [h] = await c.add('hospitalizations', 't.id = $1', [id]);
    if (!h) throw new TrashError(404, 'Hospitalisation introuvable.');
    if (h.invoice_id) await collectInvoice(c, h.invoice_id, { allowStay: true });
    return `séjour ${h.number} — ${h.patient_name}`;
  }

  async function collectSimple(c, table, id, label) {
    const [r] = await c.add(table, 't.id = $1', [id]);
    if (!r) throw new TrashError(404, `${label} introuvable.`);
    return r;
  }

  async function collectOne(c, kind, id) {
    switch (kind) {
      case 'patient':
        return collectPatient(c, id);
      case 'invoice':
        return collectInvoice(c, id);
      case 'hospitalization':
        return collectHospitalization(c, id);
      case 'appointment': {
        const a = await collectSimple(c, 'appointments', id, 'Rendez-vous');
        return `rendez-vous du ${a.date}${a.time ? ` à ${a.time}` : ''} — ${a.name || ''} (${a.service || ''})`;
      }
      case 'expense': {
        const e = await collectSimple(c, 'expenses', id, 'Dépense');
        return `dépense du ${e.date} — ${e.label} (${e.amount} FCFA)`;
      }
      case 'request': {
        const r = await collectSimple(c, 'site_requests', id, 'Demande');
        return `demande du site — ${r.name} (${r.kind})`;
      }
      default:
        throw new TrashError(400, 'Type de suppression inconnu.');
    }
  }

  async function collectPeriod(c, kind, from, to) {
    const kinds = kind === 'tout' ? ALL_ORDER : [kind];
    const counts = {};
    for (const k of kinds) {
      const def = PERIOD_KINDS[k];
      if (!def) throw new TrashError(400, 'Type de suppression inconnu.');
      const list = await db.query(`SELECT id FROM ${def.table} WHERE ${def.date} BETWEEN $1::date AND $2::date ORDER BY id`, [from, to]);
      let n = 0;
      for (const { id } of list) {
        if (c.rows.get(def.table).has(id)) continue;
        if (k === 'invoices') {
          const stay = await db.query('SELECT 1 FROM hospitalizations WHERE invoice_id = $1', [id]);
          if (stay[0]) continue; // facture d'un séjour conservé : elle reste liée à son séjour
        }
        if (k === 'patients') await collectPatient(c, id);
        else if (k === 'invoices') await collectInvoice(c, id, { allowStay: true });
        else if (k === 'hospitalizations') await collectHospitalization(c, id);
        else await c.add(def.table, 't.id = $1', [id]);
        n += 1;
      }
      counts[k] = n;
    }
    return counts;
  }

  /** Liens « SET NULL » à rétablir si l'on restaure (rendez-vous et factures référencés ailleurs). */
  async function relinksFor(c) {
    const out = [];
    const apptIds = c.ids('appointments');
    if (apptIds.length) {
      for (const table of ['encounters', 'invoices']) {
        const keep = c.ids(table);
        const refs = await db.query(`SELECT id, appointment_id FROM ${table} WHERE appointment_id = ANY($1) AND NOT (id = ANY($2))`, [apptIds, keep]);
        for (const r of refs) out.push({ table, id: r.id, column: 'appointment_id', value: r.appointment_id });
      }
    }
    const invIds = c.ids('invoices');
    if (invIds.length) {
      const refs = await db.query('SELECT id, invoice_id FROM hospitalizations WHERE invoice_id = ANY($1) AND NOT (id = ANY($2))', [invIds, c.ids('hospitalizations')]);
      for (const r of refs) out.push({ table: 'hospitalizations', id: r.id, column: 'invoice_id', value: r.invoice_id });
    }
    return out;
  }

  /* ------------------------------------------------------------ */
  /* Exécution                                                     */
  /* ------------------------------------------------------------ */
  async function moveToTrash(ctx, c, { kind, label, summary, reason }) {
    const relinks = await relinksFor(c);
    const snapshot = [];
    for (const t of DELETE_ORDER) for (const row of c.rows.get(t).values()) snapshot.push({ table: t, row });
    const id = sec.newId('trs');
    await db.tx(async (q) => {
      await q(
        `INSERT INTO trash (id, kind, label, summary, reason, item_count, rows, relinks, deleted_by, deleted_by_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10)`,
        [id, kind, label, summary, reason, snapshot.length, JSON.stringify(snapshot), JSON.stringify(relinks), ctx.user.id, ctx.user.name],
      );
      for (const t of DELETE_ORDER) {
        const ids = c.ids(t);
        if (ids.length) await q(`DELETE FROM ${t} WHERE id = ANY($1)`, [ids]);
      }
    });
    await appendAudit(db, {
      actor: ctx.actor,
      action: kind === 'periode' ? 'suppression.periode' : 'suppression.element',
      entity: 'trash',
      entityId: id,
      summary: `${label} supprimé(e) : ${summary}${reason ? ` — motif : ${reason}` : ''} (${snapshot.length} ligne(s), restaurable depuis la corbeille)`,
      ip: ctx.ip,
    });
    return { trashId: id, items: snapshot.length, summary };
  }

  async function requireCode(ctx, code) {
    const ok = await auth.checkSupervisorCode(ctx.user.id, code);
    if (ok === 'bloque') throw new TrashError(429, 'Trop de codes incorrects. Réessayez dans 15 minutes.');
    if (!ok) {
      await appendAudit(db, { actor: ctx.actor, action: 'suppression.code_refuse', entity: 'trash', summary: 'Code du superviseur incorrect lors d’une suppression', ip: ctx.ip });
      throw new TrashError(403, 'Code incorrect : saisissez le mot de passe du superviseur.');
    }
  }

  const cleanReason = (r) => String(r || '').trim().slice(0, 300);

  async function deleteOne(ctx, { kind, id, code, reason }) {
    if (!KINDS[kind]) throw new TrashError(400, 'Type de suppression inconnu.');
    await requireCode(ctx, code);
    const c = collector();
    const summary = await collectOne(c, kind, String(id || ''));
    return moveToTrash(ctx, c, { kind, label: KINDS[kind], summary, reason: cleanReason(reason) });
  }

  /** Suppression d'une sélection (plusieurs patients, factures…) : une seule entrée dans la corbeille. */
  async function deleteMany(ctx, { kind, ids, code, reason }) {
    if (!KINDS[kind]) throw new TrashError(400, 'Type de suppression inconnu.');
    const list = [...new Set((Array.isArray(ids) ? ids : []).map((x) => String(x || '')).filter(Boolean))];
    if (!list.length) throw new TrashError(400, 'Aucun élément sélectionné.');
    if (list.length > 500) throw new TrashError(400, 'Sélectionnez 500 éléments au maximum à la fois.');
    await requireCode(ctx, code);
    const c = collector();
    const names = [];
    for (const id of list) names.push(await collectOne(c, kind, id));
    const shown = names.slice(0, 6).join(' ; ');
    const summary = `${list.length} élément(s) : ${shown}${names.length > 6 ? ` ; et ${names.length - 6} autre(s)` : ''}`;
    return moveToTrash(ctx, c, { kind: 'selection', label: `Sélection — ${KINDS[kind]}`, summary, reason: cleanReason(reason) });
  }

  async function previewPeriod(_ctx, { kind, from, to }) {
    if (!isYmd(from) || !isYmd(to) || from > to) throw new TrashError(400, 'Indiquez une période valide (du … au …).');
    const c = collector();
    const counts = await collectPeriod(c, kind, from, to);
    return { counts, rows: c.count(), labels: Object.fromEntries(Object.entries(PERIOD_KINDS).map(([k, v]) => [k, v.label])) };
  }

  async function deletePeriod(ctx, { kind, from, to, code, reason }) {
    if (!isYmd(from) || !isYmd(to) || from > to) throw new TrashError(400, 'Indiquez une période valide (du … au …).');
    await requireCode(ctx, code);
    const c = collector();
    const counts = await collectPeriod(c, kind, from, to);
    if (!c.count()) throw new TrashError(400, 'Rien à supprimer sur cette période.');
    const what = Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${PERIOD_KINDS[k].label.toLowerCase()}`).join(', ');
    return moveToTrash(ctx, c, { kind: 'periode', label: kind === 'tout' ? 'Toutes les données' : PERIOD_KINDS[kind].label, summary: `du ${from} au ${to} : ${what}`, reason: cleanReason(reason) });
  }

  async function list() {
    const rows = await db.query(
      `SELECT id, kind, label, summary, reason, item_count, deleted_at, deleted_by_name, restored_at, restored_by_name
       FROM trash ORDER BY deleted_at DESC LIMIT 300`,
    );
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      summary: r.summary,
      reason: r.reason,
      items: r.item_count,
      deletedAt: r.deleted_at instanceof Date ? r.deleted_at.toISOString() : r.deleted_at,
      deletedBy: r.deleted_by_name,
      restoredAt: r.restored_at ? (r.restored_at instanceof Date ? r.restored_at.toISOString() : r.restored_at) : null,
      restoredBy: r.restored_by_name || null,
    }));
  }

  async function restore(ctx, id, code) {
    await requireCode(ctx, code);
    return restoreEntry(ctx, id);
  }

  async function restoreEntry(ctx, id) {
    const [t] = await db.query('SELECT * FROM trash WHERE id = $1', [id]);
    if (!t) throw new TrashError(404, 'Élément introuvable dans la corbeille.');
    if (t.restored_at) throw new TrashError(409, 'Déjà restauré.');
    const snapshot = typeof t.rows === 'string' ? JSON.parse(t.rows) : t.rows;
    const relinks = typeof t.relinks === 'string' ? JSON.parse(t.relinks) : t.relinks || [];
    try {
      await db.tx(async (q) => {
        for (const table of [...DELETE_ORDER].reverse()) {
          for (const item of snapshot.filter((s) => s.table === table)) {
            await q(`INSERT INTO ${table} SELECT * FROM jsonb_populate_record(NULL::${table}, $1::jsonb)`, [JSON.stringify(item.row)]);
          }
        }
        for (const r of relinks) {
          if (!TABLES.has(r.table) || !['appointment_id', 'invoice_id'].includes(r.column)) continue;
          await q(`UPDATE ${r.table} SET ${r.column} = $2 WHERE id = $1 AND ${r.column} IS NULL`, [r.id, r.value]);
        }
        await q('UPDATE trash SET restored_at = now(), restored_by_name = $2 WHERE id = $1', [id, ctx.user.name]);
      });
    } catch (err) {
      if (err && err.code === '23505') throw new TrashError(409, 'Restauration impossible : un élément portant le même identifiant existe déjà.');
      throw err;
    }
    await appendAudit(db, { actor: ctx.actor, action: 'suppression.restauration', entity: 'trash', entityId: id, summary: `Restauré depuis la corbeille : ${t.label} — ${t.summary}`, ip: ctx.ip });
    return { restored: snapshot.length };
  }

  /** Plusieurs entrées de la corbeille d'un coup (code demandé une seule fois). */
  async function restoreMany(ctx, ids, code) {
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 500);
    if (!list.length) throw new TrashError(400, 'Aucun élément sélectionné.');
    await requireCode(ctx, code);
    let restored = 0;
    const errors = [];
    for (const id of list) {
      try {
        restored += (await restoreEntry(ctx, id)).restored;
      } catch (err) {
        errors.push(err.message);
      }
    }
    return { restored, entries: list.length - errors.length, errors };
  }

  async function purgeMany(ctx, ids, code) {
    if (ctx.user.role !== 'superviseur') throw new TrashError(403, 'Seul le superviseur peut effacer définitivement.');
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 500);
    if (!list.length) throw new TrashError(400, 'Aucun élément sélectionné.');
    await requireCode(ctx, code);
    let purged = 0;
    for (const id of list) {
      try {
        await purgeEntry(ctx, id);
        purged += 1;
      } catch {
        /* déjà effacé */
      }
    }
    return { purged };
  }

  async function purge(ctx, id, code) {
    if (ctx.user.role !== 'superviseur') throw new TrashError(403, 'Seul le superviseur peut effacer définitivement.');
    await requireCode(ctx, code);
    return purgeEntry(ctx, id);
  }

  async function purgeEntry(ctx, id) {
    const [t] = await db.query('SELECT label, summary FROM trash WHERE id = $1', [id]);
    if (!t) throw new TrashError(404, 'Élément introuvable dans la corbeille.');
    await db.query('DELETE FROM trash WHERE id = $1', [id]);
    await appendAudit(db, { actor: ctx.actor, action: 'suppression.definitive', entity: 'trash', entityId: id, summary: `Effacé définitivement : ${t.label} — ${t.summary}`, ip: ctx.ip });
    return { purged: true };
  }

  return { deleteOne, deleteMany, previewPeriod, deletePeriod, list, restore, restoreMany, purge, purgeMany, KINDS, PERIOD_KINDS };
}

module.exports = { createTrashService, TrashError };

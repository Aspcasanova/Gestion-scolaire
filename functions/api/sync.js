/* API de sauvegarde cloud — Cloudflare Pages Functions + D1 (offre gratuite).
   Configuration : dash.cloudflare.com > Workers & Pages > projet > Settings >
   Functions > D1 database bindings > ajouter une liaison nommée `DB`.
   Les tables sont créées automatiquement au premier appel. */

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

const HISTORY_LIMIT = 5;
const MAX_DATA_LENGTH = 1900000;

function validKey(key) {
  return key.replace(/-/g, '').length >= 12;
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cloud_backups (
      account_key TEXT NOT NULL,
      kind TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (account_key, kind)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cloud_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_key TEXT NOT NULL,
      kind TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      data TEXT NOT NULL
    )`)
  ]);
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'Liaison D1 manquante : ajoutez une liaison nommée "DB" dans Pages > Settings > Functions > D1 database bindings.' }, 500);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'JSON invalide' }, 400); }
  const key = String(body.key || '').trim();
  const kind = String(body.kind || '').trim();
  if (!validKey(key)) return json({ error: 'Clé de sauvegarde invalide' }, 400);
  if (!kind || kind.length > 60) return json({ error: 'Type de sauvegarde invalide' }, 400);
  const data = body.data == null ? '' : JSON.stringify(body.data);
  if (data.length > MAX_DATA_LENGTH) return json({ error: 'Données trop volumineuses pour une sauvegarde unique (divisez le groupe en plusieurs clés).' }, 413);
  const now = new Date().toISOString();
  try {
    await ensureSchema(env.DB);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO cloud_backups (account_key, kind, updated_at, data) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(account_key, kind) DO UPDATE SET updated_at = ?3, data = ?4`
      ).bind(key, kind, now, data),
      env.DB.prepare(
        `INSERT INTO cloud_history (account_key, kind, saved_at, data) VALUES (?1, ?2, ?3, ?4)`
      ).bind(key, kind, now, data),
      env.DB.prepare(
        `DELETE FROM cloud_history WHERE account_key = ?1 AND kind = ?2
         AND id NOT IN (SELECT id FROM cloud_history WHERE account_key = ?1 AND kind = ?2 ORDER BY id DESC LIMIT ${HISTORY_LIMIT})`
      ).bind(key, kind)
    ]);
    return json({ ok: true, at: now });
  } catch (e) {
    return json({ error: 'Erreur base de données : ' + e.message }, 500);
  }
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'Liaison D1 manquante : ajoutez une liaison nommée "DB" dans Pages > Settings > Functions > D1 database bindings.' }, 500);
  const url = new URL(request.url);
  const key = String(url.searchParams.get('key') || '').trim();
  if (!validKey(key)) return json({ error: 'Clé de sauvegarde invalide' }, 400);
  try {
    await ensureSchema(env.DB);
    if (url.searchParams.get('list')) {
      const { results } = await env.DB.prepare(
        'SELECT kind, updated_at FROM cloud_backups WHERE account_key = ?1 ORDER BY kind'
      ).bind(key).all();
      return json({ ok: true, backups: results || [] });
    }
    const kind = String(url.searchParams.get('kind') || '');
    if (!kind) return json({ error: 'Paramètre kind manquant' }, 400);
    const row = await env.DB.prepare(
      'SELECT data, updated_at FROM cloud_backups WHERE account_key = ?1 AND kind = ?2'
    ).bind(key, kind).first();
    if (!row) return json({ error: 'Aucune sauvegarde trouvée pour cette clé' }, 404);
    return json({ ok: true, updatedAt: row.updated_at, data: JSON.parse(row.data) });
  } catch (e) {
    return json({ error: 'Erreur base de données : ' + e.message }, 500);
  }
}

/* API Super-utilisateur — Cloudflare Pages Functions + D1 (offre gratuite).
   Registre des installations : chaque application installée se déclare
   (école, promoteur, effectifs, version) et bat des « heartbeats » ; le
   super-utilisateur liste les écoles en temps réel et déclenche messages,
   mode maintenance et mises à jour forcées.

   Configuration : liaison D1 nommée `DB` + variable d'environnement
   `ADMIN_KEY` (Pages > Settings > Environment variables) choisie par le
   super-utilisateur. Les tables sont créées automatiquement. */

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS registry (
      instance_id TEXT PRIMARY KEY,
      school_name TEXT,
      promoteur TEXT,
      phone TEXT,
      students INTEGER DEFAULT 0,
      teachers INTEGER DEFAULT 0,
      classes INTEGER DEFAULT 0,
      version TEXT,
      last_seen TEXT,
      message TEXT,
      maintenance INTEGER DEFAULT 0,
      update_flag TEXT,
      cloud_key TEXT
    )`)
  ]);
  for (const col of ['sub_state TEXT', 'sub_until TEXT', 'sub_flag TEXT',
    'revenue_month INTEGER DEFAULT 0', 'unpaid_total INTEGER DEFAULT 0', 'late_count INTEGER DEFAULT 0', 'presence_rate INTEGER DEFAULT -1']) {
    try { await db.prepare('ALTER TABLE registry ADD COLUMN ' + col).run(); } catch (e) { /* colonne déjà présente */ }
  }
}

function checkAdmin(env, key) {
  if (!env.ADMIN_KEY) {
    return { ok: false, error: "Clé d'administration non configurée : définissez la variable d'environnement ADMIN_KEY (Pages > Settings > Environment variables), puis redéployez." };
  }
  if (String(key || '') !== String(env.ADMIN_KEY)) return { ok: false, error: "Clé d'administration incorrecte" };
  return { ok: true };
}

/* Heartbeat d'une installation : met à jour ses informations et renvoie
   les consignes du super-utilisateur (message, maintenance, mise à jour). */
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'Liaison D1 manquante (voir README, section Super-utilisateur).' }, 500);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'JSON invalide' }, 400); }
  await ensureSchema(env.DB);

  const adminKey = body.adminKey || '';
  const action = body.action || '';
  if (action) {
    const a = checkAdmin(env, adminKey);
    if (!a.ok) return json({ error: a.error }, 401);
    const target = String(body.target || '');
    if (!target) return json({ error: 'Cible manquante' }, 400);
    try {
      if (action === 'delete') {
        await env.DB.prepare('DELETE FROM registry WHERE instance_id = ?1').bind(target).run();
      } else if (action === 'message') {
        const msg = String(body.message || '').slice(0, 300);
        if (target === 'all') await env.DB.prepare('UPDATE registry SET message = ?1').bind(msg || null).run();
        else await env.DB.prepare('UPDATE registry SET message = ?1 WHERE instance_id = ?2').bind(msg || null, target).run();
      } else if (action === 'maintenance') {
        const on = body.on ? 1 : 0;
        if (target === 'all') await env.DB.prepare('UPDATE registry SET maintenance = ?1').bind(on).run();
        else await env.DB.prepare('UPDATE registry SET maintenance = ?1 WHERE instance_id = ?2').bind(on, target).run();
      } else if (action === 'update') {
        const flag = String(Date.now());
        if (target === 'all') await env.DB.prepare('UPDATE registry SET update_flag = ?1').bind(flag).run();
        else await env.DB.prepare('UPDATE registry SET update_flag = ?1 WHERE instance_id = ?2').bind(flag, target).run();
      } else if (action === 'subscription') {
        const flag = JSON.stringify({ t: Date.now(), months: body.revoke ? 0 : Math.max(0, Math.min(36, Number(body.months) || 12)) });
        if (target === 'all') await env.DB.prepare('UPDATE registry SET sub_flag = ?1').bind(flag).run();
        else await env.DB.prepare('UPDATE registry SET sub_flag = ?1 WHERE instance_id = ?2').bind(flag, target).run();
      } else if (action === 'clear') {
        if (target === 'all') await env.DB.prepare('UPDATE registry SET message = NULL, maintenance = 0, update_flag = NULL').run();
        else await env.DB.prepare('UPDATE registry SET message = NULL, maintenance = 0, update_flag = NULL WHERE instance_id = ?1').bind(target).run();
      } else {
        return json({ error: 'Action inconnue' }, 400);
      }
      return json({ ok: true });
    } catch (e) {
      return json({ error: 'Erreur base de données : ' + e.message }, 500);
    }
  }

  const instanceId = String(body.instanceId || '').trim();
  if (!instanceId || instanceId.length > 60) return json({ error: 'instanceId manquant' }, 400);
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO registry (instance_id, school_name, promoteur, phone, students, teachers, classes, version, last_seen, cloud_key, sub_state, sub_until, revenue_month, unpaid_total, late_count, presence_rate)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
       ON CONFLICT(instance_id) DO UPDATE SET
         school_name = ?2, promoteur = ?3, phone = ?4, students = ?5, teachers = ?6,
         classes = ?7, version = ?8, last_seen = ?9, cloud_key = ?10, sub_state = ?11, sub_until = ?12,
         revenue_month = ?13, unpaid_total = ?14, late_count = ?15, presence_rate = ?16`
    ).bind(
      instanceId,
      String(body.schoolName || '').slice(0, 120) || 'École',
      String(body.promoteur || '').slice(0, 120),
      String(body.phone || '').slice(0, 40),
      Number(body.students) || 0,
      Number(body.teachers) || 0,
      Number(body.classes) || 0,
      String(body.version || '').slice(0, 20),
      now,
      String(body.cloudKey || '').slice(0, 60),
      String(body.subState || '').slice(0, 20),
      String(body.subUntil || '').slice(0, 30),
      Number(body.revenueMonth) || 0,
      Number(body.unpaidTotal) || 0,
      Number(body.lateCount) || 0,
      Number(body.presenceRate !== undefined ? body.presenceRate : -1)
    ).run();
    const row = await env.DB.prepare(
      'SELECT message, maintenance, update_flag, sub_flag FROM registry WHERE instance_id = ?1'
    ).bind(instanceId).first();
    return json({
      ok: true,
      message: (row && row.message) || '',
      maintenance: !!(row && row.maintenance),
      updateFlag: (row && row.update_flag) || '',
      subFlag: (row && row.sub_flag) || ''
    });
  } catch (e) {
    return json({ error: 'Erreur base de données : ' + e.message }, 500);
  }
}

/* Liste complète réservée au super-utilisateur : /api/registry?admin=1&key=… */
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'Liaison D1 manquante (voir README, section Super-utilisateur).' }, 500);
  const url = new URL(request.url);
  if (!url.searchParams.get('admin')) return json({ error: 'Paramètres manquants' }, 400);
  const a = checkAdmin(env, url.searchParams.get('key'));
  if (!a.ok) return json({ error: a.error }, 401);
  try {
    await ensureSchema(env.DB);
    const { results } = await env.DB.prepare(
      'SELECT instance_id, school_name, promoteur, phone, students, teachers, classes, version, last_seen, message, maintenance, update_flag, cloud_key, sub_state, sub_until, sub_flag, revenue_month, unpaid_total, late_count, presence_rate FROM registry ORDER BY last_seen DESC'
    ).all();
    return json({ ok: true, instances: results || [] });
  } catch (e) {
    return json({ error: 'Erreur base de données : ' + e.message }, 500);
  }
}

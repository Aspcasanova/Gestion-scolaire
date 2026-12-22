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
    'revenue_month INTEGER DEFAULT 0', 'unpaid_total INTEGER DEFAULT 0', 'late_count INTEGER DEFAULT 0', 'presence_rate INTEGER DEFAULT -1',
    'first_seen TEXT']) {
    try { await db.prepare('ALTER TABLE registry ADD COLUMN ' + col).run(); } catch (e) { /* colonne déjà présente */ }
  }
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS platform_history (
      day TEXT PRIMARY KEY,
      schools INTEGER DEFAULT 0,
      students INTEGER DEFAULT 0,
      revenue_month INTEGER DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS wiped_instances (
      instance_id TEXT PRIMARY KEY,
      at TEXT
    )`),
    /* Tables de sauvegarde cloud (créées ici aussi pour permettre la purge par le super-utilisateur) */
    db.prepare(`CREATE TABLE IF NOT EXISTS cloud_backups (
      account_key TEXT NOT NULL,
      kind TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (account_key, kind)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT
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
      } else if (action === 'wipe') {
        /* Suppression définitive : l'application de l'école effacera ses données
           locales à son prochain contact (tombstone), puis cessera d'exister. */
        await env.DB.batch([
          env.DB.prepare('DELETE FROM registry WHERE instance_id = ?1').bind(target).run(),
          env.DB.prepare('INSERT INTO wiped_instances (instance_id, at) VALUES (?1, ?2) ON CONFLICT(instance_id) DO NOTHING').bind(target, new Date().toISOString())
        ]);
      } else if (action === 'gauth') {
        /* Enregistre l'ID client Google et l'email propriétaire (seul compte
           administrateur de la plateforme) pour toutes les installations. */
        const cid = String(body.clientId || '').trim();
        if (!cid.endsWith('.apps.googleusercontent.com')) return json({ error: "L'ID client doit se terminer par .apps.googleusercontent.com" }, 400);
        await env.DB.prepare(
          "INSERT INTO platform_settings (key, value) VALUES ('google_client_id', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1"
        ).bind(cid).run();
        const own = String(body.ownerEmail || '').trim().toLowerCase();
        if (own && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(own)) {
          await env.DB.prepare(
            "INSERT INTO platform_settings (key, value) VALUES ('owner_email', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1"
          ).bind(own).run();
        }
      } else if (action === 'purge') {
        /* Purge des sauvegardes cloud d'une école (clé de groupe). */
        const key = String(body.cloudKey || '').trim();
        if (!key) return json({ error: 'Clé de sauvegarde manquante' }, 400);
        await env.DB.batch([
          env.DB.prepare('DELETE FROM cloud_backups WHERE account_key = ?1').bind(key).run(),
          env.DB.prepare('DELETE FROM cloud_history WHERE account_key = ?1').bind(key).run()
        ]);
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
    /* Suppression définitive demandée : on avise l'application une dernière fois
       (elle effacera ses données locales) sans recréer son entrée du registre. */
    const wiped = await env.DB.prepare('SELECT instance_id FROM wiped_instances WHERE instance_id = ?1').bind(instanceId).first();
    if (wiped) {
      /* Le marqueur reste en place définitivement : cette installation ne
         pourra jamais se réinscrire au registre, même après reconnexion. */
      return json({ ok: true, message: '', maintenance: false, updateFlag: '', subFlag: '', wipeFlag: String(Date.now()) });
    }
    await env.DB.prepare(
      `INSERT INTO registry (instance_id, school_name, promoteur, phone, students, teachers, classes, version, last_seen, cloud_key, sub_state, sub_until, revenue_month, unpaid_total, late_count, presence_rate, first_seen)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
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
      Number(body.presenceRate !== undefined ? body.presenceRate : -1),
      now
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
  /* Lecture publique de la configuration de connexion Google (l'ID client
     OAuth n'est pas un secret) : permet au bouton « Se connecter » de
     fonctionner sur tous les appareils sans reconfiguration. */
  if (url.searchParams.get('gauth')) {
    try {
      await ensureSchema(env.DB);
      const cid = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'google_client_id'").first();
      const own = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'owner_email'").first();
      return json({ ok: true, clientId: (cid && cid.value) || '', ownerEmail: (own && own.value) || '' });
    } catch (e) {
      return json({ error: 'Erreur base de données : ' + e.message }, 500);
    }
  }
  if (!url.searchParams.get('admin')) return json({ error: 'Paramètres manquants' }, 400);
  const a = checkAdmin(env, url.searchParams.get('key'));
  if (!a.ok) return json({ error: a.error }, 401);
  try {
    await ensureSchema(env.DB);
    const { results } = await env.DB.prepare(
      'SELECT instance_id, school_name, promoteur, phone, students, teachers, classes, version, last_seen, message, maintenance, update_flag, cloud_key, sub_state, sub_until, sub_flag, revenue_month, unpaid_total, late_count, presence_rate, first_seen FROM registry ORDER BY last_seen DESC'
    ).all();
    const instances = results || [];
    /* Instantané quotidien de la plateforme (croissance : écoles, élèves, recettes) */
    const today = new Date().toISOString().slice(0, 10);
    const schools = instances.length;
    const students = instances.reduce((a, r) => a + (Number(r.students) || 0), 0);
    const revenue = instances.reduce((a, r) => a + (Number(r.revenue_month) || 0), 0);
    await env.DB.prepare(
      `INSERT INTO platform_history (day, schools, students, revenue_month) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(day) DO UPDATE SET schools = ?2, students = ?3, revenue_month = ?4`
    ).bind(today, schools, students, revenue).run();
    const hist = await env.DB.prepare(
      'SELECT day, schools, students, revenue_month FROM platform_history ORDER BY day ASC LIMIT 120'
    ).all();
    return json({ ok: true, instances, history: (hist.results || []) });
  } catch (e) {
    return json({ error: 'Erreur base de données : ' + e.message }, 500);
  }
}

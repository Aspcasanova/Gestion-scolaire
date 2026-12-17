/* Sauvegarde Cloud — Cloudflare Pages Functions + D1 (offre gratuite).
   localStorage reste la source vive (fonctionnement hors ligne) ; le cloud
   sert de copie de secours, restaurable sur n'importe quel appareil avec la
   clé de sauvegarde. Une clé = tout le groupe scolaire (comptes + écoles). */
(function () {
  'use strict';

  const API = '/api/sync';
  const PLATFORM_KEY = 'gs_platform_v1';
  const SCHOOL_PREFIX = 'gs_school_';
  const AUTO_DELAY = 15000;

  function config() {
    const p = DB.platform();
    p.cloud = p.cloud || { key: '', auto: true, lastBackup: null, lastRestore: null };
    return p.cloud;
  }

  function generateKey() {
    const bytes = new Uint8Array(15);
    crypto.getRandomValues(bytes);
    const raw = Array.from(bytes).map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
    return (raw.match(/.{1,5}/g) || []).join('-').toUpperCase();
  }

  async function push(kind, data) {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: config().key, kind, data })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || 'Erreur HTTP ' + res.status);
    return out;
  }

  /* Envoie la plateforme (comptes, écoles, journal) + toutes les écoles. */
  async function backupAll() {
    const cfg = config();
    if (!cfg.key) throw new Error("Générez d'abord la clé de sauvegarde cloud (Paramètres > ☁️)");
    await push('platform', DB.platform());
    let n = 1;
    for (const s of DB.schools()) {
      await push('school:' + s.id, DB.loadSchool(s.id));
      n++;
    }
    cfg.lastBackup = new Date().toISOString();
    DB.savePlatform();
    return n;
  }

  /* Envoie uniquement une école (utilisé depuis le portail promoteur). */
  async function backupSchool(schoolId) {
    const cfg = config();
    if (!cfg.key) throw new Error("Générez d'abord la clé de sauvegarde cloud (Paramètres > ☁️)");
    await push('school:' + schoolId, DB.loadSchool(schoolId));
    cfg.lastBackup = new Date().toISOString();
    DB.savePlatform();
    return schoolId;
  }

  async function fetchKind(key, kind) {
    const res = await fetch(API + '?key=' + encodeURIComponent(key) + '&kind=' + encodeURIComponent(kind));
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || 'Erreur HTTP ' + res.status);
    return out;
  }

  async function listBackups(key) {
    const res = await fetch(API + '?key=' + encodeURIComponent(String(key || '').trim()) + '&list=1');
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || 'Erreur HTTP ' + res.status);
    return out.backups || [];
  }

  /* Remplace TOUTES les données locales par la sauvegarde cloud.
     L'appelant doit recharger la page ensuite. */
  async function restoreAll(key) {
    const k = String(key || '').trim();
    if (k.replace(/-/g, '').length < 12) throw new Error('Clé de sauvegarde invalide');
    const platform = (await fetchKind(k, 'platform')).data;
    if (!platform || !Array.isArray(platform.users)) throw new Error('Sauvegarde cloud invalide (plateforme)');
    localStorage.setItem(PLATFORM_KEY, JSON.stringify(platform));
    let n = 1;
    for (const s of platform.schools || []) {
      try {
        const r = await fetchKind(k, 'school:' + s.id);
        if (r.data) {
          localStorage.setItem(SCHOOL_PREFIX + s.id, JSON.stringify(r.data));
          n++;
        }
      } catch (e) { /* école pas encore sauvegardée dans le cloud */ }
    }
    config().lastRestore = new Date().toISOString();
    return n;
  }

  /* ---------- Sauvegarde automatique (15 s après la dernière modification) ---------- */
  let timer = null;
  let busy = false;

  function schedule() {
    const cfg = config();
    if (busy || !cfg.key || !cfg.auto || !navigator.onLine) return;
    if (timer) return;
    timer = setTimeout(() => { timer = null; run(); }, AUTO_DELAY);
  }

  async function run() {
    busy = true;
    try { await backupAll(); } catch (e) { /* réessai à la prochaine modification */ }
    busy = false;
  }

  window.addEventListener('online', schedule);

  const origSave = DB.save;
  DB.save = function () { origSave(); schedule(); };
  const origSavePlatform = DB.savePlatform;
  DB.savePlatform = function () { origSavePlatform(); schedule(); };

  window.U = window.U || {};
  U.Cloud = { config, generateKey, backupAll, backupSchool, restoreAll, listBackups };
})();

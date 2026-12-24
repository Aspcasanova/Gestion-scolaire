/* Télémetrie & maintenance à distance : chaque installation se déclare au
   registre du super-utilisateur (école, promoteur, effectifs, version) et
   bat un heartbeat toutes les 60 s quand elle est en ligne. Reçoit en retour
   les consignes : message, mode maintenance, mise à jour forcée (rechargement
   avec purge du cache PWA). */
(function () {
  'use strict';

  const API = '/api/registry';
  const HEARTBEAT_MS = 60000;
  const APP_VERSION = 'v69';
  const UPDATE_KEY = 'gs_update_flag';
  const SUB_KEY = 'gs_sub_flag';

  function instanceId() {
    const p = DB.platform();
    if (!p.instanceId) {
      /* Kit d'installation : l'URL kalanko.com/?inst=inst-xxxx pré-enregistre
         l'identifiant fourni par le super-utilisateur — le heartbeat de cette
         installation correspond alors à l'école pré-enregistrée dans la
         Console Super (badge 🆕 → installation réelle). */
      let fromUrl = '';
      try { fromUrl = String(new URLSearchParams(location.search).get('inst') || '').trim(); } catch (e) { /* URL indisponible */ }
      p.instanceId = /^inst-[a-z0-9-]{4,60}$/.test(fromUrl) ? fromUrl
        : 'inst-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      DB.savePlatform();
    }
    return p.instanceId;
  }

  let bannerEl = null;

  function hideBanner() {
    if (bannerEl) { bannerEl.remove(); bannerEl = null; }
  }

  /* Bandeau hors ligne : rappelle que l'application continue de fonctionner
     sans réseau (données enregistrées localement, synchronisation au retour). */
  function offlineBanner() {
    if (!document.body) return;
    let el = document.getElementById('gs-offline-banner');
    if (navigator.onLine) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div');
    el.id = 'gs-offline-banner';
    el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9998;background:#b45309;color:#fff;padding:7px 12px;font-size:12.5px;text-align:center';
    el.textContent = "Hors ligne — l'application fonctionne normalement, vos données sont enregistrées localement et se synchroniseront au retour du réseau.";
    document.body.appendChild(el);
  }
  window.addEventListener('online', offlineBanner);
  window.addEventListener('offline', offlineBanner);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', offlineBanner);
  else offlineBanner();

  function showBanner(text, maintenance) {
    if (!text && !maintenance) { hideBanner(); return; }
    if (!bannerEl) {
      bannerEl = document.createElement('div');
      bannerEl.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;padding:10px 14px;text-align:center;font-size:13.5px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.18)';
      document.body.appendChild(bannerEl);
    }
    bannerEl.style.background = maintenance ? '#b91c1c' : '#0b7a3e';
    bannerEl.style.color = '#fff';
    bannerEl.innerHTML = maintenance
      ? '🛠️ ' + U.esc(text || 'Application en maintenance par le super-utilisateur.')
      : '📢 ' + U.esc(text);
  }

  /* Bandeau « mise à jour disponible » : notes de version + bouton
     Redémarrer qui envoie l'accusé de réception (release_ack) au serveur. */
  function showReleaseBanner(version, notes) {
    if (!document.body) return;
    let el = document.getElementById('gs-release-banner');
    if (el) el.remove();
    el = document.createElement('div');
    el.id = 'gs-release-banner';
    el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;padding:10px 14px;text-align:center;font-size:13px;font-weight:600;background:#1f618d;color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.18)';
    const btn = document.createElement('button');
    btn.textContent = '🔄 Redémarrer pour mettre à jour';
    btn.style.cssText = 'margin-left:10px;padding:4px 12px;border:none;border-radius:999px;background:#fff;color:#1f618d;font-weight:700;cursor:pointer';
    btn.onclick = () => {
      btn.disabled = true;
      btn.textContent = 'Mise à jour en cours…';
      fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: '', target: instanceId(), action: 'release_ack', version })
      }).catch(() => { /* hors ligne : le rechargement reste prioritaire */ });
      U.toast('Mise à jour ' + version + ' en cours…', 'success');
      setTimeout(() => location.reload(), 900);
    };
    el.textContent = '⬆️ Mise à jour ' + version + ' disponible' + (notes ? ' — ' + notes : '');
    el.appendChild(btn);
    document.body.appendChild(el);
  }

  function forceReload() {
    U.toast("Mise à jour de l'application en cours…", 'success');
    /* Le nouveau service worker (skipWaiting dans sw.js) remplace l'ancien
       cache à son activation : aucune purge manuelle ici, sinon le mode hors
       ligne serait détruit à chaque mise à jour. */
    setTimeout(() => location.reload(), 1200);
  }

  async function heartbeat() {
    if (!navigator.onLine) return;
    const sess = DB.getSession();
    if (!sess) return;
    try {
      const d = DB.load();
      const promoteurs = DB.users().filter((u) => u.role === 'promoteur').map((u) => u.name).join(', ');
      const sub = DB.subscription();
      /* Télémétrie de monitoring : indicateurs financiers et de vie scolaire */
      const month = U.todayISO().slice(0, 7);
      const revenueMonth = d.payments
        .filter((p) => U.monthKey(p.date) === month)
        .reduce((a, p) => a + (Number(p.amount) || 0), 0);
      let unpaidTotal = 0, lateCount = 0;
      d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé').forEach((s) => {
        const due = U.dueForStudent(s);
        const bal = Math.max(0, due - U.paidForStudent(s.id));
        unpaidTotal += bal;
        if (U.overdueForStudent(s) > 0) lateCount += 1;
      });
      const weekAgo = (() => { const dt = new Date(); dt.setDate(dt.getDate() - 6); return dt.toISOString().slice(0, 10); })();
      const weekAtt = d.attendance.filter((a) => a.date >= weekAgo);
      const presenceRate = weekAtt.length
        ? Math.round((weekAtt.filter((a) => a.status !== 'absent').length / weekAtt.length) * 100)
        : -1;
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instanceId: instanceId(),
          schoolName: d.settings.schoolName || d.settings.name || 'École',
          promoteur: promoteurs,
          phone: d.settings.phone || '',
          students: d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé').length,
          teachers: d.teachers.length + d.staff.length,
          classes: d.classes.length,
          version: APP_VERSION,
          cloudKey: (DB.platform().cloud && DB.platform().cloud.key) || '',
          subState: sub ? sub.state : '',
          subUntil: sub && sub.until ? new Date(sub.until).toISOString() : '',
          revenueMonth,
          unpaidTotal,
          lateCount,
          presenceRate
        })
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) return;
      /* Suppression définitive de l'école par le super-utilisateur : effacement
         local irréversible puis rechargement (plus de session, plus de heartbeat). */
      if (out.wipeFlag) {
        localStorage.setItem('gs_wipe_flag', out.wipeFlag);
        const schoolId = DB.activeSchoolId();
        try { DB.audit('Suppression', 'École supprimée définitivement de la plateforme par le super-utilisateur'); } catch (e) { /* hors session */ }
        try { if (schoolId) DB.deleteSchool(schoolId); } catch (e) { /* école déjà absente */ }
        DB.setSession(null);
        const p = DB.platform();
        delete p.instanceId;
        DB.savePlatform();
        U.toast('Cette école a été supprimée de la plateforme. Les données locales ont été effacées.', 'error');
        setTimeout(() => location.reload(), 1800);
        return;
      }
      showBanner(out.message || '', out.maintenance);
      if (out.releaseVersion && out.releaseVersion !== APP_VERSION) {
        showReleaseBanner(out.releaseVersion, out.releaseNotes || '');
      } else {
        const rb = document.getElementById('gs-release-banner');
        if (rb) rb.remove();
      }
      if (out.updateFlag && out.updateFlag !== localStorage.getItem(UPDATE_KEY)) {
        localStorage.setItem(UPDATE_KEY, out.updateFlag);
        forceReload();
      }
      if (out.subFlag) {
        try {
          const f = typeof out.subFlag === 'string' ? JSON.parse(out.subFlag) : out.subFlag;
          if (f && f.t && String(f.t) !== localStorage.getItem(SUB_KEY)) {
            localStorage.setItem(SUB_KEY, String(f.t));
            DB.grantSubscription(DB.activeSchoolId(), Number(f.months) || 0);
            U.toast(Number(f.months) > 0
              ? 'Abonnement accordé par le super-utilisateur'
              : 'Abonnement retiré par le super-utilisateur', Number(f.months) > 0 ? 'success' : 'error');
          }
        } catch (e) { /* drapeau invalide : ignoré */ }
      }
    } catch (e) { /* silencieux : pas de connexion, on réessaie plus tard */ }
  }

  function start() {
    setInterval(() => { heartbeat(); }, HEARTBEAT_MS);
    window.addEventListener('online', heartbeat);
    heartbeat();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.U = window.U || {};
  U.Remote = { heartbeat, APP_VERSION, showBanner };
})();

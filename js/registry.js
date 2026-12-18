/* Télémetrie & maintenance à distance : chaque installation se déclare au
   registre du super-utilisateur (école, promoteur, effectifs, version) et
   bat un heartbeat toutes les 60 s quand elle est en ligne. Reçoit en retour
   les consignes : message, mode maintenance, mise à jour forcée (rechargement
   avec purge du cache PWA). */
(function () {
  'use strict';

  const API = '/api/registry';
  const HEARTBEAT_MS = 60000;
  const APP_VERSION = 'v52';
  const UPDATE_KEY = 'gs_update_flag';
  const SUB_KEY = 'gs_sub_flag';

  function instanceId() {
    const p = DB.platform();
    if (!p.instanceId) {
      p.instanceId = 'inst-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      DB.savePlatform();
    }
    return p.instanceId;
  }

  let bannerEl = null;

  function hideBanner() {
    if (bannerEl) { bannerEl.remove(); bannerEl = null; }
  }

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

  function forceReload() {
    U.toast("Mise à jour de l'application en cours…", 'success');
    setTimeout(async () => {
      try {
        if (window.caches) {
          const ks = await caches.keys();
          await Promise.all(ks.map((k) => caches.delete(k)));
        }
        if (navigator.serviceWorker) {
          const rs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(rs.map((r) => r.unregister()));
        }
      } catch (e) { /* on recharge quand même */ }
      location.reload();
    }, 1200);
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

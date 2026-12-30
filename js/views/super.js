/* 🛰️ Console Super-utilisateur (kalanko.com/#/super) — accessible de
   n'importe où avec la clé d'administration (variable ADMIN_KEY côté
   Cloudflare). Monitoring plateforme type SaaS : KPI, santé, alertes,
   indicateurs financiers par école, interventions à distance (message,
   maintenance, mise à jour, abonnement). */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const SS_KEY = 'kalanko_admin_key';
  const API = '/api/registry';

  const DEFAULT_PROM = "Bonjour 👋\nJe suis promoteur d'un établissement scolaire.\nJe souhaite créer mon école sur Kalanko Écoles (kalanko.com).\n\n🏫 Nom de l'école : \n📍 Ville / quartier : \n📞 Mon numéro : \n\n💰 Abonnement : 360 000 FCFA/an ou 30 000 FCFA/mois (1ʳᵉ année : + 100 000 FCFA d'installation et formation).\n📲 Dépôt : Orange Money / Wave — +223 90 90 36 29";
  const DEFAULT_DIR = "Bonjour 👋\nJe suis directeur d'une école.\nJe souhaite gérer mon école sur Kalanko Écoles (kalanko.com).\n\n🏫 Nom de l'école : \n📍 Ville / quartier : \n📞 Mon numéro : \n\n💰 Abonnement : 360 000 FCFA/an ou 30 000 FCFA/mois (1ʳᵉ année : + 100 000 FCFA d'installation et formation).\n📲 Dépôt : Orange Money / Wave — +223 90 90 36 29";

  /* Filtres persistés entre les rafraîchissements automatiques */
  const filterState = { q: '', group: 'all' };
  /* Tri de la liste et sélection (actions groupées) */
  const sortState = { key: 'last_seen', dir: 'desc' };
  const selected = new Set();
  /* Données du dernier chargement (rapport hebdomadaire, graphiques, release) */
  let lastData = { rows: [], history: [], actions: [], release: {} };

  function waUrl(phone, msg) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 8) digits = '223' + digits;
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(msg);
  }

  function adminKey() { return sessionStorage.getItem(SS_KEY) || ''; }

  function since(iso) {
    if (!iso) return '—';
    const ms = Date.now() - new Date(iso).getTime();
    const min = Math.floor(ms / 60000);
    if (min < 1) return "à l'instant";
    if (min < 60) return `il y a ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `il y a ${h} h`;
    return `il y a ${Math.floor(h / 24)} j`;
  }

  function isOnline(r) { return r.last_seen && (Date.now() - new Date(r.last_seen).getTime()) < 5 * 60000; }
  function isOutdated(r) { return !r.preregistered && r.version && r.version !== U.Remote.APP_VERSION && r.version !== 'pending'; }

  /* Badge d'état prioritaire : 🆕 > 🔴 maintenance > ⚫ expiré > 🟠 périmé > 🟢 en ligne > ⚪ hors ligne */
  function statusBadge(r) {
    if (Number(r.preregistered) === 1) return '<span class="badge info">🆕 Pré-enregistrée</span>';
    if (r.maintenance) return '<span class="badge danger">🔴 Maintenance</span>';
    if (r.sub_state === 'expire') return '<span class="badge danger">⚫ Expiré</span>';
    if (isOutdated(r)) return `<span class="badge warn">🟠 Version ${U.esc(r.version || '?')}</span>`;
    if (isOnline(r)) return '<span class="badge ok">🟢 En ligne</span>';
    return '<span class="badge muted">⚪ Hors ligne</span>';
  }

  /* Chip d'abonnement sous le nom (essai 15 j restants / actif 8 mois / expiré) */
  function subChip(r) {
    const until = r.sub_until ? new Date(r.sub_until).getTime() : 0;
    if (r.sub_state === 'essai' || r.sub_state === 'essai-fin') {
      const days = until ? Math.max(0, Math.ceil((until - Date.now()) / 86400000)) : null;
      return `<span class="chip chip-trial">essai${days !== null ? ' ' + days + 'j restants' : ''}</span>`;
    }
    if (r.sub_state === 'actif' || r.sub_state === 'actif-fin') {
      const months = until ? Math.max(0, Math.round((until - Date.now()) / (30 * 86400000))) : null;
      return `<span class="chip chip-ok">actif${months !== null ? ' ' + months + ' mois' : ''}</span>`;
    }
    if (r.sub_state === 'expire') return '<span class="chip chip-danger">expiré</span>';
    return '<span class="chip">essai</span>';
  }

  function subGroup(r) {
    if (r.sub_state === 'expire') return 'expire';
    if (r.sub_state === 'actif-fin' || r.sub_state === 'essai-fin') return 'expiring';
    if (r.sub_state === 'actif') return 'actif';
    if (r.sub_state === 'essai' || !r.sub_state) return 'trial';
    return 'trial';
  }

  function fcfa(n) { return (Number(n) || 0).toLocaleString('fr-FR') + ' F'; }

  async function action(target, action, extra) {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ adminKey: adminKey(), target, action }, extra || {}))
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(out.error || 'Erreur HTTP ' + res.status);
  }

  function loginCard(view) {
    view.innerHTML = `
      <div class="portal-login" style="min-height:80vh">
        <div class="portal-login-card">
          <div class="portal-badge">🛰️</div>
          <p class="portal-eyebrow">Accès plateforme</p>
          <h1>Console Super-utilisateur</h1>
          <p class="sub">Monitoring plateforme — écoles, abonnements, maintenance</p>
          <form id="super-login" class="portal-form">
            <div class="field" style="margin-bottom:12px">
              <label>Clé d'administration</label>
              <div class="portal-key-row">
                <input name="key" id="super-key-input" type="password" required placeholder="valeur de ADMIN_KEY" style="width:100%">
                <button class="btn secondary" id="super-key-eye" type="button" aria-label="Afficher ou masquer la clé" style="padding:8px 10px">👁️</button>
              </div>
            </div>
            <button class="btn" style="width:100%;justify-content:center">Ouvrir la console</button>
          </form>
          <p class="login-hint" style="margin-top:12px">
            La clé est la variable d'environnement <b>ADMIN_KEY</b> que vous avez définie
            sur Cloudflare (Pages > Settings > Environment variables). Elle ne quitte pas cet onglet.
          </p>
          <p style="font-size:12px"><a href="#/" style="color:var(--primary)">← Retour à la connexion</a></p>
        </div>
      </div>`;
    const eye = view.querySelector('#super-key-eye');
    if (eye) eye.onclick = () => {
      const inp = view.querySelector('#super-key-input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
      eye.setAttribute('aria-pressed', inp.type === 'text' ? 'true' : 'false');
      eye.textContent = inp.type === 'text' ? '🙈' : '👁️';
    };
    view.querySelector('#super-login').addEventListener('submit', async (e) => {
      e.preventDefault();
      const wait = Sec.blockRemaining('super');
      if (wait > 0) {
        U.toast(`Trop de tentatives : réessayez dans ${wait} s.`, 'error');
        return;
      }
      const key = String(new FormData(e.target).get('key') || '').trim();
      try {
        const res = await fetch(API + '?admin=1&key=' + encodeURIComponent(key));
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) throw new Error(out.error || 'Clé refusée');
        Sec.clearFailures('super');
        sessionStorage.setItem(SS_KEY, key);
        renderDashboard(view);
      } catch (err) {
        Sec.registerFailure('super');
        const w = Sec.blockRemaining('super');
        U.toast('Console : ' + err.message + (w > 0 ? ` — bloqué ${w} s.` : ''), 'error');
      }
    });
  }

  function shell(view) {
    view.innerHTML = `
      <div class="page-head">
        <h2>🛰️ Écoles du groupe</h2>
        <div class="actions">
          <button class="btn gold" id="btn-new-school">➕ Nouvelle école</button>
          <button class="btn secondary" id="btn-updates" title="Centre de déploiement des mises à jour">🚀 Mises à jour</button>
          <button class="btn secondary" id="btn-refresh">🔄 Actualiser</button>
          <button class="btn secondary" id="btn-report">📄 Rapport hebdo</button>
          <button class="btn secondary" id="btn-msg-all">📢 Message à tous</button>
          <button class="btn secondary" id="btn-admin-portal" title="Créer une école, premier accès, dossier structuré, config Google">🛡️ Installation</button>
          <button class="btn danger" id="btn-maint-all">🛠️ Maintenance globale</button>
          <button class="btn gold" id="btn-update-all">⬆️ Forcer la mise à jour</button>
          <button class="btn secondary" id="btn-logout-super">⏻ Quitter</button>
        </div>
      </div>
      <p style="color:var(--muted);margin-top:-6px;font-size:12.5px">
        Chaque application bat un heartbeat toutes les 60 s (connexion requise) et remonte ses indicateurs :
        effectifs, recettes du mois, impayés, présence. « En ligne » = heartbeat il y a moins de 5 minutes.
        Actualisation automatique toutes les 30 s.
      </p>
      <div id="super-duplicates"></div>
      <div class="grid-stats" id="super-kpis"></div>
      <div class="chart-duo" id="super-growth" style="margin-top:2px"></div>
      <div class="chart-duo" style="margin-top:14px">
        <div class="card"><h3>🩺 Santé de la plateforme</h3><div id="super-health"><p style="color:var(--muted);font-size:13px">Chargement…</p></div></div>
        <div class="card"><h3>🔔 Alertes à traiter</h3><div id="super-alerts"><p style="color:var(--muted);font-size:13px">Chargement…</p></div></div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>📲 Liens d'invitation WhatsApp</h3>
        <p style="color:var(--muted);font-size:12.5px;margin-top:-4px">
          Renseignez votre numéro WhatsApp : les liens générés ouvrent une conversation avec vous,
          message pré-rempli. Partagez-les aux promoteurs et directeurs — ils créent leur école
          avec votre accompagnement direct.
        </p>
        <div class="form-actions">
          <input id="wa-number" placeholder="Votre numéro WhatsApp (ex. 76 00 00 00)" value="${U.esc((DB.platform().adminConfig || {}).superWhatsapp || '')}" style="max-width:280px">
          <button class="btn" id="btn-wa-save">💾 Enregistrer</button>
        </div>
        <div id="wa-links"></div>
      </div>
      <div class="page-head" style="margin-top:20px">
        <h2 style="font-size:16px">🏫 Registre des écoles</h2>
        <div class="filters" style="margin:0">
          <input type="search" id="super-q" placeholder="🔍 Rechercher une école, un promoteur…" value="${U.esc(filterState.q)}">
          <select id="super-group">
            <option value="all">Toutes</option>
            <option value="online">En ligne</option>
            <option value="offline">Hors ligne</option>
            <option value="actif">Abonnement actif</option>
            <option value="expiring">Expirent bientôt</option>
            <option value="expire">Expirés</option>
            <option value="trial">En essai</option>
            <option value="outdated">Version obsolète</option>
            <option value="maintenance">En maintenance</option>
          </select>
        </div>
      </div>
      <div id="super-list"><div class="card"><p>Chargement…</p></div></div>`;

    const cfg = (DB.platform().adminConfig = DB.platform().adminConfig || {});
    renderWaLinks(view, cfg.superWhatsapp || '');

    view.querySelector('#btn-wa-save').onclick = () => {
      const num = view.querySelector('#wa-number').value.trim();
      if (!num) { U.toast('Numéro requis', 'error'); return; }
      cfg.superWhatsapp = num;
      const mp = view.querySelector('#wa-msg-prom');
      const md = view.querySelector('#wa-msg-dir');
      if (mp) cfg.waMsgProm = mp.value;
      if (md) cfg.waMsgDir = md.value;
      DB.savePlatform();
      U.toast('Numéro WhatsApp enregistré', 'success');
      renderWaLinks(view, num);
    };

    view.querySelector('#btn-logout-super').onclick = () => {
      sessionStorage.removeItem(SS_KEY);
      loginCard(view);
    };
    view.querySelector('#btn-refresh').onclick = () => loadList(view);
    view.querySelector('#btn-report').onclick = () => weeklyReport(view);
    view.querySelector('#btn-msg-all').onclick = () => promptMessage(view, 'all');
    view.querySelector('#btn-admin-portal').onclick = () => { location.hash = '#/admin'; };
    view.querySelector('#btn-maint-all').onclick = () => {
      U.confirmDialog('🛠️ Activer le mode maintenance sur TOUTES les écoles ? (bannière rouge affichée, données locales intactes)', async () => {
        try { await action('all', 'maintenance', { on: true }); U.toast('Maintenance globale activée', 'success'); loadList(view); }
        catch (e) { U.toast(e.message, 'error'); }
      });
    };
    view.querySelector('#btn-update-all').onclick = () => {
      U.confirmDialog("⬆️ Forcer la mise à jour de TOUTES les installations ? Chaque application en ligne rechargera automatiquement avec la dernière version.", async () => {
        try { await action('all', 'update'); U.toast('Mise à jour déclenchée partout', 'success'); loadList(view); }
        catch (e) { U.toast(e.message, 'error'); }
      });
    };
    view.querySelector('#btn-new-school').onclick = () => openWizard(view);
    view.querySelector('#btn-updates').onclick = () => renderUpdates(view);

    view.querySelector('#super-group').value = filterState.group;
    view.querySelector('#super-q').addEventListener('input', () => {
      filterState.q = view.querySelector('#super-q').value;
      applyTableFilters(view);
    });
    view.querySelector('#super-group').addEventListener('change', () => {
      filterState.group = view.querySelector('#super-group').value;
      applyTableFilters(view);
    });

    loadList(view);
    const timer = setInterval(() => {
      if (!document.body.contains(view)) { clearInterval(timer); return; }
      loadList(view, true);
    }, 30000);
  }

  function renderWaLinks(view, phone) {
    const cfg = (DB.platform().adminConfig = DB.platform().adminConfig || {});
    const msgProm = cfg.waMsgProm !== undefined ? cfg.waMsgProm : DEFAULT_PROM;
    const msgDir = cfg.waMsgDir !== undefined ? cfg.waMsgDir : DEFAULT_DIR;
    const box = view.querySelector('#wa-links');
    if (!box) return;
    if (!phone) {
      box.innerHTML = '<p style="font-size:12.5px;color:var(--muted)">Enregistrez votre numéro pour générer les liens et messages.</p>';
      return;
    }
    box.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <div class="field"><label>Message promoteur</label><textarea id="wa-msg-prom" rows="5" style="width:100%">${U.esc(msgProm)}</textarea></div>
        <div class="field"><label>Message directeur</label><textarea id="wa-msg-dir" rows="5" style="width:100%">${U.esc(msgDir)}</textarea></div>
      </div>
      <div class="form-actions">
        <a class="btn secondary" target="_blank" rel="noopener" href="${waUrl(phone, msgProm)}">🏫 Tester le lien promoteur</a>
        <button class="btn small secondary" data-copy-wa="prom">📋 Copier le lien promoteur</button>
        <a class="btn secondary" target="_blank" rel="noopener" href="${waUrl(phone, msgDir)}">🎓 Tester le lien directeur</a>
        <button class="btn small secondary" data-copy-wa="dir">📋 Copier le lien directeur</button>
      </div>`;
    box.querySelectorAll('[data-copy-wa]').forEach((b) => {
      b.onclick = () => {
        const url = waUrl(phone, b.dataset.copyWa === 'prom' ? msgProm : msgDir);
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => U.toast('Lien copié — collez-le dans WhatsApp', 'success'));
        else U.toast('Copie non supportée sur ce navigateur', 'error');
      };
    });
  }

  function renderDashboard(view) {
    shell(view);
  }

  function promptMessage(view, target) {
    const box = U.el(`<div>
      <div class="field"><label>Message affiché sur ${target === 'all' ? 'toutes les applications' : "cette application"} (bannière verte)</label>
        <textarea id="super-msg" rows="3" style="width:100%" placeholder="Ex. Maintenance prévue dimanche 22h. L'application sera brièvement indisponible."></textarea>
      </div>
      <p style="font-size:12.5px;color:var(--muted)">Laisser vide efface le message affiché.</p>
      <div class="form-actions">
        <button class="btn" data-go>📢 Envoyer</button>
        <button class="btn secondary" data-cancel>Annuler</button>
      </div></div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('[data-go]').onclick = async () => {
      const msg = box.querySelector('#super-msg').value.trim();
      try {
        await action(target, 'message', { message: msg });
        U.closeModal();
        U.toast(msg ? 'Message envoyé' : 'Message effacé', 'success');
        loadList(view);
      } catch (e) { U.toast(e.message, 'error'); }
    };
    U.openModal('Message à distance', box);
  }

  function subBadge(r) {
    const until = r.sub_until ? new Date(r.sub_until).toLocaleDateString('fr-FR') : '';
    if (r.sub_state === 'expire') return '<span class="badge danger">Expiré</span>';
    if (r.sub_state === 'actif') return `<span class="badge ok">Actif${until ? ' → ' + until : ''}</span>`;
    if (r.sub_state === 'actif-fin') return `<span class="badge warn">Expire${until ? ' le ' + until : ''}</span>`;
    if (r.sub_state === 'essai') return '<span class="badge muted">Essai</span>';
    if (r.sub_state === 'essai-fin') {
      const days = r.sub_until ? Math.max(0, Math.ceil((new Date(r.sub_until).getTime() - Date.now()) / 86400000)) : '?';
      return `<span class="badge warn">Essai — ${days} j</span>`;
    }
    return '<span class="badge muted">—</span>';
  }

  function subModal(view, instanceId) {
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted)">
        Accordez, renouvelez ou retirez l'accès payant de cette école. L'application appliquera
        la décision à son prochain heartbeat (60 s maximum). En cas d'expiration, les données de
        l'école restent consultables mais la saisie est bloquée.</p>
      <div class="form-actions">
        <button class="btn" data-grant>✅ Activer / Renouveler 12 mois</button>
        <button class="btn secondary" data-grant3>🎁 Accorder 3 mois</button>
      </div>
      <div class="form-actions">
        <button class="btn danger" data-revoke>🔒 Retirer l'accès payant</button>
      </div></div>`);
    box.querySelector('[data-grant]').onclick = async () => {
      try { await action(instanceId, 'subscription', { months: 12 }); U.closeModal(); U.toast('Accès accordé 12 mois (effectif au prochain contact)', 'success'); loadList(view); }
      catch (e) { U.toast(e.message, 'error'); }
    };
    box.querySelector('[data-grant3]').onclick = async () => {
      try { await action(instanceId, 'subscription', { months: 3 }); U.closeModal(); U.toast('Accès accordé 3 mois', 'success'); loadList(view); }
      catch (e) { U.toast(e.message, 'error'); }
    };
    box.querySelector('[data-revoke]').onclick = () => {
      U.confirmDialog("Retirer l'accès payant de cette école ? (retour au statut essai/expiré, données conservées)", async () => {
        try { await action(instanceId, 'subscription', { revoke: 1 }); U.closeModal(); U.toast('Accès payant retiré', 'success'); loadList(view); }
        catch (e) { U.toast(e.message, 'error'); }
      });
    };
    U.openModal("💳 Abonnement de l'école", box);
  }

  /* ---------- Croissance : instantanés quotidiens (écoles, élèves) ---------- */
  function renderGrowth(view, history) {
    const box = view.querySelector('#super-growth');
    if (!box) return;
    const pts = (history || []).slice(-30);
    if (pts.length < 2) {
      box.innerHTML = `<div class="card"><h3>📈 Croissance de la plateforme</h3>
        <p style="color:var(--muted);font-size:13px">L'historique se construit automatiquement : un instantané (écoles, élèves, recettes) est enregistré chaque jour. Le graphique apparaît dès demain.</p></div>`;
      return;
    }
    const labels = pts.map((h) => h.day.slice(8, 10) + '/' + h.day.slice(5, 7));
    box.innerHTML = `
      <div class="card chart-card"><h3>📈 Écoles actives — 30 derniers jours</h3>
        ${Charts.area({ labels, values: pts.map((h) => h.schools), color: '#0b7a3e', format: (n) => n })}</div>
      <div class="card chart-card"><h3>🧑‍🎓 Élèves — 30 derniers jours</h3>
        ${Charts.area({ labels, values: pts.map((h) => h.students), color: '#1f618d', format: Charts.fcfaShort })}</div>`;
  }

  /* ---------- Rapport hebdomadaire imprimable ---------- */
  function weeklyReport(view) {
    const { rows, history } = lastData;
    if (!rows.length) { U.toast('Aucune donnée : ouvrez la liste des écoles d\'abord', 'error'); return; }
    const weekAgo = Date.now() - 7 * 86400000;
    const hist = history || [];
    const snap7 = hist.filter((h) => new Date(h.day + 'T12:00:00Z').getTime() <= weekAgo).slice(-1)[0];
    const newSchools = rows.filter((r) => r.first_seen && new Date(r.first_seen).getTime() >= weekAgo);
    const online = rows.filter(isOnline).length;
    const active = rows.filter((r) => subGroup(r) === 'actif').length;
    const expiring = rows.filter((r) => subGroup(r) === 'expiring').length;
    const expired = rows.filter((r) => r.sub_state === 'expire').length;
    const trial = rows.filter((r) => subGroup(r) === 'trial').length;
    const students = rows.reduce((a, r) => a + (Number(r.students) || 0), 0);
    const revenue = rows.reduce((a, r) => a + (Number(r.revenue_month) || 0), 0);
    const unpaid = rows.reduce((a, r) => a + (Number(r.unpaid_total) || 0), 0);
    const top = rows.slice().sort((a, b) => (Number(b.revenue_month) || 0) - (Number(a.revenue_month) || 0)).slice(0, 5);
    const alerts = [];
    rows.forEach((r) => {
      if (r.sub_state === 'expire') alerts.push(`🔒 ${r.school_name} — abonnement expiré`);
      else if (subGroup(r) === 'expiring') alerts.push(`⏳ ${r.school_name} — abonnement expire bientôt`);
      if (isOutdated(r)) alerts.push(`⬆️ ${r.school_name} — version ${r.version} obsolète`);
      if (r.maintenance) alerts.push(`🛠️ ${r.school_name} — en maintenance`);
      if (r.last_seen && (Date.now() - new Date(r.last_seen).getTime()) > 24 * 3600000) alerts.push(`📴 ${r.school_name} — sans contact depuis ${since(r.last_seen)}`);
    });
    const fmt = (n, ref) => {
      const diff = ref !== undefined ? n - ref : null;
      const d = diff === null ? '' : ` <span style="color:${diff >= 0 ? 'var(--ok)' : 'var(--danger)'};font-size:11.5px">(${diff >= 0 ? '+' : ''}${diff.toLocaleString('fr-FR')} sur 7 j)</span>`;
      return `<b>${Number(n).toLocaleString('fr-FR')}</b>${d}`;
    };
    const box = U.el(`<div class="report-sheet">
      <div style="text-align:center;border-bottom:2px solid var(--gold);padding-bottom:12px;margin-bottom:14px">
        <div style="font-size:18px;font-weight:800">🎓 Kalanko Écoles</div>
        <div style="font-size:12.5px;color:var(--muted)">Rapport hebdomadaire de la plateforme — semaine du ${new Date(weekAgo).toLocaleDateString('fr-FR')} au ${new Date().toLocaleDateString('fr-FR')}</div>
      </div>
      <h4 style="margin:12px 0 8px;font-size:14px">🏫 Établissements</h4>
      <div class="table-wrap" style="box-shadow:none"><table><tbody>
        <tr><td>Écoles sur la plateforme</td><td style="text-align:right">${fmt(rows.length, snap7 ? snap7.schools : undefined)}</td></tr>
        <tr><td>Nouvelles écoles cette semaine</td><td style="text-align:right">${newSchools.length ? '<b>+' + newSchools.length + '</b> — ' + U.esc(newSchools.map((r) => r.school_name).join(', ')) : '<b>0</b>'}</td></tr>
        <tr><td>En ligne maintenant</td><td style="text-align:right"><b>${online}/${rows.length}</b></td></tr>
        <tr><td>Élèves (toutes écoles)</td><td style="text-align:right">${fmt(students, snap7 ? snap7.students : undefined)}</td></tr>
      </tbody></table></div>
      <h4 style="margin:14px 0 8px;font-size:14px">💳 Abonnements</h4>
      <div class="table-wrap" style="box-shadow:none"><table><tbody>
        <tr><td>Actifs</td><td style="text-align:right"><b>${active}</b></td></tr>
        <tr><td>Expirent bientôt (30 j)</td><td style="text-align:right"><b style="color:var(--warn)">${expiring}</b></td></tr>
        <tr><td>Expirés (saisie bloquée)</td><td style="text-align:right"><b style="color:var(--danger)">${expired}</b></td></tr>
        <tr><td>En essai</td><td style="text-align:right"><b>${trial}</b></td></tr>
      </tbody></table></div>
      <h4 style="margin:14px 0 8px;font-size:14px">💰 Finances (mois en cours)</h4>
      <div class="table-wrap" style="box-shadow:none"><table><tbody>
        <tr><td>Recettes cumulées (toutes écoles)</td><td style="text-align:right">${fmt(revenue, snap7 ? snap7.revenue_month : undefined)} FCFA</td></tr>
        <tr><td>Impayés déclarés</td><td style="text-align:right"><b style="color:var(--danger)">${unpaid.toLocaleString('fr-FR')}</b> FCFA</td></tr>
      </tbody></table></div>
      <h4 style="margin:14px 0 8px;font-size:14px">🏆 Top 5 écoles par recettes du mois</h4>
      <div class="table-wrap" style="box-shadow:none"><table>
        <thead><tr><th>École</th><th>Élèves</th><th>Recettes du mois</th><th>Abonnement</th></tr></thead>
        <tbody>${top.map((r) => `<tr>
          <td><b>${U.esc(r.school_name || 'École')}</b></td><td>${r.students}</td>
          <td style="text-align:right">${fcfa(r.revenue_month)}</td><td>${subBadge(r)}</td></tr>`).join('')}</tbody>
      </table></div>
      <h4 style="margin:14px 0 8px;font-size:14px">🔔 Alertes (${alerts.length})</h4>
      ${alerts.length ? `<ul style="font-size:12.5px;margin:0 0 4px 18px;line-height:1.7">${alerts.map((a) => `<li>${U.esc(a)}</li>`).join('')}</ul>` : '<p style="font-size:12.5px;color:var(--ok)">✅ Aucune alerte.</p>'}
      <p style="margin-top:14px;font-size:11px;color:var(--muted);text-align:center">Rapport généré le ${new Date().toLocaleString('fr-FR')} — Kalanko Écoles (kalanko.com)</p>
      <div class="form-actions no-print" style="margin-top:12px">
        <button class="btn" data-print>🖨️ Imprimer / PDF</button>
        <button class="btn secondary" data-close>Fermer</button>
      </div></div>`);
    box.querySelector('[data-close]').onclick = U.closeModal;
    box.querySelector('[data-print]').onclick = () => window.print();
    U.openModal('📄 Rapport hebdomadaire', box);
  }

  /* ---------- Suppression définitive d'une école ---------- */
  function wipeModal(view, r) {
    const name = r.school_name || 'École';
    const box = U.el(`<div>
      <p style="font-size:13.5px;margin-bottom:10px">🗑️ <b>Suppression définitive de « ${U.esc(name)} »</b></p>
      <div style="background:var(--danger-light);border:1px solid #e8b7b1;border-radius:10px;padding:12px;font-size:12.5px;line-height:1.7">
        Cette action est <b>irréversible</b> et enchaîne 3 étapes :
        <ol style="margin:6px 0 0 18px">
          <li>L'application de l'école effacera <b>toutes ses données locales</b> à son prochain contact (60 s max si en ligne, sinon à sa prochaine ouverture) ;</li>
          <li>Ses <b>sauvegardes cloud seront purgées</b> du serveur${r.cloud_key ? '' : ' (aucune sauvegarde cloud trouvée pour cette école)'} ;</li>
          <li>Elle sera <b>retirée du registre</b> de la plateforme.</li>
        </ol>
      </div>
      <p style="font-size:12.5px;color:var(--muted);margin-top:10px">
        Pensez à prévenir le promoteur (bouton 📢) et à lui laisser le temps d'exporter ses données avant la suppression.
      </p>
      <div class="form-actions">
        <button class="btn danger" data-go>🗑️ Supprimer définitivement</button>
        <button class="btn secondary" data-cancel>Annuler</button>
      </div></div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('[data-go]').onclick = async () => {
      try {
        await action(r.instance_id, 'wipe');
        if (r.cloud_key) {
          try { await action(r.instance_id, 'purge', { cloudKey: r.cloud_key }); } catch (e) { /* purge : tolérée si absente */ }
        }
        U.closeModal();
        U.toast(`« ${name} » sera supprimée définitivement au prochain contact de son application`, 'success');
        loadList(view);
      } catch (e) { U.toast(e.message, 'error'); }
    };
    U.openModal('Suppression définitive', box);
  }

  /* ---------- Croissance : fin ---------- */
  function renderKpis(view, rows, allRows) {
    const box = view.querySelector('#super-kpis');
    if (!box) return;
    const full = allRows || rows;
    const online = full.filter(isOnline).length;
    const active = rows.filter((r) => subGroup(r) === 'actif').length;
    const expiring = rows.filter((r) => subGroup(r) === 'expiring').length;
    const expired = rows.filter((r) => r.sub_state === 'expire').length;
    const students = rows.reduce((a, r) => a + (Number(r.students) || 0), 0);
    const revenue = rows.reduce((a, r) => a + (Number(r.revenue_month) || 0), 0);
    const outdated = rows.filter(isOutdated).length;
    const pending = rows.filter((r) => Number(r.preregistered) === 1).length;
    box.innerHTML = `
      <div class="stat"><div class="ico green">🏫</div><div><div class="val" data-count="${rows.length}">0</div><div class="lbl">Écoles installées</div></div></div>
      ${pending ? `<div class="stat"><div class="ico gold">🆕</div><div><div class="val" data-count="${pending}">0</div><div class="lbl">En attente d'installation</div></div></div>` : ''}
      <div class="stat"><div class="ico ${online === full.length ? 'green' : 'gold'}">📡</div><div><div class="val" data-count="${online}">0</div><div class="lbl">En ligne maintenant</div></div></div>
      <div class="stat"><div class="ico green">💳</div><div><div class="val" data-count="${active}">0</div><div class="lbl">Abonnements actifs</div>${expiring ? `<span class="trend down">${expiring} expirent bientôt</span>` : ''}</div></div>
      <div class="stat"><div class="ico ${expired ? 'red' : 'blue'}">🔒</div><div><div class="val" data-count="${expired}">0</div><div class="lbl">Abonnements expirés</div></div></div>
      <div class="stat"><div class="ico blue">🧑‍🎓</div><div><div class="val" data-count="${students}">0</div><div class="lbl">Élèves (toutes écoles)</div></div></div>
      <div class="stat"><div class="ico gold">💰</div><div><div class="val">${fcfa(revenue)}</div><div class="lbl">Recettes du mois (toutes écoles)</div></div></div>
      ${outdated ? `<div class="stat"><div class="ico red">⬆️</div><div><div class="val" data-count="${outdated}">0</div><div class="lbl">Écoles en version obsolète</div></div></div>` : ''}`;
    if (window.Charts) Charts.animateCounters(box);
  }

  function healthRow(label, pct, val, danger) {
    return `<div class="health-row"><span class="h-lbl">${label}</span>
      <div class="progress"><div class="progress-bar ${danger ? 'danger' : ''}" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>
      <span class="h-val">${val}</span></div>`;
  }

  function renderHealth(view, rows) {
    const box = view.querySelector('#super-health');
    if (!box) return;
    rows = rows.filter((r) => Number(r.preregistered) !== 1);
    if (!rows.length) { box.innerHTML = '<p style="color:var(--muted);font-size:13px">Aucune école installée pour le moment.</p>'; return; }
    const online = rows.filter(isOnline).length;
    const paying = rows.filter((r) => ['actif', 'actif-fin'].includes(r.sub_state)).length;
    const uptodate = rows.filter((r) => !isOutdated(r)).length;
    const withData = rows.filter((r) => Number(r.presence_rate) >= 0);
    const presence = withData.length ? Math.round(withData.reduce((a, r) => a + Number(r.presence_rate), 0) / withData.length) : null;
    const withUnpaid = rows.filter((r) => Number(r.unpaid_total) > 0).length;
    box.innerHTML =
      healthRow('📡 Écoles en ligne', rows.length ? (online / rows.length) * 100 : 0, `${online}/${rows.length}`, online === 0 && rows.length > 0) +
      healthRow('💳 Abonnements payants', rows.length ? (paying / rows.length) * 100 : 0, `${paying}/${rows.length}`, paying === 0) +
      healthRow('⬆️ Versions à jour', rows.length ? (uptodate / rows.length) * 100 : 0, `${uptodate}/${rows.length}`, uptodate < rows.length) +
      (presence !== null ? healthRow('✅ Présence moyenne (7 j)', presence, presence + '%', presence < 80) : '') +
      healthRow('⚠️ Écoles avec impayés', rows.length ? (withUnpaid / rows.length) * 100 : 0, `${withUnpaid}/${rows.length}`, false);
  }

  function renderAlerts(view, rows) {
    const box = view.querySelector('#super-alerts');
    if (!box) return;
    const alerts = [];
    rows.filter((r) => Number(r.preregistered) !== 1).forEach((r) => {
      const name = r.school_name || 'École';
      if (r.sub_state === 'expire') alerts.push({ r, cls: 'danger', ico: '🔒', txt: `Abonnement expiré — saisie bloquée` });
      else if (subGroup(r) === 'expiring') alerts.push({ r, cls: 'warn', ico: '⏳', txt: `Abonnement expire bientôt${r.sub_until ? ' le ' + new Date(r.sub_until).toLocaleDateString('fr-FR') : ''}` });
      if (isOutdated(r)) alerts.push({ r, cls: 'warn', ico: '⬆️', txt: `Version ${r.version} obsolète (actuelle : ${U.Remote.APP_VERSION}) — l'alerte disparaîtra dès que l'école se connectera (60 s après ouverture)` });
      if (r.maintenance) alerts.push({ r, cls: 'danger', ico: '🛠️', txt: `En mode maintenance` });
      if (r.last_seen && (Date.now() - new Date(r.last_seen).getTime()) > 24 * 3600000) alerts.push({ r, cls: 'warn', ico: '📴', txt: `Aucun contact depuis ${since(r.last_seen)}` });
      if (r.sub_state === 'essai-fin' && r.sub_until) {
        const days = Math.ceil((new Date(r.sub_until).getTime() - Date.now()) / 86400000);
        if (days >= 0 && days < 7) alerts.push({ r, cls: 'danger', ico: '⏳', txt: `Essai terminé dans ${days} jour(s) — à relancer`, prolong: true });
      }
    });
    if (!alerts.length) {
      box.innerHTML = '<p style="color:var(--ok);font-size:13px">✅ Aucune alerte — toutes les écoles sont en ordre.</p>';
      return;
    }
    alerts.sort((a, b) => (a.cls === 'danger' ? -1 : 1) - (b.cls === 'danger' ? -1 : 1));
    box.innerHTML = alerts.slice(0, 8).map((a) => `
      <div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px dashed var(--border);flex-wrap:wrap">
        <span>${a.ico}</span>
        <div style="flex:1;min-width:180px;font-size:12.5px">
          <b>${U.esc(a.r.school_name || 'École')}</b> — <span style="color:var(--${a.cls})">${U.esc(a.txt)}</span>
        </div>
        ${a.prolong ? `<button class="btn small" data-prolong="${a.r.instance_id}">💳 Prolonger +1 mois</button>` : ''}
        ${a.cls === 'danger' && (a.r.sub_state === 'expire' || subGroup(a.r) === 'expiring') ? `<button class="btn small" data-sub="${a.r.instance_id}">💳 Renouveler</button>` : ''}
        ${isOutdated(a.r) ? `<button class="btn small" data-update="${a.r.instance_id}">⬆️ Mettre à jour</button>` : ''}
        ${a.r.maintenance ? `<button class="btn small secondary" data-repair="${a.r.instance_id}">🧹 Réparer</button>` : ''}
      </div>`).join('');
    box.querySelectorAll('[data-prolong]').forEach((b) => {
      b.onclick = async () => {
        try { await action(b.dataset.prolong, 'subscription', { months: 1 }); U.toast('Essai prolongé d\'un mois', 'success'); loadList(view); }
        catch (e) { U.toast(e.message, 'error'); }
      };
    });
    bindRowActions(view, box);
  }

  /* Noms (normalisés) ayant une fiche 🆕 ET une fiche réelle : doublons */
  function duplicateNames(rows) {
    const norm = (n) => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const real = new Set(rows.filter((r) => Number(r.preregistered) !== 1).map((r) => norm(r.school_name)));
    return new Set(rows.filter((r) => Number(r.preregistered) === 1 && real.has(norm(r.school_name))).map((r) => norm(r.school_name)));
  }

  /* Carte de nettoyage des doublons : la fiche 🆕 (jamais connectée) est retirée,
     la vraie école (connectée) reste la seule référence. */
  function renderDuplicates(view, rows) {
    const box = view.querySelector('#super-duplicates');
    if (!box) return;
    const names = duplicateNames(rows);
    if (!names.size) { box.innerHTML = ''; return; }
    const dupes = rows.filter((r) => Number(r.preregistered) === 1 && names.has(String(r.school_name || '').trim().toLowerCase().replace(/\s+/g, ' ')));
    box.innerHTML = `<div class="card" style="border-color:var(--c-warn,#d97706)">
      <h3>🔗 ${dupes.length} doublon(s) détecté(s)</h3>
      <p style="font-size:12.5px;color:var(--muted)">Ces écoles ont une fiche 🆕 pré-enregistrée <b>et</b> une fiche réelle (installée).
      La fiche réelle fait foi ; la fiche 🆕 peut être retirée sans risque (aucune donnée d'école concernée).</p>
      ${dupes.map((r) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;flex-wrap:wrap">
        <b style="flex:1;min-width:160px">${U.esc(r.school_name || 'École')}</b>
        <span class="badge muted">🆕 ${U.esc(r.instance_id)}</span>
        <button class="btn small secondary" data-dedup="${r.instance_id}">🧹 Retirer le doublon</button>
      </div>`).join('')}
    </div>`;
    box.querySelectorAll('[data-dedup]').forEach((b) => {
      b.onclick = async () => {
        try {
          await action(b.dataset.dedup, 'delete');
          U.toast('Doublon retiré — la fiche réelle de l\'école est conservée', 'success');
          loadList(view);
        } catch (e) { U.toast(e.message, 'error'); }
      };
    });
  }

  function tableFilter(r) {
    const q = filterState.q.trim().toLowerCase();
    if (q && !`${r.school_name || ''} ${r.promoteur || ''} ${r.phone || ''} ${r.instance_id}`.toLowerCase().includes(q)) return false;
    const g = filterState.group;
    if (g === 'all') return true;
    if (g === 'online') return isOnline(r);
    if (g === 'offline') return !isOnline(r);
    if (g === 'actif') return subGroup(r) === 'actif';
    if (g === 'expiring') return subGroup(r) === 'expiring';
    if (g === 'expire') return r.sub_state === 'expire';
    if (g === 'trial') return subGroup(r) === 'trial';
    if (g === 'outdated') return isOutdated(r);
    if (g === 'maintenance') return !!r.maintenance;
    return true;
  }

  function sortRows(rows) {
    const k = sortState.key; const dir = sortState.dir === 'asc' ? 1 : -1;
    const val = (r) => {
      if (k === 'students') return Number(r.students) || 0;
      if (k === 'revenue') return Number(r.revenue_month) || 0;
      if (k === 'last_seen') return r.last_seen ? new Date(r.last_seen).getTime() : 0;
      if (k === 'version') return String(r.version || '');
      return 0;
    };
    return rows.slice().sort((a, b) => {
      if (Number(a.preregistered) !== Number(b.preregistered)) return Number(b.preregistered) - Number(a.preregistered);
      if (k === 'name') return dir * String(a.school_name || '').localeCompare(String(b.school_name || ''), 'fr');
      if (k === 'sub') return dir * subGroup(a).localeCompare(subGroup(b));
      const va = val(a); const vb = val(b);
      if (typeof va === 'string') return dir * va.localeCompare(String(vb));
      return dir * (va - vb);
    });
  }

  function applyTableFilters(view) {
    const tbody = view.querySelector('#super-tbody');
    if (!tbody || !tbody._rows) return;
    const hidden = duplicateNames(tbody._rows);
    const rows = sortRows(tbody._rows.filter((r) => !(Number(r.preregistered) === 1 && hidden.has(String(r.school_name || '').trim().toLowerCase().replace(/\s+/g, ' ')))).filter(tableFilter));
    tbody.innerHTML = rows.map(rowHTML).join('');
    bindRowActions(view, tbody);
    renderBulkBar(view);
    const empty = view.querySelector('#super-empty');
    if (empty) empty.style.display = rows.length ? 'none' : '';
  }

  function rowHTML(r) {
    const online = isOnline(r);
    const prio = [];
    if (Number(r.preregistered) === 1) prio.push('<span class="badge info">🆕 pré-enregistrée</span>');
    if (r.maintenance) prio.push('<span class="badge danger">🛠️ maintenance</span>');
    if (r.update_flag && !Number(r.preregistered)) prio.push('<span class="badge warn">⬆️ màj demandée</span>');
    const flags = [
      r.message ? '<span class="badge info">📢 message</span>' : '',
      r.maintenance ? '<span class="badge danger">🛠️ maintenance</span>' : '',
      r.update_flag ? '<span class="badge warn">⬆️ màj demandée</span>' : ''
    ].filter(Boolean).join(' ');
    const cloud = r.cloud_key ? '<span class="badge ok">☁️</span>' : '';
    const hasFinance = Number(r.revenue_month) > 0 || Number(r.unpaid_total) > 0;
    const presence = Number(r.presence_rate);
    const checked = selected.has(r.instance_id) ? ' checked' : '';
    return `<tr data-detail="${r.instance_id}" style="cursor:pointer">
      <td data-noclick><input type="checkbox" data-check="${r.instance_id}" aria-label="Sélectionner ${U.esc(r.school_name || 'cette école')}"${checked}></td>
      <td><b>${U.esc(r.school_name || 'École')}</b> ${cloud}<br><span style="font-size:11px;color:var(--muted)">${U.esc(r.instance_id)}</span><br>${prio.length ? prio.join(' ') + '<br>' : ''}${U.esc(r.region || r.promoteur || '')}</td>
      <td>${U.esc(r.promoteur || r.director_email || '—')}<br><span style="font-size:11px;color:var(--muted)">${U.esc(r.phone || r.director_phone || '—')}</span></td>
      <td>${subBadge(r)}</td>
      <td>${r.students} él. · ${r.teachers} pers.<br><span style="font-size:11px;color:var(--muted)">${r.classes} classe(s)</span></td>
      <td>${hasFinance ? `<span style="font-weight:700;color:var(--ok)">${fcfa(r.revenue_month)}</span><br><span style="font-size:11px;color:var(--danger)">${Number(r.unpaid_total) > 0 ? '⚠️ ' + fcfa(r.unpaid_total) + ' impayés' : 'à jour'}</span>` : '<span class="badge muted">—</span>'}</td>
      <td>${presence >= 0 ? `<span class="badge ${presence >= 92 ? 'ok' : presence >= 80 ? 'warn' : 'danger'}">${presence}%</span>` : '<span class="badge muted">—</span>'}${Number(r.late_count) > 0 ? `<br><span style="font-size:11px;color:var(--warn)">${r.late_count} en retard</span>` : ''}</td>
      <td><span class="badge ${r.version === U.Remote.APP_VERSION ? 'ok' : 'warn'}">${U.esc(r.version || '?')}</span></td>
      <td>${U.esc(since(r.last_seen))}</td>
      <td>${statusBadge(r)}<br>${subChip(r)}${flags && !Number(r.preregistered) ? '<br>' + flags : ''}</td>
      <td><div class="actions-cell">
        <button class="btn small secondary" data-msg="${r.instance_id}" title="Message">📢</button>
        <button class="btn small ${r.maintenance ? 'gold' : 'danger'}" data-maint="${r.instance_id}" data-on="${r.maintenance ? 0 : 1}" title="${r.maintenance ? 'Désactiver la maintenance' : 'Mode maintenance'}">🛠️</button>
        <button class="btn small secondary" data-update="${r.instance_id}" title="Forcer la mise à jour">⬆️</button>
        <button class="btn small secondary" data-repair="${r.instance_id}" title="Réparer : effacer message, maintenance et mise à jour de CETTE école uniquement">🧹</button>
        <button class="btn small secondary" data-sub="${r.instance_id}" title="Abonnement">💳</button>
        <button class="btn small danger" data-wipe="${r.instance_id}" title="Suppression définitive : efface les données locales de l'école, purge le cloud et retire du registre">🗑️</button>
      </div></td>
    </tr>`;
  }

  function bindRowActions(view, scope) {
    scope.querySelectorAll('[data-check]').forEach((c) => {
      c.onchange = () => {
        if (c.checked) selected.add(c.dataset.check); else selected.delete(c.dataset.check);
        renderBulkBar(view);
      };
    });
    scope.querySelectorAll('tr[data-detail]').forEach((tr) => {
      tr.onclick = (e) => {
        if (e.target.closest('button') || e.target.closest('[data-noclick]') || e.target.closest('a')) return;
        const r = (lastData.rows || []).find((x) => x.instance_id === tr.dataset.detail);
        if (r) openDetail(view, r);
      };
    });
    scope.querySelectorAll('[data-msg]').forEach((b) => { b.onclick = () => promptMessage(view, b.dataset.msg); });
    scope.querySelectorAll('[data-maint]').forEach((b) => {
      b.onclick = async () => {
        try {
          await action(b.dataset.maint, 'maintenance', { on: b.dataset.on === '1' });
          U.toast(b.dataset.on === '1' ? 'Maintenance activée' : 'Maintenance désactivée', 'success');
          loadList(view);
        } catch (e) { U.toast(e.message, 'error'); }
      };
    });
    scope.querySelectorAll('[data-update]').forEach((b) => {
      b.onclick = () => {
        U.confirmDialog("⬆️ Forcer la mise à jour de cette installation ? Elle rechargera automatiquement avec la dernière version.", async () => {
          try { await action(b.dataset.update, 'update'); U.toast('Mise à jour déclenchée', 'success'); loadList(view); }
          catch (e) { U.toast(e.message, 'error'); }
        });
      };
    });
    scope.querySelectorAll('[data-repair]').forEach((b) => {
      b.onclick = () => {
        U.confirmDialog("🧹 Réparer cette école ? (efface message, maintenance et mise à jour forcée de CETTE école uniquement — les autres ne sont pas touchées)", async () => {
          try {
            await action(b.dataset.repair, 'clear');
            U.toast('École réparée — consignes effacées', 'success');
            loadList(view);
          } catch (e) { U.toast(e.message, 'error'); }
        });
      };
    });
    scope.querySelectorAll('[data-sub]').forEach((b) => { b.onclick = () => subModal(view, b.dataset.sub); });
    scope.querySelectorAll('[data-wipe]').forEach((b) => {
      b.onclick = () => {
        const r = (lastData.rows || []).find((x) => x.instance_id === b.dataset.wipe);
        if (r) wipeModal(view, r);
      };
    });
  }

  async function loadList(view, silent) {
    const list = view.querySelector('#super-list');
    if (!list) return;
    try {
      const res = await fetch(API + '?admin=1&key=' + encodeURIComponent(adminKey()));
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error || 'Erreur HTTP ' + res.status);
      const rows = out.instances || [];
      lastData = { rows, history: out.history || [], actions: out.actions || [], release: out.release || {} };
      renderDuplicates(view, rows);
      renderKpis(view, rows.filter((r) => Number(r.preregistered) !== 1), rows);
      renderGrowth(view, lastData.history);
      renderHealth(view, rows);
      renderAlerts(view, rows);
      if (!rows.length) {
        list.innerHTML = `<div class="card empty"><div class="ico">🏫</div><p>Aucune installation enregistrée pour le moment.<br>
          Dès qu'un promoteur ouvre l'application en ligne, elle apparaît ici (60 s max).</p></div>`;
        return;
      }
      const arrow = (k) => sortState.key === k ? (sortState.dir === 'asc' ? ' ▲' : ' ▼') : '';
      const th = (k, label) => `<th data-sort="${k}" style="cursor:pointer;user-select:none" title="Trier">${label}${arrow(k)}</th>`;
      list.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th data-noclick><input type="checkbox" id="super-check-all" aria-label="Tout sélectionner"></th>
          ${th('name', 'École')}<th>Promoteur</th>${th('sub', 'Abonnement')}<th>Effectifs</th><th>Recettes / impayés</th><th>Présence</th>${th('version', 'Version')}${th('last_seen', 'Dernier contact')}<th>Statut</th><th data-noclick>Actions</th></tr></thead>
        <tbody id="super-tbody"></tbody>
      </table></div>
      <p id="super-empty" style="display:none;color:var(--muted);font-size:13px;padding:10px 4px">Aucune école ne correspond à ce filtre.</p>
      <div id="super-bulkbar"></div>`;
      list.querySelectorAll('[data-sort]').forEach((h) => {
        h.onclick = () => {
          const k = h.dataset.sort;
          if (sortState.key === k) sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
          else { sortState.key = k; sortState.dir = 'asc'; }
          list.querySelectorAll('thead [data-sort]').forEach((c) => {
            const ck = c.dataset.sort;
            c.innerHTML = c.textContent.replace(/ [▲▼]$/, '') + (sortState.key === ck ? (sortState.dir === 'asc' ? ' ▲' : ' ▼') : '');
          });
          applyTableFilters(view);
        };
      });
      const checkAll = list.querySelector('#super-check-all');
      if (checkAll) checkAll.onchange = () => {
        const tbody = view.querySelector('#super-tbody');
        (tbody._rows || []).filter(tableFilter).forEach((r) => {
          if (checkAll.checked) selected.add(r.instance_id); else selected.delete(r.instance_id);
        });
        applyTableFilters(view);
      };
      const tbody = view.querySelector('#super-tbody');
      tbody._rows = rows;
      selected.clear();
      applyTableFilters(view);
    } catch (e) {
      if (!silent) list.innerHTML = `<div class="card"><p style="color:var(--danger)">Console : ${U.esc(e.message)}</p></div>`;
    }
  }


  /* ===================== v69 : actions groupées ===================== */
  function renderBulkBar(view) {
    const bar = view.querySelector('#super-bulkbar');
    if (!bar) return;
    if (!selected.size) { bar.innerHTML = ''; return; }
    bar.innerHTML = `<div class="bulkbar">
      <b>${selected.size} école(s) sélectionnée(s)</b>
      <button class="btn small" data-bulk="message">📢 Message groupé</button>
      <button class="btn small" data-bulk="update">⬆️ Pousser la mise à jour</button>
      <button class="btn small" data-bulk="sub">💳 Prolonger 1 mois</button>
      <button class="btn small danger" data-bulk="delete">🗑️ Retirer du registre</button>
      <button class="btn small secondary" data-bulk="clear">Désélectionner</button>
    </div>`;
    bar.querySelector('[data-bulk="clear"]').onclick = () => { selected.clear(); applyTableFilters(view); };
    bar.querySelector('[data-bulk="message"]').onclick = () => promptMessage(view, [...selected][0] === undefined ? 'all' : 'all');
    bar.querySelector('[data-bulk="update"]').onclick = () => {
      U.confirmDialog(`⬆️ Pousser la mise à jour sur ${selected.size} école(s) sélectionnée(s) ?`, async () => {
        let ok = 0;
        for (const id of selected) { try { await action(id, 'update'); ok++; } catch (e) { /* continue */ } }
        U.toast(`Mise à jour poussée sur ${ok}/${selected.size} école(s)`, 'success');
        loadList(view);
      });
    };
    bar.querySelector('[data-bulk="sub"]').onclick = () => {
      U.confirmDialog(`💳 Prolonger l'abonnement de ${selected.size} école(s) de 1 mois ?`, async () => {
        let ok = 0;
        for (const id of selected) { try { await action(id, 'subscription', { months: 1 }); ok++; } catch (e) { /* continue */ } }
        U.toast(`Abonnement prolongé sur ${ok}/${selected.size} école(s)`, 'success');
        loadList(view);
      });
    };
    bar.querySelector('[data-bulk="delete"]').onclick = () => {
      U.confirmDialog(`🗑️ Retirer ${selected.size} école(s) du registre ? (les données locales des écoles restent intactes — pour tout effacer utilisez 🗑️ école par école)`, async () => {
        let ok = 0;
        for (const id of selected) { try { await action(id, 'delete'); ok++; } catch (e) { /* continue */ } }
        selected.clear();
        U.toast(`${ok} école(s) retirée(s) du registre`, 'success');
        loadList(view);
      });
    };
  }

  /* ===================== v69 : panneau détail école (slide-over) ===================== */
  function closeDetail() {
    const ov = document.getElementById('super-detail-overlay');
    if (ov) ov.remove();
  }

  function openDetail(view, r) {
    closeDetail();
    const name = r.school_name || 'École';
    const acts = (lastData.actions || []).filter((a) => a.instance_id === r.instance_id).slice(0, 10);
    const ov = document.createElement('div');
    ov.id = 'super-detail-overlay';
    ov.innerHTML = `
      <div class="slide-over" role="dialog" aria-label="Détail de ${U.esc(name)}">
        <div class="slide-over-head">
          <div><h3 style="margin:0">🏫 ${U.esc(name)}</h3><span style="font-size:12px;color:var(--muted)">${statusBadge(r)} ${subChip(r)}</span></div>
          <button class="btn small secondary" data-close aria-label="Fermer">✕</button>
        </div>
        <div class="detail-tabs">
          <button class="detail-tab active" data-tab="overview">Vue d'ensemble</button>
          <button class="detail-tab" data-tab="sub">Abonnement</button>
          <button class="detail-tab" data-tab="actions">Actions</button>
          <button class="detail-tab" data-tab="history">Historique</button>
        </div>
        <div class="slide-over-body" id="super-detail-body"></div>
      </div>`;
    document.body.appendChild(ov);
    ov.querySelector('[data-close]').onclick = closeDetail;
    ov.addEventListener('click', (e) => { if (e.target === ov) closeDetail(); });
    const body = ov.querySelector('#super-detail-body');
    const tabs = ov.querySelectorAll('.detail-tab');
    const renderTab = (tab) => {
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
      if (tab === 'overview') {
        body.innerHTML = `
          <div class="moyenne-box">
            <div class="m-item"><div class="v">${r.students}</div><div class="l">Élèves</div></div>
            <div class="m-item"><div class="v">${r.teachers}</div><div class="l">Personnel</div></div>
            <div class="m-item"><div class="v">${fcfa(r.revenue_month)}</div><div class="l">Recettes du mois</div></div>
          </div>
          <div class="table-wrap" style="box-shadow:none"><table><tbody>
            <tr><td>Version</td><td style="text-align:right"><b>${U.esc(r.version || '?')}</b>${isOutdated(r) ? ` (actuelle : ${U.Remote.APP_VERSION})` : ''}</td></tr>
            <tr><td>Dernière connexion</td><td style="text-align:right">${U.esc(since(r.last_seen))}</td></tr>
            <tr><td>Région</td><td style="text-align:right">${U.esc(r.region || '—')}</td></tr>
            <tr><td>Type / année</td><td style="text-align:right">${U.esc(r.school_type || '—')} · ${U.esc(r.school_year || '—')}</td></tr>
            <tr><td>Email directeur</td><td style="text-align:right">${U.esc(r.director_email || r.promoteur || '—')}</td></tr>
            <tr><td>Téléphone</td><td style="text-align:right">${U.esc(r.director_phone || r.phone || '—')}</td></tr>
            <tr><td>Pré-enregistrée</td><td style="text-align:right">${Number(r.preregistered) === 1 ? '🆕 oui — pas encore installée' : 'non (installée)'}</td></tr>
            <tr><td>Identifiant installation</td><td style="text-align:right"><code>${U.esc(r.instance_id)}</code> <button class="btn small secondary" data-copy-id>📋</button></td></tr>
          </tbody></table></div>`;
        body.querySelector('[data-copy-id]').onclick = () => {
          if (navigator.clipboard) navigator.clipboard.writeText(r.instance_id).then(() => U.toast('Identifiant copié', 'success'));
        };
      } else if (tab === 'sub') {
        body.innerHTML = `
          <p style="font-size:13px;color:var(--muted)">État actuel : ${subBadge(r)}</p>
          <div class="form-actions">
            <button class="btn" data-grant12>✅ Activer / Renouveler 12 mois</button>
            <button class="btn secondary" data-grant3>🎁 Accorder 3 mois</button>
          </div>
          <div class="form-actions"><button class="btn danger" data-revoke>🔒 Retirer l'accès payant</button></div>`;
        body.querySelector('[data-grant12]').onclick = async () => {
          try { await action(r.instance_id, 'subscription', { months: 12 }); U.toast('Accès accordé 12 mois', 'success'); closeDetail(); loadList(view); }
          catch (e) { U.toast(e.message, 'error'); }
        };
        body.querySelector('[data-grant3]').onclick = async () => {
          try { await action(r.instance_id, 'subscription', { months: 3 }); U.toast('Accès accordé 3 mois', 'success'); closeDetail(); loadList(view); }
          catch (e) { U.toast(e.message, 'error'); }
        };
        body.querySelector('[data-revoke]').onclick = () => {
          U.confirmDialog("Retirer l'accès payant de cette école ? (données conservées)", async () => {
            try { await action(r.instance_id, 'subscription', { revoke: 1 }); U.toast('Accès payant retiré', 'success'); closeDetail(); loadList(view); }
            catch (e) { U.toast(e.message, 'error'); }
          });
        };
      } else if (tab === 'actions') {
        body.innerHTML = `
          <div class="form-actions" style="flex-direction:column;align-items:stretch;gap:8px">
            <button class="btn secondary" data-act="message">📢 Envoyer un message</button>
            <button class="btn ${r.maintenance ? 'gold' : 'danger'}" data-act="maintenance">🛠️ ${r.maintenance ? 'Désactiver' : 'Activer'} la maintenance</button>
            <button class="btn secondary" data-act="update">⬆️ Forcer la mise à jour</button>
            <button class="btn secondary" data-act="clear">🧹 Réparer (effacer consignes)</button>
            <button class="btn danger" data-act="wipe">🗑️ Suppression définitive</button>
          </div>`;
        body.querySelector('[data-act="message"]').onclick = () => { closeDetail(); promptMessage(view, r.instance_id); };
        body.querySelector('[data-act="maintenance"]').onclick = async () => {
          try { await action(r.instance_id, 'maintenance', { on: r.maintenance ? 0 : 1 }); U.toast('Maintenance ' + (r.maintenance ? 'désactivée' : 'activée'), 'success'); closeDetail(); loadList(view); }
          catch (e) { U.toast(e.message, 'error'); }
        };
        body.querySelector('[data-act="update"]').onclick = () => {
          U.confirmDialog('⬆️ Forcer la mise à jour de cette école ?', async () => {
            try { await action(r.instance_id, 'update'); U.toast('Mise à jour déclenchée', 'success'); closeDetail(); loadList(view); }
            catch (e) { U.toast(e.message, 'error'); }
          });
        };
        body.querySelector('[data-act="clear"]').onclick = () => {
          U.confirmDialog('🧹 Réparer cette école ? (efface message, maintenance et mise à jour forcée)', async () => {
            try { await action(r.instance_id, 'clear'); U.toast('École réparée', 'success'); closeDetail(); loadList(view); }
            catch (e) { U.toast(e.message, 'error'); }
          });
        };
        body.querySelector('[data-act="wipe"]').onclick = () => { closeDetail(); wipeModal(view, r); };
      } else {
        body.innerHTML = acts.length
          ? `<div class="table-wrap" style="box-shadow:none"><table><tbody>${acts.map((a) => `
              <tr><td>${U.esc(a.action)}</td><td style="text-align:right;font-size:11.5px;color:var(--muted)">${U.esc(since(a.created_at))}</td></tr>`).join('')}</tbody></table></div>`
          : '<p style="font-size:13px;color:var(--muted)">Aucune action enregistrée pour cette école.</p>';
      }
    };
    tabs.forEach((t) => { t.onclick = () => renderTab(t.dataset.tab); });
    renderTab('overview');
  }

  /* ===================== v69 : centre de déploiement (Mises à jour) ===================== */
  function renderUpdates(view) {
    const rel = lastData.release || {};
    const rows = lastData.rows || [];
    const upToDate = rows.filter((r) => !Number(r.preregistered) && r.version === U.Remote.APP_VERSION).length;
    const toUpdate = rows.filter((r) => !Number(r.preregistered) && r.version !== U.Remote.APP_VERSION).length;
    const pct = rows.length ? Math.round((upToDate / rows.length) * 100) : 100;
    const releases = (lastData.actions || []).filter((a) => a.action === 'release_publish').slice(0, 10);
    view.innerHTML = `
      <div class="page-head">
        <h2>🚀 Mises à jour</h2>
        <div class="actions">
          <button class="btn secondary" id="btn-updates-back">← Retour au registre</button>
          <button class="btn gold" id="btn-release-new">➕ Publier une mise à jour</button>
        </div>
      </div>
      <div class="chart-duo">
        <div class="card">
          <h3>📌 Version actuelle</h3>
          <p style="font-size:13.5px">Application : <b>${U.Remote.APP_VERSION}</b> · Dernier release publié : <b>${U.esc(rel.version || 'aucun')}</b>
          ${rel.deployedAt ? ` · publié ${U.esc(since(rel.deployedAt))}` : ''}</p>
          ${rel.notes ? `<div class="card" style="background:var(--c-bg);margin:8px 0"><b>Notes :</b><br><span style="font-size:12.5px">${U.esc(rel.notes)}</span></div>` : ''}
          <div class="progress" style="height:14px"><div class="progress-bar" style="width:${pct}%"></div></div>
          <p style="font-size:12.5px;color:var(--muted);margin:6px 0 0"><b>${upToDate}/${rows.length}</b> écoles à jour (${pct}%) · ${toUpdate} à mettre à jour</p>
        </div>
        <div class="card">
          <h3>🏫 Écoles à mettre à jour</h3>
          ${toUpdate ? `<div class="table-wrap" style="box-shadow:none"><table><tbody>${rows.filter((r) => !Number(r.preregistered) && r.version !== U.Remote.APP_VERSION).map((r) => `
            <tr><td>${U.esc(r.school_name || 'École')}</td><td style="text-align:right"><span class="badge warn">${U.esc(r.version || '?')}</span></td></tr>`).join('')}</tbody></table></div>`
          : '<p style="color:var(--ok);font-size:13px">✅ Toutes les écoles installées sont à jour.</p>'}
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>🗂️ Historique des publications</h3>
        ${releases.length ? `<div class="table-wrap" style="box-shadow:none"><table><tbody>${releases.map((a) => `
          <tr><td>🚀 ${U.esc(a.payload ? (JSON.parse(a.payload).version || '?') : '?')}</td><td style="text-align:right;font-size:11.5px;color:var(--muted)">${U.esc(since(a.created_at))}</td></tr>`).join('')}</tbody></table></div>`
        : '<p style="font-size:13px;color:var(--muted)">Aucune publication enregistrée.</p>'}
      </div>`;
    view.querySelector('#btn-updates-back').onclick = () => shell(view);
    view.querySelector('#btn-release-new').onclick = () => publishModal(view);
  }

  function publishModal(view) {
    const rows = lastData.rows || [];
    const box = U.el(`<div>
      <div class="field"><label>Version cible (ex. ${U.Remote.APP_VERSION})</label>
        <input name="version" value="${U.Remote.APP_VERSION}" style="width:100%"></div>
      <div class="field"><label>Notes de version (500 caractères max — affichées aux écoles)</label>
        <textarea name="notes" rows="4" maxlength="500" style="width:100%" placeholder="- Nouveautés…"></textarea></div>
      <div class="field"><label>Ciblage</label>
        <label style="display:block;font-size:13px"><input type="radio" name="mode" value="all" checked> Toutes les écoles</label>
        <label style="display:block;font-size:13px"><input type="radio" name="mode" value="trial"> Essais uniquement</label>
        <label style="display:block;font-size:13px"><input type="radio" name="mode" value="active"> Abonnements actifs</label>
        <label style="display:block;font-size:13px"><input type="radio" name="mode" value="expired"> Abonnements expirés</label>
        <label style="display:block;font-size:13px"><input type="radio" name="mode" value="versions_below"> Version antérieure à <input name="below" style="width:70px" placeholder="v67"></label>
      </div>
      <p id="release-impact" style="font-size:12.5px;color:var(--muted)"></p>
      <div class="form-actions">
        <button class="btn gold" data-go>🚀 Publier</button>
        <button class="btn secondary" data-cancel>Annuler</button>
      </div></div>`);
    const countImpact = () => {
      const mode = box.querySelector('input[name="mode"]:checked').value;
      const below = String(box.querySelector('[name="below"]').value || '').trim();
      let n = 0;
      if (mode === 'all') n = rows.length;
      else if (mode === 'trial') n = rows.filter((r) => ['essai', 'essai-fin', ''].includes(r.sub_state)).length;
      else if (mode === 'active') n = rows.filter((r) => ['actif', 'actif-fin'].includes(r.sub_state)).length;
      else if (mode === 'expired') n = rows.filter((r) => r.sub_state === 'expire').length;
      else if (mode === 'versions_below') n = rows.filter((r) => r.version && r.version !== 'pending' && String(r.version) < below).length;
      box.querySelector('#release-impact').innerHTML = `<b>${n}</b> école(s) seraient impactées${mode === 'versions_below' && !below ? ' — renseignez la version' : ''}.`;
    };
    box.querySelectorAll('input[name="mode"],[name="below"]').forEach((i) => { i.onchange = countImpact; i.oninput = countImpact; });
    countImpact();
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('[data-go]').onclick = async () => {
      const version = String(box.querySelector('[name="version"]').value || '').trim();
      const notes = String(box.querySelector('[name="notes"]').value || '').trim();
      const mode = box.querySelector('input[name="mode"]:checked').value;
      const below = String(box.querySelector('[name="below"]').value || '').trim();
      if (!version) { U.toast('Version requise', 'error'); return; }
      const target = mode === 'versions_below' ? { mode, value: below } : { mode };
      const n = rows.length ? (mode === 'all' ? rows.length : countFor(mode, rows, below)) : 0;
      U.confirmDialog(`🚀 Publier la mise à jour ${version} pour ${n} école(s) ? Les applications en ligne se mettront à jour automatiquement.`, async () => {
        try {
          const res = await fetch(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminKey: adminKey(), action: 'release_publish', target: 'all', version, notes, target })
          });
          const out = await res.json().catch(() => ({}));
          if (!res.ok || !out.ok) throw new Error(out.error || 'Erreur ' + res.status);
          U.closeModal();
          U.toast(`Release ${version} publié — ${out.published} école(s) ciblée(s)`, 'success');
          loadList(view).then(() => renderUpdates(view));
        } catch (e) { U.toast(e.message, 'error'); }
      });
    };
    function countFor(mode, list, below) {
      if (mode === 'all') return list.length;
      if (mode === 'trial') return list.filter((r) => ['essai', 'essai-fin', ''].includes(r.sub_state)).length;
      if (mode === 'active') return list.filter((r) => ['actif', 'actif-fin'].includes(r.sub_state)).length;
      if (mode === 'expired') return list.filter((r) => r.sub_state === 'expire').length;
      return list.filter((r) => r.version && r.version !== 'pending' && String(r.version) < below).length;
    }
    U.openModal('🚀 Publier une mise à jour', box);
  }

  /* ===================== v69 : assistant de création d'école (wizard partagé) ===================== */
  const REGIONS = ['Bamako', 'Kayes', 'Koulikoro', 'Sikasso', 'Ségou', 'Mopti', 'Gao', 'Tombouctou', 'Kidal', 'Ménaka', 'Taoudénit'];

  function newInstanceId() {
    return 'inst-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function wizardModal(view, onDone) {
    const data = { name: '', city: '', region: 'Bamako', type: 'Privé laïc', year: '', dirName: '', dirEmail: '', dirPhone: '', instanceId: newInstanceId() };
    try { data.year = DB.activeYear ? DB.activeYear() : new Date().getFullYear() + '/' + (new Date().getFullYear() + 1); } catch (e) { data.year = ''; }
    const ov = document.createElement('div');
    ov.id = 'super-wizard-overlay';
    ov.innerHTML = `
      <div class="wizard" role="dialog" aria-label="Assistant de création d'école">
        <div class="wizard-head">
          <h3 style="margin:0">🏫 Assistant — Créer une école</h3>
          <button class="btn small secondary" data-close aria-label="Fermer">✕</button>
        </div>
        <div class="stepper">
          <div class="step active" data-step-ind="1"><span class="n">1</span> École</div>
          <div class="step" data-step-ind="2"><span class="n">2</span> Google</div>
          <div class="step" data-step-ind="3"><span class="n">3</span> Directeur</div>
          <div class="step" data-step-ind="4"><span class="n">4</span> Kit</div>
        </div>
        <div class="wizard-body" id="wizard-body"></div>
      </div>`;
    document.body.appendChild(ov);
    ov.querySelector('[data-close]').onclick = () => { ov.remove(); if (onDone) onDone(false); };
    const body = ov.querySelector('#wizard-body');
    const ind = (n) => ov.querySelectorAll('.step').forEach((st) => st.classList.toggle('active', Number(st.dataset.stepInd) === n));

    function step1() {
      ind(1);
      body.innerHTML = `
        <div class="field"><label>Nom de l'école *</label><input name="name" value="${U.esc(data.name)}" placeholder="Complexe Scolaire …" style="width:100%"></div>
        <div class="form-grid">
          <div class="field"><label>Région</label><select name="region">${REGIONS.map((r) => `<option${r === data.region ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
          <div class="field"><label>Ville / quartier</label><input name="city" value="${U.esc(data.city)}" style="width:100%"></div>
        </div>
        <div class="form-grid">
          <div class="field"><label>Type</label><select name="type">
            ${['Privé laïc', 'Privé confessionnel', 'Communautaire'].map((t) => `<option${t === data.type ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="field"><label>Année scolaire</label><input name="year" value="${U.esc(data.year)}" placeholder="2026-2027" style="width:100%"></div>
        </div>
        <div class="form-actions"><button class="btn" data-next>Continuer →</button></div>`;
      body.querySelector('[data-next]').onclick = () => {
        data.name = String(body.querySelector('[name="name"]').value || '').trim();
        data.city = String(body.querySelector('[name="city"]').value || '').trim();
        data.region = body.querySelector('[name="region"]').value;
        data.type = body.querySelector('[name="type"]').value;
        data.year = String(body.querySelector('[name="year"]').value || '').trim();
        if (!data.name) { U.toast("Le nom de l'école est requis", 'error'); return; }
        step2();
      };
    }

    function step2() {
      ind(2);
      const gauthReady = !!(U.Google && U.Google.clientId && U.Google.clientId());
      body.innerHTML = gauthReady ? `
        <p style="font-size:13.5px">✅ La connexion Google est déjà configurée pour toute la plateforme.</p>
        <div class="form-actions"><button class="btn secondary" data-prev>← Retour</button><button class="btn" data-next>Continuer →</button></div>` : `
        <p style="font-size:13px;color:var(--muted)">La connexion Google n'est pas encore configurée. Vous pouvez le faire maintenant (une seule fois pour toutes les écoles) ou passer.</p>
        <div class="field"><label>ID client Google</label><input name="clientId" placeholder="1234….apps.googleusercontent.com" style="width:100%"></div>
        <div class="field"><label>Votre email Google (propriétaire)</label><input name="ownerEmail" type="email" placeholder="vous@gmail.com" style="width:100%"></div>
        <div class="field"><label>Clé d'administration (ADMIN_KEY)</label><input name="adminKey" type="password" style="width:100%"></div>
        <div class="form-actions">
          <button class="btn secondary" data-prev>← Retour</button>
          <button class="btn secondary" data-skip>Passer →</button>
          <button class="btn" data-save>💾 Enregistrer et continuer</button>
        </div>`;
      body.querySelector('[data-prev]').onclick = step1;
      if (gauthReady) { body.querySelector('[data-next]').onclick = step3; return; }
      body.querySelector('[data-skip]').onclick = step3;
      body.querySelector('[data-save]').onclick = async () => {
        const cid = String(body.querySelector('[name="clientId"]').value || '').trim();
        const own = String(body.querySelector('[name="ownerEmail"]').value || '').trim().toLowerCase();
        const key = String(body.querySelector('[name="adminKey"]').value || '').trim();
        if (!cid.endsWith('.apps.googleusercontent.com')) { U.toast("L'ID client doit se terminer par .apps.googleusercontent.com", 'error'); return; }
        try {
          const res = await fetch(API, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminKey: key, action: 'gauth', target: 'all', clientId: cid, ownerEmail: own })
          });
          const out = await res.json().catch(() => ({}));
          if (!res.ok || !out.ok) throw new Error(out.error || 'Clé refusée');
          try { localStorage.setItem('gs_gcid', cid); } catch (e) { /* stockage indisponible */ }
          U.toast('Connexion Google enregistrée sur le serveur', 'success');
          step3();
        } catch (e) { U.toast(e.message, 'error'); }
      };
    }

    function step3() {
      ind(3);
      body.innerHTML = `
        <div class="field"><label>Nom du directeur *</label><input name="dirName" value="${U.esc(data.dirName)}" style="width:100%"></div>
        <div class="field"><label>Email Google du directeur * (servira à se connecter)</label><input name="dirEmail" type="email" value="${U.esc(data.dirEmail)}" placeholder="directeur@gmail.com" style="width:100%"></div>
        <div class="field"><label>Téléphone (WhatsApp)</label><input name="dirPhone" value="${U.esc(data.dirPhone)}" placeholder="76 00 00 00" style="width:100%"></div>
        <div class="form-actions">
          <button class="btn secondary" data-prev>← Retour</button>
          <button class="btn" data-next>Créer l'école →</button>
        </div>`;
      body.querySelector('[data-prev]').onclick = step2;
      body.querySelector('[data-next]').onclick = () => {
        data.dirName = String(body.querySelector('[name="dirName"]').value || '').trim();
        data.dirEmail = String(body.querySelector('[name="dirEmail"]').value || '').trim().toLowerCase();
        data.dirPhone = String(body.querySelector('[name="dirPhone"]').value || '').trim();
        if (!data.dirName || !data.dirEmail) { U.toast('Nom et email Google du directeur requis', 'error'); return; }
        create();
      };
    }

    async function create() {
      try {
        const res = await fetch(API, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            adminKey: adminKey(), action: 'preregister_school', target: data.instanceId,
            instanceId: data.instanceId, name: data.name, city: data.city, region: data.region,
            type: data.type, year: data.year, directorName: data.dirName,
            directorEmail: data.dirEmail, directorPhone: data.dirPhone
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) throw new Error(out.error || 'Erreur ' + res.status);
        /* Création locale (visible dans « Mes écoles » sur cet appareil) */
        try {
          if (DB.createSchool && DB.createUser) {
            const id = DB.createSchool({ name: data.name, address: data.city });
            DB.createUser({
              name: data.dirName, username: data.dirEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'directeur',
              pass: '', role: 'directeur', schoolIds: [id], linkId: null, googleEmail: data.dirEmail
            });
            DB.audit('Création', `École « ${data.name} » pré-enregistrée (${data.region}) — directeur ${data.dirEmail}`);
            DB.savePlatform();
          }
        } catch (e) { /* création locale facultative */ }
        step4();
      } catch (e) { U.toast(e.message, 'error'); }
    }

    function step4() {
      ind(4);
      const kitUrl = location.origin + '/?inst=' + data.instanceId;
      body.innerHTML = `
        <div class="kit-sheet" id="kit-sheet">
          <div style="text-align:center;border-bottom:2px solid var(--gold);padding-bottom:10px;margin-bottom:12px">
            <div style="font-size:18px;font-weight:800">🎓 Kalanko Écoles — Kit d'installation</div>
            <div style="font-size:12.5px;color:var(--muted)">École « ${U.esc(data.name)} » — ${U.esc(data.region)}</div>
          </div>
          <table style="width:100%;font-size:13px;border-collapse:collapse">
            <tr><td style="padding:4px 0"><b>Directeur</b></td><td>${U.esc(data.dirName)}</td></tr>
            <tr><td style="padding:4px 0"><b>Email de connexion</b></td><td>${U.esc(data.dirEmail)}</td></tr>
            <tr><td style="padding:4px 0"><b>Adresse d'installation</b></td><td style="word-break:break-all"><code>${U.esc(kitUrl)}</code></td></tr>
          </table>
          <p style="font-size:12.5px;line-height:1.7;margin:10px 0 0">
            <b>Instructions (3 lignes) :</b><br>
            1. Sur le téléphone de l'école, ouvrez l'adresse ci-dessus (ou kalanko.com).<br>
            2. Touchez « Se connecter avec Google » et choisissez l'email du directeur.<br>
            3. L'école apparaît automatiquement dans la Console Super (badge 🆕 → 🟢).</p>
        </div>
        <div class="form-actions" style="margin-top:12px">
          <button class="btn secondary" data-print>🖨️ Imprimer le kit</button>
          <button class="btn secondary" data-copy>📋 Copier le lien</button>
          <button class="btn gold" data-finish>✅ Terminer — voir dans la Console</button>
        </div>`;
      body.querySelector('[data-print]').onclick = () => window.print();
      body.querySelector('[data-copy]').onclick = () => {
        if (navigator.clipboard) navigator.clipboard.writeText(kitUrl).then(() => U.toast("Lien d'installation copié", 'success'));
      };
      body.querySelector('[data-finish]').onclick = () => {
        ov.remove();
        U.toast(`École « ${data.name} » créée — visible immédiatement dans la Console 🆕`, 'success');
        if (onDone) onDone(true);
      };
    }

    step1();
  }

  function openWizard(view) {
    wizardModal(view, () => loadList(view));
  }

  window.Views = window.Views || {};
  /* Assistant partagé : utilisé par #/admin (bouton « Créer une école ») et #/super */
  Views.newSchoolWizard = function (onDone) {
    wizardModal(document.getElementById('view') || document.body, (ok) => {
      if (ok && onDone) onDone();
      if (!ok && onDone) onDone();
    });
  };

  Views.super = function (view) {
    if (adminKey()) renderDashboard(view);
    else loginCard(view);
  };
})();

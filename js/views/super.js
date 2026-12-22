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
  /* Données du dernier chargement (rapport hebdomadaire, graphiques) */
  let lastData = { rows: [], history: [] };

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
  function isOutdated(r) { return r.version && r.version !== U.Remote.APP_VERSION; }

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
      <div class="login-screen" style="min-height:80vh">
        <div class="login-card" style="max-width:520px">
          <div class="logo">🛰️</div>
          <h1>Console Super-utilisateur</h1>
          <p class="sub">Monitoring plateforme — écoles, abonnements, maintenance</p>
          <form id="super-login">
            <div class="field" style="margin-bottom:12px">
              <label>Clé d'administration</label>
              <input name="key" type="password" required placeholder="valeur de ADMIN_KEY" style="width:100%">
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
  function renderKpis(view, rows) {
    const box = view.querySelector('#super-kpis');
    if (!box) return;
    const online = rows.filter(isOnline).length;
    const active = rows.filter((r) => subGroup(r) === 'actif').length;
    const expiring = rows.filter((r) => subGroup(r) === 'expiring').length;
    const expired = rows.filter((r) => r.sub_state === 'expire').length;
    const students = rows.reduce((a, r) => a + (Number(r.students) || 0), 0);
    const revenue = rows.reduce((a, r) => a + (Number(r.revenue_month) || 0), 0);
    const outdated = rows.filter(isOutdated).length;
    box.innerHTML = `
      <div class="stat"><div class="ico green">🏫</div><div><div class="val" data-count="${rows.length}">0</div><div class="lbl">Écoles sur la plateforme</div></div></div>
      <div class="stat"><div class="ico ${online === rows.length ? 'green' : 'gold'}">📡</div><div><div class="val" data-count="${online}">0</div><div class="lbl">En ligne maintenant</div></div></div>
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
    if (!rows.length) { box.innerHTML = '<p style="color:var(--muted);font-size:13px">Aucune école enregistrée.</p>'; return; }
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
    rows.forEach((r) => {
      const name = r.school_name || 'École';
      if (r.sub_state === 'expire') alerts.push({ r, cls: 'danger', ico: '🔒', txt: `Abonnement expiré — saisie bloquée` });
      else if (subGroup(r) === 'expiring') alerts.push({ r, cls: 'warn', ico: '⏳', txt: `Abonnement expire bientôt${r.sub_until ? ' le ' + new Date(r.sub_until).toLocaleDateString('fr-FR') : ''}` });
      if (isOutdated(r)) alerts.push({ r, cls: 'warn', ico: '⬆️', txt: `Version ${r.version} obsolète (actuelle : ${U.Remote.APP_VERSION}) — l'alerte disparaîtra dès que l'école se connectera (60 s après ouverture)` });
      if (r.maintenance) alerts.push({ r, cls: 'danger', ico: '🛠️', txt: `En mode maintenance` });
      if (r.last_seen && (Date.now() - new Date(r.last_seen).getTime()) > 24 * 3600000) alerts.push({ r, cls: 'warn', ico: '📴', txt: `Aucun contact depuis ${since(r.last_seen)}` });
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
        ${a.cls === 'danger' && (a.r.sub_state === 'expire' || subGroup(a.r) === 'expiring') ? `<button class="btn small" data-sub="${a.r.instance_id}">💳 Renouveler</button>` : ''}
        ${isOutdated(a.r) ? `<button class="btn small" data-update="${a.r.instance_id}">⬆️ Mettre à jour</button>` : ''}
        ${a.r.maintenance ? `<button class="btn small secondary" data-repair="${a.r.instance_id}">🧹 Réparer</button>` : ''}
      </div>`).join('');
    bindRowActions(view, box);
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

  function applyTableFilters(view) {
    const tbody = view.querySelector('#super-tbody');
    if (!tbody || !tbody._rows) return;
    const rows = tbody._rows.filter(tableFilter);
    tbody.innerHTML = rows.map(rowHTML).join('');
    bindRowActions(view, tbody);
    const empty = view.querySelector('#super-empty');
    if (empty) empty.style.display = rows.length ? 'none' : '';
  }

  function rowHTML(r) {
    const online = isOnline(r);
    const flags = [
      r.message ? '<span class="badge info">📢 message</span>' : '',
      r.maintenance ? '<span class="badge danger">🛠️ maintenance</span>' : '',
      r.update_flag ? '<span class="badge warn">⬆️ màj demandée</span>' : ''
    ].filter(Boolean).join(' ');
    const cloud = r.cloud_key ? '<span class="badge ok">☁️</span>' : '';
    const hasFinance = Number(r.revenue_month) > 0 || Number(r.unpaid_total) > 0;
    const presence = Number(r.presence_rate);
    return `<tr>
      <td><b>${U.esc(r.school_name || 'École')}</b> ${cloud}<br><span style="font-size:11px;color:var(--muted)">${U.esc(r.instance_id)}</span></td>
      <td>${U.esc(r.promoteur || '—')}<br><span style="font-size:11px;color:var(--muted)">${U.esc(r.phone || '—')}</span></td>
      <td>${subBadge(r)}</td>
      <td>${r.students} él. · ${r.teachers} pers.<br><span style="font-size:11px;color:var(--muted)">${r.classes} classe(s)</span></td>
      <td>${hasFinance ? `<span style="font-weight:700;color:var(--ok)">${fcfa(r.revenue_month)}</span><br><span style="font-size:11px;color:var(--danger)">${Number(r.unpaid_total) > 0 ? '⚠️ ' + fcfa(r.unpaid_total) + ' impayés' : 'à jour'}</span>` : '<span class="badge muted">—</span>'}</td>
      <td>${presence >= 0 ? `<span class="badge ${presence >= 92 ? 'ok' : presence >= 80 ? 'warn' : 'danger'}">${presence}%</span>` : '<span class="badge muted">—</span>'}${Number(r.late_count) > 0 ? `<br><span style="font-size:11px;color:var(--warn)">${r.late_count} en retard</span>` : ''}</td>
      <td><span class="badge ${r.version === U.Remote.APP_VERSION ? 'ok' : 'warn'}">${U.esc(r.version || '?')}</span></td>
      <td>${U.esc(since(r.last_seen))}</td>
      <td>${online ? '<span class="badge ok">En ligne</span>' : '<span class="badge muted">Hors ligne</span>'}${flags ? '<br>' + flags : ''}</td>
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
      lastData = { rows, history: out.history || [] };
      renderKpis(view, rows);
      renderGrowth(view, lastData.history);
      renderHealth(view, rows);
      renderAlerts(view, rows);
      if (!rows.length) {
        list.innerHTML = `<div class="card empty"><div class="ico">🏫</div><p>Aucune installation enregistrée pour le moment.<br>
          Dès qu'un promoteur ouvre l'application en ligne, elle apparaît ici (60 s max).</p></div>`;
        return;
      }
      list.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>École</th><th>Promoteur</th><th>Abonnement</th><th>Effectifs</th><th>Recettes / impayés</th><th>Présence</th><th>Version</th><th>Dernier contact</th><th>Statut</th><th></th></tr></thead>
        <tbody id="super-tbody"></tbody>
      </table></div>
      <p id="super-empty" style="display:none;color:var(--muted);font-size:13px;padding:10px 4px">Aucune école ne correspond à ce filtre.</p>`;
      const tbody = view.querySelector('#super-tbody');
      tbody._rows = rows;
      applyTableFilters(view);
    } catch (e) {
      if (!silent) list.innerHTML = `<div class="card"><p style="color:var(--danger)">Console : ${U.esc(e.message)}</p></div>`;
    }
  }

  Views.super = function (view) {
    if (adminKey()) renderDashboard(view);
    else loginCard(view);
  };
})();

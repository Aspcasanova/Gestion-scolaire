/* 🛰️ Console Super-utilisateur (kalanko.com/#/super) — accessible de
   n'importe où avec la clé d'administration (variable ADMIN_KEY côté
   Cloudflare). Liste toutes les installations enregistrées (écoles créées),
   leur version, leur dernier contact, et permet les interventions à
   distance : message, mode maintenance, mise à jour forcée. */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const SS_KEY = 'kalanko_admin_key';
  const API = '/api/registry';

  const DEFAULT_PROM = "Bonjour 👋\nJe suis promoteur d'un établissement scolaire.\nJe souhaite créer mon école sur Kalanko Écoles (kalanko.com).\n\n🏫 Nom de l'école : \n📍 Ville / quartier : \n📞 Mon numéro : \n\n💰 Abonnement : 360 000 FCFA/an ou 30 000 FCFA/mois (1ʳᵉ année : + 100 000 FCFA d'installation et formation).\n📲 Dépôt : Orange Money / Wave — +223 90 90 36 29";
  const DEFAULT_DIR = "Bonjour 👋\nJe suis directeur d'une école.\nJe souhaite gérer mon école sur Kalanko Écoles (kalanko.com).\n\n🏫 Nom de l'école : \n📍 Ville / quartier : \n📞 Mon numéro : \n\n💰 Abonnement : 360 000 FCFA/an ou 30 000 FCFA/mois (1ʳᵉ année : + 100 000 FCFA d'installation et formation).\n📲 Dépôt : Orange Money / Wave — +223 90 90 36 29";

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
          <p class="sub">Écoles créées, maintenance et mises à jour à distance</p>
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
      const key = String(new FormData(e.target).get('key') || '').trim();
      try {
        const res = await fetch(API + '?admin=1&key=' + encodeURIComponent(key));
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) throw new Error(out.error || 'Clé refusée');
        sessionStorage.setItem(SS_KEY, key);
        renderDashboard(view);
      } catch (err) {
        U.toast('Console : ' + err.message, 'error');
      }
    });
  }

  function renderDashboard(view) {
    const cfg = (DB.platform().adminConfig = DB.platform().adminConfig || {});
    const msgProm = cfg.waMsgProm !== undefined ? cfg.waMsgProm : DEFAULT_PROM;
    const msgDir = cfg.waMsgDir !== undefined ? cfg.waMsgDir : DEFAULT_DIR;
    view.innerHTML = `
      <div class="page-head">
        <h2>🛰️ Écoles du groupe</h2>
        <div class="actions">
          <button class="btn secondary" id="btn-refresh">🔄 Actualiser</button>
          <button class="btn secondary" id="btn-msg-all">📢 Message à tous</button>
          <button class="btn danger" id="btn-maint-all">🛠️ Maintenance globale</button>
          <button class="btn gold" id="btn-update-all">⬆️ Forcer la mise à jour</button>
          <button class="btn secondary" id="btn-logout-super">⏻ Quitter</button>
        </div>
      </div>
      <p style="color:var(--muted);margin-top:-6px;font-size:13px">
        Chaque application installée se déclare et bat un heartbeat toutes les 60 s (connexion requise).
        « En ligne » = heartbeat il y a moins de 5 minutes.
      </p>
      <div class="card" style="margin-bottom:14px">
        <h3>📲 Liens d'invitation WhatsApp</h3>
        <p style="color:var(--muted);font-size:13px;margin-top:-4px">
          Renseignez votre numéro WhatsApp : les liens générés ouvrent une conversation avec vous,
          message pré-rempli. Partagez-les aux promoteurs et directeurs — ils créent leur école
          avec votre accompagnement direct.
        </p>
        <div class="form-actions">
          <input id="wa-number" placeholder="Votre numéro WhatsApp (ex. 76 00 00 00)" value="${U.esc(cfg.superWhatsapp || '')}" style="max-width:280px">
          <button class="btn" id="btn-wa-save">💾 Enregistrer</button>
        </div>
        ${cfg.superWhatsapp ? `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
          <div class="field"><label>Message promoteur</label><textarea id="wa-msg-prom" rows="5" style="width:100%">${U.esc(msgProm)}</textarea></div>
          <div class="field"><label>Message directeur</label><textarea id="wa-msg-dir" rows="5" style="width:100%">${U.esc(msgDir)}</textarea></div>
        </div>
        <div class="form-actions">
          <a class="btn secondary" target="_blank" rel="noopener" href="${waUrl(cfg.superWhatsapp, msgProm)}">🏫 Tester le lien promoteur</a>
          <button class="btn small secondary" data-copy-wa="prom">📋 Copier le lien promoteur</button>
          <a class="btn secondary" target="_blank" rel="noopener" href="${waUrl(cfg.superWhatsapp, msgDir)}">🎓 Tester le lien directeur</a>
          <button class="btn small secondary" data-copy-wa="dir">📋 Copier le lien directeur</button>
        </div>` : '<p style="font-size:12.5px;color:var(--muted)">Enregistrez votre numéro pour générer les liens et messages.</p>'}
      </div>
      <div id="super-list"><div class="card"><p>Chargement…</p></div></div>`;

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
      renderDashboard(view);
    };
    view.querySelectorAll('[data-copy-wa]').forEach((b) => {
      b.onclick = () => {
        const url = waUrl(cfg.superWhatsapp, b.dataset.copyWa === 'prom' ? msgProm : msgDir);
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => U.toast('Lien copié — collez-le dans WhatsApp', 'success'));
        else U.toast('Copie non supportée sur ce navigateur', 'error');
      };
    });


    view.querySelector('#btn-logout-super').onclick = () => {
      sessionStorage.removeItem(SS_KEY);
      loginCard(view);
    };
    view.querySelector('#btn-refresh').onclick = () => loadList(view);

    view.querySelector('#btn-msg-all').onclick = () => promptMessage(view, 'all');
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

    loadList(view);
    const timer = setInterval(() => {
      if (!document.body.contains(view)) { clearInterval(timer); return; }
      loadList(view, true);
    }, 30000);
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

  async function loadList(view, silent) {
    const list = view.querySelector('#super-list');
    if (!list) return;
    try {
      const res = await fetch(API + '?admin=1&key=' + encodeURIComponent(adminKey()));
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error || 'Erreur HTTP ' + res.status);
      const rows = out.instances || [];
      if (!rows.length) {
        list.innerHTML = `<div class="card empty"><div class="ico">🏫</div><p>Aucune installation enregistrée pour le moment.<br>
          Dès qu'un promoteur ouvre l'application en ligne, elle apparaît ici (60 s max).</p></div>`;
        return;
      }
      list.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>École</th><th>Promoteur</th><th>Contact</th><th>Abonnement</th><th>Effectifs</th><th>Version</th><th>Dernier contact</th><th>Statut</th><th></th></tr></thead>
        <tbody>${rows.map((r) => {
          const online = r.last_seen && (Date.now() - new Date(r.last_seen).getTime()) < 5 * 60000;
          const flags = [
            r.message ? '<span class="badge info">📢 message</span>' : '',
            r.maintenance ? '<span class="badge danger">🛠️ maintenance</span>' : '',
            r.update_flag ? '<span class="badge warn">⬆️ màj demandée</span>' : ''
          ].filter(Boolean).join(' ');
          const cloud = r.cloud_key ? '<span class="badge ok">☁️</span>' : '';
          return `<tr>
            <td><b>${U.esc(r.school_name || 'École')}</b> ${cloud}<br><span style="font-size:11px;color:var(--muted)">${U.esc(r.instance_id)}</span></td>
            <td>${U.esc(r.promoteur || '—')}</td>
            <td>${U.esc(r.phone || '—')}</td>
            <td>${subBadge(r)}</td>
            <td>${r.students} él. · ${r.teachers} pers. · ${r.classes} cl.</td>
            <td><span class="badge ${r.version === U.Remote.APP_VERSION ? 'ok' : 'warn'}">${U.esc(r.version || '?')}</span></td>
            <td>${U.esc(since(r.last_seen))}</td>
            <td>${online ? '<span class="badge ok">En ligne</span>' : '<span class="badge muted">Hors ligne</span>'}${flags ? '<br>' + flags : ''}</td>
            <td><div class="actions-cell">
              <button class="btn small secondary" data-msg="${r.instance_id}" title="Message">📢</button>
              <button class="btn small ${r.maintenance ? 'gold' : 'danger'}" data-maint="${r.instance_id}" data-on="${r.maintenance ? 0 : 1}" title="${r.maintenance ? 'Désactiver la maintenance' : 'Mode maintenance'}">🛠️</button>
              <button class="btn small secondary" data-update="${r.instance_id}" title="Forcer la mise à jour">⬆️</button>
              <button class="btn small secondary" data-repair="${r.instance_id}" title="Réparer : effacer message, maintenance et mise à jour de CETTE école uniquement">🧹</button>
              <button class="btn small secondary" data-sub="${r.instance_id}" title="Abonnement">💳</button>
              <button class="btn small danger" data-del="${r.instance_id}" title="Retirer du registre">🗑️</button>
            </div></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;

      list.querySelectorAll('[data-msg]').forEach((b) => { b.onclick = () => promptMessage(view, b.dataset.msg); });
      list.querySelectorAll('[data-maint]').forEach((b) => {
        b.onclick = async () => {
          try {
            await action(b.dataset.maint, 'maintenance', { on: b.dataset.on === '1' });
            U.toast(b.dataset.on === '1' ? 'Maintenance activée' : 'Maintenance désactivée', 'success');
            loadList(view);
          } catch (e) { U.toast(e.message, 'error'); }
        };
      });
      list.querySelectorAll('[data-update]').forEach((b) => {
        b.onclick = () => {
          U.confirmDialog("⬆️ Forcer la mise à jour de cette installation ? Elle rechargera automatiquement avec la dernière version.", async () => {
            try { await action(b.dataset.update, 'update'); U.toast('Mise à jour déclenchée', 'success'); loadList(view); }
            catch (e) { U.toast(e.message, 'error'); }
          });
        };
      });
      list.querySelectorAll('[data-repair]').forEach((b) => {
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
      list.querySelectorAll('[data-sub]').forEach((b) => { b.onclick = () => subModal(view, b.dataset.sub); });
      list.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          U.confirmDialog('Retirer cette installation du registre ? (données de l\'école intactes)', async () => {
            try { await action(b.dataset.del, 'delete'); U.toast('Retirée du registre', 'success'); loadList(view); }
            catch (e) { U.toast(e.message, 'error'); }
          });
        };
      });
    } catch (e) {
      if (!silent) list.innerHTML = `<div class="card"><p style="color:var(--danger)">Console : ${U.esc(e.message)}</p></div>`;
    }
  }

  Views.super = function (view) {
    if (adminKey()) renderDashboard(view);
    else loginCard(view);
  };
})();

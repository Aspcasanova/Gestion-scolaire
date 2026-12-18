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
      <div id="super-list"><div class="card"><p>Chargement…</p></div></div>`;

    view.querySelector('#btn-logout-super').onclick = () => {
      sessionStorage.removeItem(SS_KEY);
      render(view);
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
        <thead><tr><th>École</th><th>Promoteur</th><th>Contact</th><th>Effectifs</th><th>Version</th><th>Dernier contact</th><th>Statut</th><th></th></tr></thead>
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
            <td>${r.students} él. · ${r.teachers} pers. · ${r.classes} cl.</td>
            <td><span class="badge ${r.version === U.Remote.APP_VERSION ? 'ok' : 'warn'}">${U.esc(r.version || '?')}</span></td>
            <td>${U.esc(since(r.last_seen))}</td>
            <td>${online ? '<span class="badge ok">En ligne</span>' : '<span class="badge muted">Hors ligne</span>'}${flags ? '<br>' + flags : ''}</td>
            <td><div class="actions-cell">
              <button class="btn small secondary" data-msg="${r.instance_id}" title="Message">📢</button>
              <button class="btn small ${r.maintenance ? 'gold' : 'danger'}" data-maint="${r.instance_id}" data-on="${r.maintenance ? 0 : 1}" title="${r.maintenance ? 'Désactiver la maintenance' : 'Mode maintenance'}">🛠️</button>
              <button class="btn small secondary" data-update="${r.instance_id}" title="Forcer la mise à jour">⬆️</button>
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

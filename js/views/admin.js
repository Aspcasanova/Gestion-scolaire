/* Portail Super Admin (kalanko.com/#/admin) : création et supervision des
   écoles du groupe. Connexion par compte Google (Google Identity Services)
   ou accès direct du promoteur. Le premier compte Google à se connecter
   devient le compte propriétaire. */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const SS_KEY = 'kalanko_admin_email';

  function config() {
    const p = DB.platform();
    p.adminConfig = p.adminConfig || { clientId: '', ownerEmail: '', emails: [] };
    p.adminConfig.emails = p.adminConfig.emails || [];
    return p.adminConfig;
  }

  function isPromoteur() {
    const u = App.currentUser();
    return !!u && u.role === 'promoteur';
  }

  function googleEmail() { return sessionStorage.getItem(SS_KEY) || ''; }

  function hasAccess() { return isPromoteur() || !!googleEmail(); }

  function handleCredential(payload, cfg, onOk) {
    const email = (payload.email || '').toLowerCase();
    if (!email) { U.toast('Aucun email reçu de Google', 'error'); return; }
    const serverOwner = String((U.Google && U.Google.ownerEmail && U.Google.ownerEmail()) || '').toLowerCase();
    if (serverOwner && email === serverOwner && !cfg.ownerEmail) {
      cfg.ownerEmail = serverOwner;
      DB.savePlatform();
    }
    if (!cfg.ownerEmail) {
      cfg.ownerEmail = email;
      DB.savePlatform();
      DB.audit('Sécurité', `Portail Super Admin : compte propriétaire initialisé (${email})`);
      sessionStorage.setItem(SS_KEY, email);
      U.toast(`Compte propriétaire enregistré : ${email}`, 'success');
      onOk();
      return;
    }
    const allowed = [cfg.ownerEmail, (U.Google && U.Google.ownerEmail && U.Google.ownerEmail()) || ''].concat(cfg.emails).map((e) => String(e).toLowerCase());
    if (allowed.indexOf(email) === -1) {
      DB.audit('Sécurité', `Tentative d'accès au portail admin refusée : ${email}`);
      U.toast(`Le compte ${email} n'est pas autorisé sur ce portail`, 'error');
      return;
    }
    sessionStorage.setItem(SS_KEY, email);
    onOk();
  }

  function mountGoogle(mount, cfg, onOk) {
    U.Google.button(mount, (payload) => handleCredential(payload, cfg, onOk))
      .catch((e) => { mount.innerHTML = `<p class="empty">${U.esc(e.message)}</p>`; });
  }

  function setupCard(view) {
    const cfg = config();
    view.innerHTML = `
      <div class="portal-login" style="min-height:80vh">
        <div class="portal-login-card ${!(U.Google.clientId() || cfg.clientId) ? 'portal-login-card-wide' : ''}">
          <div class="portal-badge">🛡️</div>
          <p class="portal-eyebrow">Administration</p>
          <h1>Portail Super Admin</h1>
          <p class="sub">Création et supervision des établissements du groupe</p>
          ${(U.Google.clientId() || cfg.clientId) ? `
            <p style="margin:10px 0">Connectez-vous avec votre compte Google autorisé :</p>
            <div id="gsi-mount" style="display:flex;justify-content:center;margin:14px 0"></div>
          ` : `
            <div class="card admin-config-card" style="text-align:left;margin-top:10px">
              <h3 style="margin-top:0">⚙️ Configuration (une seule fois)</h3>
              <ol style="font-size:13px;line-height:1.7;padding-left:18px">
                <li>Ouvrez <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">console.cloud.google.com → Identifiants</a></li>
                <li>Créez un projet (ou utilisez-en un), puis <b>Créer des identifiants → ID client OAuth → Application Web</b></li>
                <li>Dans « Origines JavaScript autorisées », ajoutez : <code>https://kalanko.com</code></li>
                <li>Copiez l'ID client ci-dessous (il se termine par <code>.apps.googleusercontent.com</code>)</li>
              </ol>
              <form id="admin-setup">
                <div class="field"><label>ID client Google</label><input name="clientId" placeholder="1234….apps.googleusercontent.com" required style="width:100%"></div>
                <div class="field"><label>Votre email Google (propriétaire)</label><input name="ownerEmail" type="email" placeholder="vous@gmail.com" required style="width:100%"></div>
                <div class="field"><label>Clé d'administration (ADMIN_KEY) — active le bouton sur <b>tous</b> les appareils</label>
                  <input name="adminKey" type="password" placeholder="valeur de ADMIN_KEY (Cloudflare)" style="width:100%">
                  <small style="color:var(--muted);font-size:11.5px">Sans la clé : activation sur cet appareil seulement. Avec la clé : l'ID est enregistré sur le serveur et le bouton « Se connecter » fonctionne partout, sans reconfiguration.</small>
                </div>
                <button class="btn" style="width:100%;justify-content:center">Activer la connexion Google</button>
              </form>
            </div>
          `}
          <p class="login-hint">Le compte Google reste la seule clé de ce portail.<br>Le directeur utilise l'application avec son identifiant habituel.</p>
          <p style="font-size:12px"><a href="#/" style="color:var(--primary)">← Retour à la connexion</a></p>
        </div>
      </div>`;
    const form = view.querySelector('#admin-setup');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const clientId = String(fd.get('clientId')).trim();
        if (!clientId.endsWith('.apps.googleusercontent.com')) {
          U.toast("L'ID client doit se terminer par .apps.googleusercontent.com", 'error');
          return;
        }
        cfg.clientId = clientId;
        cfg.ownerEmail = String(fd.get('ownerEmail')).trim().toLowerCase();
        DB.savePlatform();
        try { localStorage.setItem('gs_gcid', clientId); } catch (e) { /* stockage indisponible */ }
        DB.audit('Modification', 'Portail Super Admin : connexion Google configurée');
        const adminKey = String(fd.get('adminKey') || '').trim();
        if (adminKey) {
          fetch('/api/registry', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminKey, action: 'gauth', target: 'all', clientId, ownerEmail: cfg.ownerEmail })
          }).then((r) => r.json().catch(() => ({}))).then((out) => {
            if (out && out.ok) {
              U.toast('Connexion Google activée et enregistrée sur le serveur : le bouton fonctionne sur tous les appareils', 'success');
            } else {
              U.toast('Activation locale réussie, mais enregistrement serveur refusé : ' + ((out && out.error) || 'clé incorrecte ?') + ' — réessayez avec la clé ADMIN_KEY', 'error');
            }
          }).catch(() => U.toast('Activation locale réussie (serveur injoignable — hors ligne ?)', 'error'));
        } else {
          U.toast('Connexion Google activée sur cet appareil. Renseignez la clé ADMIN_KEY pour l\'activer sur tous les appareils.', 'success');
        }
        Views.admin(view);
      });
    } else {
      mountGoogle(view.querySelector('#gsi-mount'), cfg, () => Views.admin(view));
    }
  }

  function folderButtons(id, render) {
    return `
      <button class="btn small secondary" data-folder="${id}" title="Créer le dossier structuré de l'école sur cette machine">📁 Dossier</button>
      <button class="btn small secondary" data-sync="${id}" title="Mettre à jour les fichiers du dossier">🔄 Sync</button>`;
  }

  function bindFolderButtons(view, render) {
    view.querySelectorAll('[data-folder]').forEach((b) => {
      b.onclick = () => {
        U.SchoolFolder.open(b.dataset.folder).then((r) => {
          if (r && r.fallback) return;
          U.toast(`Dossier « ${r.name} » créé — ${r.files} fichiers écrits`, 'success');
          DB.audit('Modification', `Dossier structuré créé pour « ${App.schoolName(b.dataset.folder)} »`);
        }).catch((e) => { if (e && e.name !== 'AbortError') U.toast('Dossier : ' + e.message, 'error'); });
      };
    });
    view.querySelectorAll('[data-sync]').forEach((b) => {
      b.onclick = () => {
        U.SchoolFolder.resync(b.dataset.sync).then((r) => {
          if (r && r.fallback) return;
          U.toast(`Dossier « ${r.name} » synchronisé (${r.files} fichiers)`, 'success');
        }).catch((e) => { if (e && e.name !== 'AbortError') U.toast('Synchronisation : ' + e.message, 'error'); });
      };
    });
  }

  function askFolder(id, onSkip) {
    const name = App.schoolName(id);
    const box = U.el(`<div>
      <p style="margin-bottom:14px">🏫 « ${U.esc(name)} » créée.<br>📁 Créer maintenant son dossier structuré sur cette machine (Élèves, Personnel, Finances, Notes, Sauvegardes, Historique) ?</p>
      <div class="form-actions">
        <button class="btn" data-yes>📁 Créer le dossier</button>
        <button class="btn secondary" data-no>Plus tard</button>
      </div></div>`);
    box.querySelector('[data-yes]').onclick = () => {
      U.closeModal();
      U.SchoolFolder.open(id).then((r) => {
        if (r && r.fallback) return;
        U.toast(`Dossier « ${r.name} » créé — ${r.files} fichiers`, 'success');
        DB.audit('Modification', `Dossier structuré créé pour « ${name} »`);
      }).catch((e) => { if (e && e.name !== 'AbortError') U.toast('Dossier : ' + e.message, 'error'); });
      onSkip();
    };
    box.querySelector('[data-no]').onclick = () => { U.closeModal(); onSkip(); };
    U.openModal("Dossier de l'établissement", box);
  }

  function renderDashboard(view) {
    const cfg = config();
    const schools = DB.schools();
    const email = googleEmail() || (App.currentUser() ? App.currentUser().name : '');
    const internal = Views.etablissements && Views.etablissements._internal;
    if (!internal) { view.innerHTML = '<div class="card">Erreur de chargement du module établissements.</div>'; return; }

    view.innerHTML = `
      <div class="page-head">
        <h2>🛡️ Portail Super Admin</h2>
        <div class="actions">
          ${isPromoteur() ? '<button class="btn secondary" id="btn-manage">🌐 Portail promoteur</button>' : ''}
          ${googleEmail() ? '<button class="btn secondary" id="btn-logout-admin">⏻ Quitter</button>' : ''}
          <button class="btn gold" id="btn-school">🏫 Créer une école</button>
        </div>
      </div>
      <p style="color:var(--muted);margin-top:-6px">Connecté : <b>${U.esc(email)}</b>${cfg.ownerEmail ? ` · propriétaire : ${U.esc(cfg.ownerEmail)}` : ''}</p>
      <p style="color:var(--muted);font-size:13px">Cet écran sert à <b>installer une école</b> (création, premier accès, dossier structuré).<br>Les chiffres en direct du groupe (élèves, recettes, abonnements) sont dans la <a href="#/super" style="color:var(--primary)">🛰️ Console Super</a>.</p>

      ${schools.map((s) => {
        const st = internal.schoolStats(s.id);
        const hasUsers = DB.users().some((u) => (u.schoolIds || []).includes(s.id));
        return `<div class="card">
          <h3>🏫 ${U.esc(App.schoolName(s.id))}
            <span class="badge ${s.status === 'active' ? 'ok' : 'danger'}">${s.status === 'active' ? 'Actif' : 'Suspendu'}</span>
          </h3>
          <div class="moyenne-box">
            <div class="m-item"><div class="v">${st.students}</div><div class="l">Élèves</div></div>
            <div class="m-item"><div class="v">${st.classes}</div><div class="l">Classes</div></div>
            <div class="m-item"><div class="v">${st.teachers}</div><div class="l">Personnel</div></div>
          </div>
          <div class="form-actions">
            ${hasUsers ? '' : '<button class="btn small" data-access="' + s.id + '">👤 Créer le premier accès</button>'}
            ${folderButtons(s.id, () => renderDashboard(view))}
            ${isPromoteur() ? '<button class="btn small" data-open="' + s.id + '">📂 Ouvrir</button>' : ''}
          </div>
        </div>`;
      }).join('')}

      <div class="card">
        <h3>👥 Comptes Google autorisés</h3>
        <p style="color:var(--muted);font-size:13px">Seuls ces comptes peuvent ouvrir ce portail. Propriétaire : <b>${U.esc(cfg.ownerEmail || 'non défini')}</b></p>
        <div id="emails-list">${cfg.emails.length ? cfg.emails.map((e) => `
          <span class="badge info" style="margin:2px">${U.esc(e)} <button class="icon-btn" data-rm-email="${U.esc(e)}" title="Retirer">✕</button></span>`).join('') : '<span style="color:var(--muted);font-size:13px">Aucun autre compte.</span>'}
        </div>
        <form id="add-email" class="form-actions" style="margin-top:8px">
          <input name="email" type="email" placeholder="nouveau@gmail.com" required style="max-width:260px">
          <button class="btn small">➕ Autoriser</button>
        </form>
      </div>`;

    if (window.Charts && Charts.animateCounters) Charts.animateCounters(view);

    view.querySelector('#btn-school').onclick = () => {
      if (Views.newSchoolWizard) {
        Views.newSchoolWizard((ok) => { if (ok) renderDashboard(view); });
      } else internal.createSchoolForm((id) => askFolder(id, () => renderDashboard(view)));
    };

    const manageBtn = view.querySelector('#btn-manage');
    if (manageBtn) manageBtn.onclick = () => { location.hash = '#/etablissements'; };
    const outBtn = view.querySelector('#btn-logout-admin');
    if (outBtn) outBtn.onclick = () => { sessionStorage.removeItem(SS_KEY); Views.admin(view); };

    view.querySelectorAll('[data-access]').forEach((b) => {
      b.onclick = () => internal.createAccessForm(() => renderDashboard(view));
    });
    view.querySelectorAll('[data-open]').forEach((b) => {
      b.onclick = () => {
        DB.setActiveSchool(b.dataset.open);
        App.renderApp();
        App.navigate('dashboard');
      };
    });
    bindFolderButtons(view, () => renderDashboard(view));

    view.querySelectorAll('[data-rm-email]').forEach((b) => {
      b.onclick = () => {
        const i = cfg.emails.indexOf(b.dataset.rmEmail);
        if (i >= 0) { cfg.emails.splice(i, 1); DB.savePlatform(); renderDashboard(view); }
      };
    });
    view.querySelector('#add-email').addEventListener('submit', (e) => {
      e.preventDefault();
      const email = String(new FormData(e.target).get('email') || '').trim().toLowerCase();
      if (email && cfg.emails.indexOf(email) === -1) {
        cfg.emails.push(email);
        DB.savePlatform();
        U.toast(`${email} autorisé`, 'success');
        renderDashboard(view);
      }
    });
  }

  Views.admin = function (view) {
    if (hasAccess()) renderDashboard(view);
    else setupCard(view);
  };
})();

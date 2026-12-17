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

  function decodeJwt(token) {
    const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(Array.from(atob(b64)).map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
  }

  function loadGis() {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.id) return resolve();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Chargement Google impossible (hors ligne ?)'));
      document.head.appendChild(s);
    });
  }

  function handleCredential(payload, cfg, onOk) {
    const email = (payload.email || '').toLowerCase();
    if (!email) { U.toast('Aucun email reçu de Google', 'error'); return; }
    if (!cfg.ownerEmail) {
      cfg.ownerEmail = email;
      DB.savePlatform();
      DB.audit('Sécurité', `Portail Super Admin : compte propriétaire initialisé (${email})`);
      sessionStorage.setItem(SS_KEY, email);
      U.toast(`Compte propriétaire enregistré : ${email}`, 'success');
      onOk();
      return;
    }
    const allowed = [cfg.ownerEmail].concat(cfg.emails).map((e) => String(e).toLowerCase());
    if (allowed.indexOf(email) === -1) {
      DB.audit('Sécurité', `Tentative d'accès au portail admin refusée : ${email}`);
      U.toast(`Le compte ${email} n'est pas autorisé sur ce portail`, 'error');
      return;
    }
    sessionStorage.setItem(SS_KEY, email);
    onOk();
  }

  function mountGoogle(mount, cfg, onOk) {
    loadGis().then(() => {
      if (!window.google || !window.google.accounts) { mount.innerHTML = '<p class="empty">Google indisponible — vérifiez votre connexion.</p>'; return; }
      window.google.accounts.id.initialize({
        client_id: cfg.clientId,
        callback: (resp) => {
          try { handleCredential(decodeJwt(resp.credential), cfg, onOk); }
          catch (e) { U.toast('Connexion Google illisible', 'error'); }
        }
      });
      window.google.accounts.id.renderButton(mount, { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'fr', width: 280 });
    }).catch((e) => { mount.innerHTML = `<p class="empty">${U.esc(e.message)}</p>`; });
  }

  function setupCard(view) {
    const cfg = config();
    view.innerHTML = `
      <div class="login-screen" style="min-height:80vh">
        <div class="login-card" style="max-width:560px">
          <div class="logo">🛡️</div>
          <h1>Portail Super Admin</h1>
          <p class="sub">Création et supervision des établissements du groupe</p>
          ${cfg.clientId ? `
            <p style="margin:10px 0">Connectez-vous avec votre compte Google autorisé :</p>
            <div id="gsi-mount" style="display:flex;justify-content:center;margin:14px 0"></div>
          ` : `
            <div class="card" style="text-align:left;margin-top:10px">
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
        cfg.clientId = String(fd.get('clientId')).trim();
        cfg.ownerEmail = String(fd.get('ownerEmail')).trim().toLowerCase();
        DB.savePlatform();
        DB.audit('Modification', 'Portail Super Admin : connexion Google configurée');
        U.toast('Connexion Google activée', 'success');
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

    const totals = schools.reduce((acc, s) => {
      const st = internal.schoolStats(s.id);
      acc.students += st.students; acc.revenue += st.revenue; acc.balance += st.balance;
      return acc;
    }, { students: 0, revenue: 0, balance: 0 });
    const activeCount = schools.filter((s) => s.status === 'active').length;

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

      <div class="grid-stats">
        <div class="stat"><div class="ico green">🏫</div><div><div class="val" data-count="${schools.length}">0</div><div class="lbl">Établissements (${activeCount} actifs)</div></div></div>
        <div class="stat"><div class="ico blue">🧑‍🎓</div><div><div class="val" data-count="${totals.students}">0</div><div class="lbl">Élèves (groupe)</div></div></div>
        <div class="stat"><div class="ico gold">💰</div><div><div class="val" data-count="${totals.revenue}" data-suffix=" F">0</div><div class="lbl">Recettes globales</div></div></div>
        <div class="stat"><div class="ico green">🏦</div><div><div class="val" data-count="${totals.balance}" data-suffix=" F">0</div><div class="lbl">Solde consolidé</div></div></div>
      </div>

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
            <div class="m-item"><div class="v" style="font-size:15px">${U.fcfa(st.revenue)}</div><div class="l">Recettes</div></div>
          </div>
          <div class="form-actions">
            ${hasUsers ? '' : '<button class="btn small" data-access="' + s.id + '">👤 Créer le premier accès</button>'}
            ${folderButtons(s.id, render)}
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

    view.querySelector('#btn-school').onclick = () => internal.createSchoolForm((id) => askFolder(id, () => renderDashboard(view)));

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
    bindFolderButtons(view, render);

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

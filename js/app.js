/* Cœur de l'application : authentification multi-écoles, routeur, mise en page. */
(function () {
  'use strict';

  const ALL = ['promoteur', 'directeur', 'comptable', 'enseignant', 'surveillant'];
  const FINANCE = ['promoteur', 'directeur', 'comptable'];
  const DIRECTION = ['promoteur', 'directeur'];

  /* Session unique : jeton de la session ouverte dans cette fenêtre */
  let mySessionToken = null;
  let watcherStarted = false;

  const ROUTES = {
    'dashboard': { title: 'Tableau de bord', ico: '📊', render: () => Views.dashboard, roles: ALL },
    'eleves': { title: 'Élèves', ico: '🧑‍🎓', render: () => Views.students, roles: ALL },
    'enseignants': { title: 'Enseignants', ico: '👨‍🏫', render: () => Views.teachers, roles: DIRECTION },
    'personnel': { title: 'Personnel', ico: '🧑‍💼', render: () => Views.staff, roles: DIRECTION },
    'classes': { title: 'Classes & Matières', ico: '🏫', render: () => Views.classes, roles: [...DIRECTION, 'enseignant'] },
    'notes': { title: 'Notes & Bulletins', ico: '📝', render: () => Views.grades, roles: [...DIRECTION, 'enseignant'] },
    'presences': { title: 'Présences', ico: '✅', render: () => Views.attendance, roles: [...DIRECTION, 'enseignant', 'surveillant'] },
    'paiements': { title: 'Paiements', ico: '💰', render: () => Views.payments, roles: FINANCE },
    'salaires': { title: 'Salaires', ico: '💵', render: () => Views.salaries, roles: DIRECTION },
    'emploi': { title: 'Emploi du temps', ico: '🕐', render: () => Views.timetable, roles: [...DIRECTION, 'enseignant', 'surveillant'] },
    'cartes': { title: 'Cartes scolaires', ico: '🪪', render: () => Views.idcards, roles: [...DIRECTION, 'surveillant'] },
    'parametres': { title: 'Paramètres', ico: '⚙️', render: () => Views.settings, roles: DIRECTION },
    'journal': { title: 'Historique', ico: '📜', render: () => Views.journal, roles: DIRECTION },
    'etablissements': { title: 'Mes établissements', ico: '🌐', render: () => Views.etablissements, roles: ['promoteur'] },
    'admin': { title: 'Super Admin', ico: '🛡️', render: () => Views.admin, roles: ALL, hidden: true },
    'super': { title: 'Console Super', ico: '🛰️', render: () => Views.super, roles: ALL, hidden: true }
  };

  const MOBILE_NAV = ['dashboard', 'eleves', 'notes', 'presences', 'paiements'];
  const ROLE_LABELS = {
    promoteur: 'Promoteur', directeur: 'Directeur', comptable: 'Comptable',
    enseignant: 'Enseignant', surveillant: 'Surveillant'
  };

  function currentUser() { return DB.getSession(); }

  function allowedSchools() {
    return DB.allowedSchools(currentUser());
  }

  function schoolName(id) {
    const meta = DB.schools().find((s) => s.id === id);
    const data = DB.loadSchool(id);
    return (data.settings && data.settings.schoolName) || (meta && meta.name) || id;
  }

  /* ---------- Connexion ---------- */
  function renderLogin() {
    const wrap = document.getElementById('app');
    const hasGoogle = !!U.Google.clientId();
    const superWa = (DB.platform().adminConfig || {}).superWhatsapp || '';
    wrap.innerHTML = `
      <div class="login-screen">
        <div class="login-card">
          <div class="logo">🎓</div>
          <h1>Kalanko Écoles</h1>
          <p class="sub">Plateforme de gestion scolaire multi-établissements</p>
          ${hasGoogle ? `
            <div id="gsi-login" style="display:flex;justify-content:center;margin:10px 0"></div>
            <p style="text-align:center;font-size:12.5px;color:var(--muted)">
              Connectez-vous avec le compte Google rattaché par le promoteur.
            </p>
            <p style="text-align:center;margin:6px 0">
              <a href="#" id="toggle-form" style="font-size:12px;color:var(--muted)">Utiliser un identifiant / code d'activation</a>
            </p>
            <form id="login-form" style="display:none">
              <div class="field" style="margin-bottom:10px">
                <label>Identifiant</label>
                <input name="username" autocomplete="username" required>
              </div>
              <div class="field" style="margin-bottom:14px">
                <label>Mot de passe</label>
                <input name="pass" type="password" autocomplete="current-password" required>
              </div>
              <button class="btn" style="width:100%;justify-content:center">Se connecter</button>
            </form>
          ` : `
            <form id="login-form">
              <div class="field" style="margin-bottom:10px">
                <label>Identifiant</label>
                <input name="username" autocomplete="username" required>
              </div>
              <div class="field" style="margin-bottom:14px">
                <label>Mot de passe</label>
                <input name="pass" type="password" autocomplete="current-password" required>
              </div>
              <button class="btn" style="width:100%;justify-content:center">Se connecter</button>
            </form>
            <p class="login-hint">
              Démo : <b>promoteur / promoteur123</b> · <b>directeur / directeur123</b><br>
              comptable / compta123 · enseignant / prof123 · surveillant / surv123
            </p>
          `}
          ${superWa ? `<p style="text-align:center;margin:8px 0 0"><a href="#" id="wa-promo-request" style="font-size:12.5px">🏫 Vous êtes promoteur ou directeur ? Créez / migrez votre école via WhatsApp</a></p>` : ''}
          <p style="text-align:center;margin:6px 0 0"><a href="#/admin" style="font-size:12px;color:var(--muted)">🛡️ Portail Super Admin</a> · <a href="#/super" style="font-size:12px;color:var(--muted)">🛰️ Console Super</a></p>
          <p style="text-align:center;margin:8px 0 0;font-size:11px;color:var(--muted)">Version ${U.Remote ? U.Remote.APP_VERSION : '?'}</p>
        </div>
      </div>`;
    wrap.querySelector('#login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const username = String(fd.get('username')).trim();
      const pending = DB.users().find(
        (u) => u.username === username && !u.pass && u.setupCode
      );
      if (pending) { renderActivate(pending); return; }
      const user = DB.users().find(
        (u) => u.username === username && u.pass === String(fd.get('pass'))
      );
      if (!user) { U.toast('Identifiant ou mot de passe incorrect', 'error'); return; }
      finishLogin(user);
    });

    const gsiMount = wrap.querySelector('#gsi-login');
    if (gsiMount) {
      U.Google.button(gsiMount, (payload) => googleLogin(payload)).catch((err) => {
        gsiMount.innerHTML = `<p style="font-size:12.5px;color:var(--muted);text-align:center">${U.esc(err.message)}</p>`;
        const f = wrap.querySelector('#login-form');
        if (f) f.style.display = '';
      });
    }
    const toggle = wrap.querySelector('#toggle-form');
    if (toggle) toggle.onclick = (e) => {
      e.preventDefault();
      const f = wrap.querySelector('#login-form');
      f.style.display = f.style.display === 'none' ? '' : 'none';
    };
    const waPromo = wrap.querySelector('#wa-promo-request');
    if (waPromo) waPromo.onclick = (e) => {
      e.preventDefault();
      U.openWhatsApp(superWa, "Bonjour 👋\nJe souhaite créer ou migrer mon école sur Kalanko Écoles.\n\n🏫 Nom de l'école : \n📍 Ville / quartier : \n📞 Mon numéro : \n👤 Je suis : promoteur / directeur");
    };
  }

  /* Connexion par compte Google : l'email doit avoir été rattaché par le
     promoteur (Paramètres > Utilisateurs) ou être celui du propriétaire. */
  function googleLogin(payload) {
    const email = (payload.email || '').toLowerCase();
    if (!email) { U.toast('Aucun email reçu de Google', 'error'); return; }
    if (payload.email_verified === false) { U.toast('Email Google non vérifié', 'error'); return; }
    const cfg = DB.platform().adminConfig || {};
    if (cfg.ownerEmail && email === String(cfg.ownerEmail).toLowerCase()) {
      let owner = DB.users().find(
        (u) => u.role === 'promoteur' && String(u.googleEmail || '').toLowerCase() === email
      );
      if (!owner) {
        DB.createUser({
          name: payload.name || 'Super Admin',
          username: email.split('@')[0],
          pass: '',
          role: 'promoteur',
          schoolIds: [],
          googleEmail: email
        });
        owner = DB.users().find((u) => String(u.googleEmail || '').toLowerCase() === email);
      }
      finishLogin(owner);
      return;
    }
    const user = DB.users().find((u) => String(u.googleEmail || '').toLowerCase() === email);
    if (!user) {
      U.toast(`Compte Google non reconnu (${email}). Demandez au promoteur de rattacher votre email.`, 'error');
      return;
    }
    if (!user.pass && user.setupCode) { renderActivate(user); return; }
    finishLogin(user);
  }

  function finishLogin(user) {
    const allowed = DB.allowedSchools({ role: user.role, schoolIds: user.schoolIds || [] });
    if (!allowed.length) {
      U.toast('Aucun établissement actif ne vous est rattaché. Contactez le promoteur.', 'error');
      return;
    }
    DB.setSession(user, allowed[0].id);
    const sess = DB.getSession();
    mySessionToken = sess ? sess.token : null;
    startSessionWatcher();
    DB.audit('Connexion', `${user.name} (@${user.username}) — ${U.esc(ROLE_LABELS[user.role] || user.role)}`);
    U.toast(`Bienvenue, ${user.name} !`, 'success');
    renderApp();
    navigate('dashboard');
  }

  /* Une seule connexion par compte : si la session locale n'est plus la session
     active (autre connexion) ou si le promoteur a révoqué les accès, déconnexion. */
  function startSessionWatcher() {
    if (watcherStarted) return;
    watcherStarted = true;
    setInterval(checkSessionAlive, 15000);
    window.addEventListener('storage', (e) => {
      if (e.key === null || String(e.key).startsWith('gs_')) checkSessionAlive();
    });
  }

  function checkSessionAlive() {
    if (!mySessionToken || !DB.getSession()) return;
    const sess = DB.getSession();
    if (sess.token !== mySessionToken) {
      forceLogout('Session fermée : ce compte vient d\'être connecté ailleurs. Une seule connexion est autorisée.');
      return;
    }
    const revoked = (sess.schoolIds || []).some((id) => {
      const s = DB.schools().find((x) => x.id === id);
      return s && s.accessRevokedAt && s.accessRevokedAt > (sess.issuedAt || 0);
    });
    if (revoked) forceLogout('Vos accès ont été révoqués par le promoteur. Contactez-le pour les réactiver.');
  }

  function forceLogout(msg) {
    DB.audit('Session fermée', msg);
    mySessionToken = null;
    DB.setSession(null);
    U.toast(msg, 'error');
    renderLogin();
  }

  /* Première connexion : l'utilisateur définit son mot de passe avec le code reçu par WhatsApp */
  function renderActivate(user) {
    const wrap = document.getElementById('app');
    wrap.innerHTML = `
      <div class="login-screen">
        <div class="login-card">
          <div class="logo">🔑</div>
          <h1>Bienvenue, ${U.esc(user.name)}</h1>
          <p class="sub">Définissez votre mot de passe avec le code reçu sur WhatsApp</p>
          <form id="activate-form">
            <div class="field" style="margin-bottom:10px">
              <label>Code d'activation (6 chiffres)</label>
              <input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required>
            </div>
            <div class="field" style="margin-bottom:10px">
              <label>Nouveau mot de passe</label>
              <input name="newpass" type="password" minlength="4" autocomplete="new-password" required>
            </div>
            <div class="field" style="margin-bottom:14px">
              <label>Confirmer le mot de passe</label>
              <input name="confirm" type="password" minlength="4" autocomplete="new-password" required>
            </div>
            <button class="btn" style="width:100%;justify-content:center">Activer mon compte</button>
          </form>
          <p class="login-hint">Identifiant : <b>${U.esc(user.username)}</b></p>
        </div>
      </div>`;
    wrap.querySelector('#activate-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const code = String(fd.get('code')).trim();
      const p1 = String(fd.get('newpass'));
      const p2 = String(fd.get('confirm'));
      if (p1 !== p2) { U.toast('Les deux mots de passe ne correspondent pas', 'error'); return; }
      const res = DB.activateUser(user.id, code, p1);
      if (!res.ok) { U.toast(res.error, 'error'); return; }
      U.toast('Compte activé ! Mot de passe défini.', 'success');
      finishLogin(res.user);
    });
  }

  function logout() {
    DB.audit('Déconnexion', 'Fermeture volontaire de session');
    mySessionToken = null;
    DB.setSession(null);
    location.hash = '';
    renderLogin();
  }

  /* ---------- Layout ---------- */
  function renderApp() {
    const d = DB.load();
    const user = currentUser();
    const allowed = allowedSchools();
    if (!mySessionToken) {
      const sess = DB.getSession();
      if (sess) { mySessionToken = sess.token; startSessionWatcher(); }
    }

    const navItems = Object.entries(ROUTES)
      .filter(([, r]) => r.roles.includes(user.role) && !r.hidden)
      .map(([key, r]) =>
        `<button class="nav-item" data-route="${key}"><span class="ico">${r.ico}</span>${r.title}</button>`
      ).join('');

    const mobileNav = MOBILE_NAV
      .filter((k) => ROUTES[k] && ROUTES[k].roles.includes(user.role))
      .map((key) =>
        `<button data-route="${key}"><span class="ico">${ROUTES[key].ico}</span>${ROUTES[key].title.split(' ')[0]}</button>`
      ).join('');

    const switcher = allowed.length > 1
      ? `<select id="school-switcher" title="Changer d'établissement" style="max-width:200px">
          ${allowed.map((s) => `<option value="${s.id}" ${s.id === user.activeSchoolId ? 'selected' : ''}>🏫 ${U.esc(schoolName(s.id))}</option>`).join('')}
        </select>`
      : '';

    const wrap = document.getElementById('app');
    wrap.innerHTML = `
      <header class="app-header">
        <div class="brand"><span class="emoji">🎓</span><span class="name">${U.esc(schoolName(user.activeSchoolId))}</span></div>
        <div class="spacer"></div>
        ${switcher}
        <span class="user-chip">${U.esc(user.name)} · ${ROLE_LABELS[user.role] || user.role}</span>
        <button class="icon-btn" id="btn-logout" title="Déconnexion">⏻</button>
      </header>
      <div class="app-shell">
        <nav class="sidebar">
          <div class="school-badge">📅 Année scolaire ${U.esc(d.settings.year)}</div>
          ${user.role === 'promoteur' ? '<div class="school-badge" style="margin-top:-6px">🌐 Portail promoteur</div>' : ''}
          ${navItems}
        </nav>
        <main class="main" id="view"></main>
      </div>
      <nav class="bottom-nav">${mobileNav}</nav>
      <div id="pwa-slot"></div>`;

    wrap.querySelector('#btn-logout').addEventListener('click', () => {
      U.confirmDialog('Voulez-vous vous déconnecter ?', logout);
    });
    wrap.querySelectorAll('[data-route]').forEach((b) => {
      b.addEventListener('click', () => { location.hash = '#/' + b.dataset.route; });
    });
    const switcherEl = wrap.querySelector('#school-switcher');
    if (switcherEl) {
      switcherEl.addEventListener('change', () => {
        DB.setActiveSchool(switcherEl.value);
        U.toast('Établissement actif : ' + schoolName(switcherEl.value), 'success');
        renderApp();
        navigate(location.hash.replace(/^#\/?/, '') || 'dashboard');
      });
    }
  }

  /* ---------- Routeur ---------- */
  function navigate(route) {
    const [key, ...rest] = (route || 'dashboard').split('/');
    const params = rest.join('/') || null;
    const r = ROUTES[key];
    const view = document.getElementById('view');
    if (!currentUser()) {
      if ((key === 'admin' || key === 'super') && window.Views && Views[key]) {
        document.getElementById('app').innerHTML = '<main class="main" id="view" style="max-width:1200px;margin:0 auto"></main>';
        Views[key](document.getElementById('view'));
        document.title = (key === 'admin' ? 'Super Admin' : 'Console Super-utilisateur') + ' — Kalanko Écoles';
        return;
      }
      renderLogin();
      return;
    }
    if (!r || !r.roles.includes(currentUser().role)) {
      view.innerHTML = `<div class="card empty"><div class="ico">🚧</div><p>Page introuvable ou accès non autorisé pour votre rôle.</p></div>`;
      setActiveNav(null);
      return;
    }
    setActiveNav(key);
    view.innerHTML = '';
    view.classList.remove('page-enter');
    void view.offsetWidth;
    view.classList.add('page-enter');
    r.render()(view, params);
    document.title = `${r.title} — Kalanko Écoles`;
  }

  function setActiveNav(key) {
    document.querySelectorAll('[data-route]').forEach((b) => {
      b.classList.toggle('active', b.dataset.route === key);
    });
  }

  function refresh() { navigate(location.hash.replace(/^#\/?/, '')); }

  window.addEventListener('hashchange', () => {
    const k = location.hash.replace(/^#\/?/, '');
    if (currentUser() || k === 'admin' || k === 'super') navigate(k);
  });

  /* ---------- Bannière d'installation PWA ---------- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!currentUser()) return;
    if (document.querySelector('.pwa-banner')) return;
    const slot = document.getElementById('pwa-slot');
    if (!slot) return;
    const banner = U.el(`<div class="pwa-banner">📲 <span>Installer l'application sur votre appareil ?</span><button class="btn small">Installer</button></div>`);
    banner.querySelector('button').addEventListener('click', async () => {
      banner.remove();
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
    });
    slot.appendChild(banner);
    setTimeout(() => banner.remove(), 15000);
  });

  window.App = { renderLogin, renderApp, navigate, refresh, logout, currentUser, ROUTES, ROLE_LABELS, allowedSchools, schoolName, ALL, FINANCE, DIRECTION };
})();

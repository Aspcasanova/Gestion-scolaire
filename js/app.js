/* Cœur de l'application : authentification, routeur, mise en page. */
(function () {
  'use strict';

  const ROUTES = {
    'dashboard': { title: 'Tableau de bord', ico: '📊', render: () => Views.dashboard, roles: ['admin', 'enseignant'] },
    'eleves': { title: 'Élèves', ico: '🧑‍🎓', render: () => Views.students, roles: ['admin', 'enseignant'] },
    'enseignants': { title: 'Enseignants', ico: '👨‍🏫', render: () => Views.teachers, roles: ['admin'] },
    'personnel': { title: 'Personnel', ico: '🧑‍💼', render: () => Views.staff, roles: ['admin'] },
    'classes': { title: 'Classes & Matières', ico: '🏫', render: () => Views.classes, roles: ['admin', 'enseignant'] },
    'notes': { title: 'Notes & Bulletins', ico: '📝', render: () => Views.grades, roles: ['admin', 'enseignant'] },
    'presences': { title: 'Présences', ico: '✅', render: () => Views.attendance, roles: ['admin', 'enseignant'] },
    'paiements': { title: 'Paiements', ico: '💰', render: () => Views.payments, roles: ['admin'] },
    'salaires': { title: 'Salaires', ico: '💵', render: () => Views.salaries, roles: ['admin'] },
    'emploi': { title: 'Emploi du temps', ico: '🕐', render: () => Views.timetable, roles: ['admin', 'enseignant'] },
    'cartes': { title: 'Cartes scolaires', ico: '🪪', render: () => Views.idcards, roles: ['admin', 'enseignant'] },
    'parametres': { title: 'Paramètres', ico: '⚙️', render: () => Views.settings, roles: ['admin'] }
  };

  const MOBILE_NAV = ['dashboard', 'eleves', 'notes', 'presences', 'paiements'];

  function currentUser() {
    return DB.getSession();
  }

  function requireAuth() {
    return !!currentUser();
  }

  /* ---------- Connexion ---------- */
  function renderLogin() {
    const wrap = document.getElementById('app');
    wrap.innerHTML = `
      <div class="login-screen">
        <div class="login-card">
          <div class="logo">🎓</div>
          <h1>Gestion Scolaire</h1>
          <p class="sub">${U.esc(DB.load().settings.schoolName)} — ${U.esc(DB.load().settings.year)}</p>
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
          <p class="login-hint">Démo : <b>admin / admin123</b> — <b>enseignant / prof123</b></p>
        </div>
      </div>`;
    wrap.querySelector('#login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const user = DB.load().users.find(
        (u) => u.username === String(fd.get('username')).trim() && u.pass === String(fd.get('pass'))
      );
      if (!user) { U.toast('Identifiant ou mot de passe incorrect', 'error'); return; }
      DB.setSession(user);
      U.toast(`Bienvenue, ${user.name} !`, 'success');
      renderApp();
      navigate(location.hash.replace(/^#\/?/, '') || 'dashboard');
    });
  }

  function logout() {
    DB.setSession(null);
    location.hash = '';
    renderLogin();
  }

  /* ---------- Layout ---------- */
  function renderApp() {
    const d = DB.load();
    const wrap = document.getElementById('app');
    const navItems = Object.entries(ROUTES)
      .filter(([, r]) => r.roles.includes(currentUser().role))
      .map(([key, r]) =>
        `<button class="nav-item" data-route="${key}"><span class="ico">${r.ico}</span>${r.title}</button>`
      ).join('');

    const mobileNav = MOBILE_NAV
      .filter((k) => ROUTES[k].roles.includes(currentUser().role))
      .map((key) =>
        `<button data-route="${key}"><span class="ico">${ROUTES[key].ico}</span>${ROUTES[key].title.split(' ')[0]}</button>`
      ).join('');

    wrap.innerHTML = `
      <header class="app-header">
        <div class="brand"><span class="emoji">🎓</span><span class="name">${U.esc(d.settings.schoolName)}</span></div>
        <div class="spacer"></div>
        <span style="font-size:12.5px;opacity:.85">${U.esc(currentUser().name)} (${currentUser().role})</span>
        <button class="icon-btn" id="btn-logout" title="Déconnexion">⏻</button>
      </header>
      <div class="app-shell">
        <nav class="sidebar">
          <div class="school-badge">📅 Année scolaire ${U.esc(d.settings.year)}</div>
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
  }

  /* ---------- Routeur ---------- */
  function navigate(route) {
    const [key, ...rest] = (route || 'dashboard').split('/');
    const params = rest.join('/') || null;
    const r = ROUTES[key];
    const view = document.getElementById('view');
    if (!requireAuth()) { renderLogin(); return; }
    if (!r || !r.roles.includes(currentUser().role)) {
      view.innerHTML = `<div class="card empty"><div class="ico">🚧</div><p>Page introuvable ou accès non autorisé.</p></div>`;
      setActiveNav(null);
      return;
    }
    setActiveNav(key);
    view.innerHTML = '';
    view.classList.remove('page-enter');
    void view.offsetWidth;
    view.classList.add('page-enter');
    r.render()(view, params);
    document.title = `${r.title} — Gestion Scolaire`;
  }

  function setActiveNav(key) {
    document.querySelectorAll('[data-route]').forEach((b) => {
      b.classList.toggle('active', b.dataset.route === key);
    });
  }

  function refresh() {
    navigate(location.hash.replace(/^#\/?/, ''));
  }

  window.addEventListener('hashchange', () => {
    if (requireAuth()) navigate(location.hash.replace(/^#\/?/, ''));
  });

  /* ---------- Bannière d'installation PWA ---------- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!DB.getSession()) return;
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

  window.App = { renderLogin, renderApp, navigate, refresh, logout, currentUser, ROUTES };
})();

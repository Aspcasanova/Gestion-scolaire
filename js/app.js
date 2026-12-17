/* Cœur de l'application : authentification multi-écoles, routeur, mise en page. */
(function () {
  'use strict';

  const ALL = ['promoteur', 'directeur', 'comptable', 'enseignant', 'surveillant'];
  const FINANCE = ['promoteur', 'directeur', 'comptable'];
  const DIRECTION = ['promoteur', 'directeur'];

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
    'etablissements': { title: 'Mes établissements', ico: '🌐', render: () => Views.etablissements, roles: ['promoteur'] }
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
    wrap.innerHTML = `
      <div class="login-screen">
        <div class="login-card">
          <div class="logo">🎓</div>
          <h1>Kalanko Écoles</h1>
          <p class="sub">Plateforme de gestion scolaire multi-établissements</p>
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
        </div>
      </div>`;
    wrap.querySelector('#login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const user = DB.users().find(
        (u) => u.username === String(fd.get('username')).trim() && u.pass === String(fd.get('pass'))
      );
      if (!user) { U.toast('Identifiant ou mot de passe incorrect', 'error'); return; }
      const allowed = DB.allowedSchools({ role: user.role, schoolIds: user.schoolIds || [] });
      if (!allowed.length) {
        U.toast('Aucun établissement actif ne vous est rattaché. Contactez le promoteur.', 'error');
        return;
      }
      DB.setSession(user, allowed[0].id);
      U.toast(`Bienvenue, ${user.name} !`, 'success');
      renderApp();
      navigate('dashboard');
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
    const user = currentUser();
    const allowed = allowedSchools();

    const navItems = Object.entries(ROUTES)
      .filter(([, r]) => r.roles.includes(user.role))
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
    if (!currentUser()) { renderLogin(); return; }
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
    if (currentUser()) navigate(location.hash.replace(/^#\/?/, ''));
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

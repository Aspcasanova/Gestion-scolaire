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

  /* Navigation latérale groupée par domaine (design Pro) */
  const NAV_GROUPS = [
    { label: 'Pilotage', items: ['dashboard', 'journal'] },
    { label: 'Vie scolaire', items: ['eleves', 'classes', 'notes', 'presences', 'emploi', 'cartes'] },
    { label: 'Finances', items: ['paiements', 'salaires'] },
    { label: 'Personnel', items: ['enseignants', 'personnel'] },
    { label: 'Configuration', items: ['parametres', 'etablissements'] }
  ];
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

  /* ---------- Connexion : inscription + connexion ---------- */
  function renderLogin() {
    const wrap = document.getElementById('app');
    const hasGoogle = !!U.Google.clientId();
    const firstRun = DB.users().length === 0;
    const passFields = `
              <div class="field" style="margin-bottom:10px">
                <label>Identifiant</label>
                <input name="username" autocomplete="username" required>
              </div>
              <div class="field" style="margin-bottom:14px">
                <label>Mot de passe</label>
                <input name="pass" type="password" autocomplete="current-password" required>
              </div>`;
    wrap.innerHTML = `
      <div class="login-screen">
        <div class="login-card">
          <div class="logo">🎓</div>
          <h1>Kalanko Écoles</h1>
          <p class="sub">Plateforme de gestion scolaire multi-établissements</p>
          <div class="form-actions" style="justify-content:center;margin:12px 0 4px">
            <button class="btn" id="tab-inscription" type="button">🏫 Créer une école</button>
            <button class="btn secondary" id="tab-connexion" type="button">🔑 Se connecter</button>
          </div>

          <div id="panel-inscription" style="display:none">
            <p style="text-align:center;font-size:12.5px;color:var(--muted);margin:6px 0">
              Créez votre école et votre compte : vous accédez immédiatement à la configuration de votre établissement.</p>
            <form id="signup-form">
              <div class="field" style="margin-bottom:10px">
                <label>Nom de l'école *</label>
                <input name="schoolName" required placeholder="Complexe Scolaire …">
              </div>
              <div class="form-grid">
                <div class="field" style="margin-bottom:10px"><label>Ville / quartier</label>
                  <input name="city" placeholder="Bamako, Mali"></div>
                <div class="field" style="margin-bottom:10px"><label>Vous êtes</label>
                  <select name="role"><option value="promoteur">Promoteur</option><option value="directeur">Directeur</option></select></div>
              </div>
              <div class="field" style="margin-bottom:10px">
                <label>Nom complet *</label>
                <input name="responsible" required placeholder="M./Mme …">
              </div>
              <div class="form-grid">
                <div class="field" style="margin-bottom:10px"><label>Identifiant *</label>
                  <input name="username" required autocomplete="username"></div>
                <div class="field" style="margin-bottom:14px"><label>Mot de passe * (4 caractères min.)</label>
                  <input name="pass" type="password" required minlength="4" autocomplete="new-password"></div>
              </div>
              <button class="btn" style="width:100%;justify-content:center">🏫 Créer mon école et mon compte</button>
            </form>
          </div>

          <div id="panel-connexion">
            ${firstRun ? `
            <p style="text-align:center;margin:8px 0">
              <a href="#" id="first-run-toggle" style="font-size:12px;color:var(--muted)">⚙️ Première installation sur cet appareil — créer le compte propriétaire</a>
            </p>
            <form id="first-run-form" style="display:none">
                <div class="field" style="margin-bottom:10px">
                  <label>Nom complet</label><input name="name" required placeholder="M./Mme …">
                </div>
                <div class="field" style="margin-bottom:10px">
                  <label>Identifiant</label><input name="username" required autocomplete="username">
                </div>
                <div class="field" style="margin-bottom:14px">
                  <label>Mot de passe (4 caractères minimum)</label><input name="pass" type="password" required minlength="4" autocomplete="new-password">
                </div>
                <button class="btn" style="width:100%;justify-content:center">Créer le compte propriétaire</button>
            </form>` : (hasGoogle ? `
            <div id="gsi-login" style="display:flex;justify-content:center;margin:10px 0"></div>
            <p style="text-align:center;font-size:12.5px;color:var(--muted)">
              Connectez-vous avec le compte Google rattaché par le promoteur.
            </p>
            <p style="text-align:center;margin:6px 0">
              <a href="#" id="toggle-form" style="font-size:12px;color:var(--muted)">Utiliser un identifiant / code d'activation</a>
            </p>
            <form id="login-form" style="display:none">${passFields}
              <button class="btn" style="width:100%;justify-content:center">Se connecter</button>
            </form>` : `
            <form id="login-form">${passFields}
              <button class="btn" style="width:100%;justify-content:center">Se connecter</button>
            </form>`)}
          </div>
          <p style="text-align:center;margin:6px 0 0"><a href="#/admin" style="font-size:12px;color:var(--muted)">🛡️ Portail Super Admin</a> · <a href="#/super" style="font-size:12px;color:var(--muted)">🛰️ Console Super</a></p>
          <p style="text-align:center;margin:8px 0 0;font-size:11px;color:var(--muted)">Version ${U.Remote ? U.Remote.APP_VERSION : '?'} · <a href="/confidentialite.html" target="_blank" rel="noopener" style="color:var(--muted)">Politique de confidentialité</a></p>
        </div>
      </div>`;

    function showPanel(which) {
      const ins = wrap.querySelector('#panel-inscription');
      const con = wrap.querySelector('#panel-connexion');
      const bIn = wrap.querySelector('#tab-inscription');
      const bCo = wrap.querySelector('#tab-connexion');
      ins.style.display = which === 'ins' ? '' : 'none';
      con.style.display = which === 'ins' ? 'none' : '';
      bIn.className = which === 'ins' ? 'btn' : 'btn secondary';
      bCo.className = which === 'ins' ? 'btn secondary' : 'btn';
    }
    wrap.querySelector('#tab-inscription').onclick = () => showPanel('ins');
    wrap.querySelector('#tab-connexion').onclick = () => showPanel('con');

    wrap.querySelector('#signup-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const school = String(fd.get('schoolName') || '').trim();
      const username = String(fd.get('username') || '').trim();
      const pass = String(fd.get('pass') || '');
      const role = fd.get('role') === 'directeur' ? 'directeur' : 'promoteur';
      if (!school || !username) { U.toast("Nom de l'école et identifiant requis", 'error'); return; }
      if (pass.length < 4) { U.toast('Mot de passe : 4 caractères minimum', 'error'); return; }
      if (DB.users().some((u) => u.username === username)) {
        U.toast('Cet identifiant existe déjà sur cet appareil — choisissez-en un autre', 'error');
        return;
      }
      const id = DB.createSchool({
        name: school,
        address: String(fd.get('city') || '').trim()
      });
      DB.createUser({
        name: String(fd.get('responsible') || '').trim() || username,
        username, pass, role, schoolIds: [id], linkId: null
      });
      const user = DB.users().find((u) => u.username === username);
      DB.audit('Création', `Inscription : école « ${school} » créée avec le compte @${username} (${role}) — essai 2 mois`);
      DB.setSession(user, id);
      const sess = DB.getSession();
      mySessionToken = sess ? sess.token : null;
      startSessionWatcher();
      renderApp();
      navigate('parametres');
      U.toast('École créée — configurez votre établissement (essai gratuit de 2 mois)', 'success');
    });

    const firstRunForm = wrap.querySelector('#first-run-form');
    if (firstRunForm) firstRunForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const pass = String(fd.get('pass'));
      if (pass.length < 4) { U.toast('Mot de passe : 4 caractères minimum', 'error'); return; }
      DB.createUser({
        name: String(fd.get('name')).trim(),
        username: String(fd.get('username')).trim(),
        pass, role: 'promoteur', schoolIds: [], linkId: null
      });
      const user = DB.users().find((u) => u.username === String(fd.get('username')).trim());
      DB.audit('Création', `Compte propriétaire créé (@${user.username}) — première installation`);
      DB.setSession(user, null);
      const sess = DB.getSession();
      mySessionToken = sess ? sess.token : null;
      startSessionWatcher();
      renderApp();
      navigate('etablissements');
      U.toast('Compte propriétaire créé — créez votre premier établissement', 'success');
    });

    const loginForm = wrap.querySelector('#login-form');
    if (loginForm) loginForm.addEventListener('submit', (e) => {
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
    const firstRunToggle = wrap.querySelector('#first-run-toggle');
    if (firstRunToggle) firstRunToggle.onclick = (e) => {
      e.preventDefault();
      const f = wrap.querySelector('#first-run-form');
      f.style.display = f.style.display === 'none' ? '' : 'none';
    };
    showPanel('con');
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
    if (!allowed.length && user.role !== 'promoteur') {
      U.toast('Aucun établissement actif ne vous est rattaché. Contactez le promoteur.', 'error');
      return;
    }
    DB.setSession(user, allowed.length ? allowed[0].id : null);
    const sess = DB.getSession();
    mySessionToken = sess ? sess.token : null;
    startSessionWatcher();
    DB.audit('Connexion', `${user.name} (@${user.username}) — ${U.esc(ROLE_LABELS[user.role] || user.role)}`);
    renderApp();
    if (!allowed.length) {
      U.toast('Créez votre premier établissement pour commencer', 'success');
      navigate('etablissements');
      return;
    }
    U.toast(`Bienvenue, ${user.name} !`, 'success');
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
  /* ---------- Abonnement : contrat numérique annuel & rappels ---------- */
  function subBannerHTML(sub) {
    if (!sub) return '';
    const dateFr = new Date(sub.until).toLocaleDateString('fr-FR');
    if (sub.state === 'essai-fin') {
      return `<div style="background:#b45309;color:#fff;padding:10px 16px;font-size:13.5px;font-weight:600;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap">
        ⏳ Période d'essai : ${sub.daysLeft} jour(s) restants (jusqu'au ${dateFr}). Signez le contrat annuel pour continuer sereinement.
        <button class="btn small" id="btn-sub-manage">📜 Contrat &amp; paiement</button></div>`;
    }
    if (sub.state === 'actif-fin') {
      return `<div style="background:#b45309;color:#fff;padding:10px 16px;font-size:13.5px;font-weight:600;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap">
        🔔 Rappel : votre abonnement expire dans ${sub.daysLeft} jour(s) (le ${dateFr}). Renouvelez pour éviter le blocage de la saisie.
        <button class="btn small" id="btn-sub-manage">📜 Renouveler</button></div>`;
    }
    if (sub.state === 'expire') {
      return `<div style="background:#b91c1c;color:#fff;padding:10px 16px;font-size:13.5px;font-weight:600;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap">
        🔒 Abonnement expiré — vos données restent consultables, mais la saisie de nouveaux enregistrements est bloquée.
        <button class="btn small" id="btn-sub-manage">📜 Contrat &amp; paiement</button></div>`;
    }
    return '';
  }

  function contractModal(schoolId) {
    const sub = DB.subscription(schoolId) || {};
    const renew = !!(sub.contract && sub.paidUntil && Date.now() < sub.paidUntil);
    const firstYear = !sub.contract;
    const dateFr = new Date(sub.until || Date.now()).toLocaleDateString('fr-FR');
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted);margin-top:0">
        ${U.esc(schoolName(schoolId))} — ${renew
          ? `abonnement actif jusqu'au ${dateFr}`
          : (sub.trial ? "période d'essai" : 'abonnement expiré')}.</p>
      <div style="border:1px solid var(--border);border-radius:8px;padding:12px;font-size:12.5px;max-height:180px;overflow:auto;background:var(--bg,#fafafa)">
        <b>Contrat de licence Kalanko Écoles — durée 1 an, renouvelable</b><br><br>
        1. Le promoteur de l'établissement précité bénéficie de l'accès complet à la plateforme
        Kalanko Écoles pour une durée de douze (12) mois à compter du paiement.<br>
        2. L'abonnement est renouvelable par tacite Reconnaissance sur simple nouveau paiement ;
        chaque renouvellement ouvre une nouvelle période de douze (12) mois.<br>
        3. En cas d'expiration, les données de l'établissement restent consultables et exportables,
        mais la saisie de nouveaux enregistrements est suspendue jusqu'au renouvellement.<br>
        4. Le super-utilisateur de la plateforme Kalanko peut accorder, prolonger ou retirer
        un accès à distance.<br>
        5. Les données appartiennent à l'établissement ; Kalanko n'en fait aucun autre usage
        que la sauvegarde technique.<br>
        6. Tarifs : <b>360 000 FCFA par an</b> (soit 30 000 FCFA par mois). Le choix de la formule
        — annuelle ou mensuelle — revient au promoteur et au directeur. La première année s'ajoute
        <b>100 000 FCFA</b> (une seule fois) pour l'installation, la formation, les mises à jour
        et la personnalisation.<br><br>
        Fait à Bamako, le ${new Date().toLocaleDateString('fr-FR')}.
      </div>
      <div style="background:#e8f5ee;border:1px solid #9fd4b4;border-radius:8px;padding:10px 12px;font-size:12.5px;margin-top:10px">
        📲 <b>Dépôt des paiements</b> : <b>Orange Money</b> ou <b>Wave</b> au numéro <b>+223 90 90 36 29</b>.
        Indiquez le nom de votre école dans le motif, puis reportez la référence de la transaction ci-dessous.
      </div>
      <div style="background:#fff8e6;border:1px solid #f0d896;border-radius:8px;padding:10px 12px;font-size:12.5px;margin-top:10px">
        💰 <b>Récapitulatif</b> : Abonnement <b>360 000 FCFA/an</b> ou <b>30 000 FCFA/mois</b> (12 mois) —
        au choix du promoteur et du directeur${firstYear ? ' + <b>100 000 FCFA</b> d\'installation, formation, mises à jour et personnalisation (1<sup>re</sup> année uniquement)' : ''}.
      </div>
      <form style="margin-top:12px">
        <div class="field" style="margin-bottom:10px">
          <label>Nom complet du signataire (signature numérique)</label>
          <input name="name" required placeholder="Ex. Moussa Traoré">
        </div>
        <div class="form-grid">
          ${U.fieldHTML('Formule de paiement', `<select name="plan" id="sub-plan">
            <option value="annuel">Formule annuelle — 360 000 FCFA/an</option>
            <option value="mensuel">Formule mensuelle — 30 000 FCFA/mois (12 mois)</option></select>`)}
          ${U.fieldHTML('Mode de paiement', `<select name="method">
            <option>Orange Money</option><option>Moov Money</option>
            <option>Espèces</option><option>Virement bancaire</option></select>`)}
        </div>
        ${U.fieldHTML('Montant total déclaré (FCFA)', `<input name="amount" type="number" min="0" step="500" value="${firstYear ? 460000 : 360000}">`)}
        ${U.fieldHTML('Référence de la transaction (optionnel)', `<input name="reference" placeholder="Ex. ID transaction Orange Money / Wave">`)}
        <label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin:10px 0">
          <input type="checkbox" name="consent" required style="margin-top:2px">
          <span>Je reconnais avoir lu et accepté les clauses du contrat ci-dessus et procède au paiement de l'abonnement.</span>
        </label>
        <div class="form-actions">
          <button class="btn" type="submit">${renew ? '🔄 Renouveler 12 mois' : '✍️ Signer &amp; activer 12 mois'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form></div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      try {
        const out = DB.signContract(schoolId, {
          name: String(data.name || '').trim(),
          plan: data.plan === 'mensuel' ? 'mensuel' : 'annuel',
          method: data.method, amount: Number(data.amount), reference: String(data.reference || '').trim()
        });
        U.closeModal();
        U.toast(`Contrat signé (${data.plan === 'mensuel' ? 'formule mensuelle' : 'formule annuelle'}) — abonnement actif jusqu'au ${new Date(out.paidUntil).toLocaleDateString('fr-FR')}`, 'success');
        if (currentUser()) renderApp();
      } catch (err) { U.toast(err.message, 'error'); }
    });
    U.openModal("📜 Contrat d'abonnement Kalanko Écoles", box);
  }

  function renderApp() {
    const d = DB.load();
    const user = currentUser();
    const allowed = allowedSchools();
    if (!mySessionToken) {
      const sess = DB.getSession();
      if (sess) { mySessionToken = sess.token; startSessionWatcher(); }
    }

    const navItems = NAV_GROUPS.map((g) => {
      const items = g.items.filter((k) => ROUTES[k] && ROUTES[k].roles.includes(user.role) && !ROUTES[k].hidden);
      if (!items.length) return '';
      return `<div class="nav-group-label">${g.label}</div>` +
        items.map((key) =>
          `<button class="nav-item" data-route="${key}"><span class="ico">${ROUTES[key].ico}</span>${ROUTES[key].title}</button>`
        ).join('');
    }).join('');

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
      ${(user.role === 'promoteur' || user.role === 'directeur') ? subBannerHTML(DB.subscription(user.activeSchoolId)) : ''}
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
    const subBtn = wrap.querySelector('#btn-sub-manage');
    if (subBtn) subBtn.onclick = () => contractModal(user.activeSchoolId);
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
      if (key === 'seed' && ['promoteur', 'directeur'].includes(currentUser().role) && window.Views && Views.seed) {
        setActiveNav(null);
        view.innerHTML = '';
        Views.seed(view);
        document.title = 'Données de test — Kalanko Écoles';
        return;
      }
      if (key === 'annee' && ['promoteur', 'directeur'].includes(currentUser().role) && window.Views && Views.rollover) {
        setActiveNav(null);
        view.innerHTML = '';
        Views.rollover(view);
        document.title = 'Nouvelle année scolaire — Kalanko Écoles';
        return;
      }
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
    navigate(location.hash.replace(/^#\/?/, ''));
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

  window.App = { renderLogin, renderApp, navigate, refresh, logout, currentUser, ROUTES, ROLE_LABELS, allowedSchools, schoolName, ALL, FINANCE, DIRECTION, contractModal };
})();

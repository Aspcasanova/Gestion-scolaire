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

  function preferredTheme() {
    try {
      const saved = localStorage.getItem('gs_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) { /* stockage indisponible */ }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
  }

  applyTheme(preferredTheme());

  function currentUser() {
    const sess = DB.getSession();
    if (!sess) return null;
    const rec = DB.users().find((x) => x.username === sess.username);
    return rec ? Object.assign({}, sess, { photo: rec.photo || '' }) : sess;
  }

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
    function demoUser0() {
      const u = DB.users().find((x) => x.username === 'demo');
      if (!u || !(u.schoolIds || []).length) return null;
      return DB.schools().some((s) => s.id === u.schoolIds[0]) ? u : null;
    }
    const demoUser = demoUser0();
    wrap.innerHTML = `
      <div class="login-screen">
        <div class="login-hero">
          <div class="brand">
            <div class="logo-badge">🎓</div>
            <div class="name">Kalanko <span style="color:var(--c-accent-2)">Écoles</span></div>
          </div>
          <h1>La gestion de votre école,<br><span class="gold">simple et professionnelle.</span></h1>
          <p class="tagline">Élèves, notes, bulletins, présences, paiements et salaires — tout fonctionne même sans internet, sur téléphone comme sur ordinateur.</p>
          <ul class="features">
            <li><span class="fi">📚</span><span><b>Notes & bulletins</b> — moyennes, rangs et bulletins imprimables en un clic.</span></li>
            <li><span class="fi">💳</span><span><b>Paiements & reçus</b> — suivi des scolarités, échéanciers, reçus numérotés.</span></li>
            <li><span class="fi">💵</span><span><b>Salaires signés</b> — versements confirmés par le bénéficiaire, reçu à double signature.</span></li>
            <li><span class="fi">📴</span><span><b>Hors ligne</b> — vos données restent sur l'appareil, sauvegarde cloud en un clic.</span></li>
          </ul>
          <div class="made-in">🇲🇱 Conçu pour les écoles privées du Mali — FCFA</div>
        </div>
        <div class="login-panel">
          <div class="login-card">
            <p class="sub">Bienvenue ! Connectez-vous avec votre compte Google autorisé, ou créez votre école.</p>
            <div class="form-actions" style="justify-content:center;margin:12px 0 4px">
              <button class="btn" id="tab-inscription" type="button">🏫 Créer une école</button>
              <button class="btn secondary" id="tab-connexion" type="button">🔑 Se connecter</button>
            </div>

            <div id="panel-inscription" style="display:none">
              <p style="text-align:center;font-size:12.5px;margin:6px 0">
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
                <div class="field" style="margin-bottom:14px">
                  <label>Email Google (Gmail) * — servira à se connecter</label>
                  <input name="googleEmail" type="email" required placeholder="vous@gmail.com">
                </div>
                <button class="btn" style="width:100%;justify-content:center">🏫 Créer mon école et mon compte</button>
              </form>
            </div>

            <div id="panel-connexion">
              ${hasGoogle ? `
              <p style="text-align:center;font-size:12.5px;margin:6px 0">
                Connexion uniquement par Google, avec un email autorisé par le promoteur ou le directeur.</p>
              <div id="gsi-login" style="display:flex;justify-content:center;margin:10px 0"></div>
              <p style="text-align:center;font-size:12px;margin-top:8px">
                Pas encore autorisé ? Demandez au promoteur de créer votre compte<br>(Paramètres → Utilisateurs : email Google + rôle).</p>
              ` : `
              <p style="text-align:center;font-size:12.5px;margin:6px 0">
                Recherche de la configuration Google… si le bouton n'apparaît pas, la connexion doit être activée une seule fois.</p>
              <div id="gsi-login" style="display:flex;justify-content:center;margin:10px 0"></div>
              <p style="text-align:center"><a class="btn secondary" href="#/admin" style="text-decoration:none">⚙️ Activer la connexion Google</a></p>
              `}
            </div>
            <div class="login-demo" style="margin-top:16px;border-top:1px dashed var(--c-border);padding-top:12px;text-align:center">
              ${demoUser ? '<button class="btn secondary" id="btn-demo-enter" type="button">🎯 Entrer dans l\'école de démonstration</button>' : ''}
              <button class="btn secondary" id="btn-demo" type="button">🧪 Charger l\'école de démonstration (Kariba)</button>
              <p style="font-size:11.5px;color:var(--muted);margin:6px 0 0">
                École fictive complète (élèves, notes, paiements, salaires) pour essayer l'application.<br>
                ⚠️ Efface définitivement toutes les données locales de cet appareil.</p>
            </div>
            <div class="login-foot">
              <div><a href="#/super">🛰️ Console Super</a> · <a href="/confidentialite.html" target="_blank" rel="noopener">Politique de confidentialité</a></div>
              <div style="margin-top:4px">Version ${U.Remote ? U.Remote.APP_VERSION : '?'} · 🇲🇱 Fait au Mali</div>
            </div>
          </div>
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

    const demoEnter = wrap.querySelector('#btn-demo-enter');
    if (demoEnter) demoEnter.onclick = () => finishLogin(demoUser);
    const demoLoad = wrap.querySelector('#btn-demo');
    if (demoLoad) demoLoad.onclick = () => {
      const ok = window.confirm('⚠️ Cette action efface DÉFINITIVEMENT toutes les données locales de cet appareil (écoles, comptes, élèves, paiements…) et charge l\'école de démonstration Kariba. Continuer ?');
      if (!ok) return;
      const user = Views.demoKariba();
      U.toast('École de démonstration Kariba chargée', 'success');
      finishLogin(user);
    };

    wrap.querySelector('#signup-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const school = String(fd.get('schoolName') || '').trim();
      const gEmail = String(fd.get('googleEmail') || '').trim().toLowerCase();
      const role = fd.get('role') === 'directeur' ? 'directeur' : 'promoteur';
      if (!school || !gEmail) { U.toast("Nom de l'école et email Google requis", 'error'); return; }
      if (DB.users().some((u) => String(u.googleEmail || '').toLowerCase() === gEmail)) {
        U.toast('Cet email Google a déjà un compte — utilisez « Se connecter »', 'error');
        return;
      }
      const username = gEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'user';
      const unique = DB.users().every((u) => u.username !== username) ? username : username + Math.floor(Math.random() * 90 + 10);
      const id = DB.createSchool({
        name: school,
        address: String(fd.get('city') || '').trim()
      });
      DB.createUser({
        name: String(fd.get('responsible') || '').trim() || unique,
        username: unique, pass: '', role, schoolIds: [id], linkId: null,
        googleEmail: gEmail
      });
      const user = DB.users().find((u) => u.googleEmail === gEmail);
      DB.audit('Création', `Inscription : école « ${school} » créée avec le compte ${gEmail} (${role}) — essai 2 mois`);
      DB.setSession(user, id);
      const sess = DB.getSession();
      mySessionToken = sess ? sess.token : null;
      startSessionWatcher();
      renderApp();
      navigate('parametres');
      U.toast('École créée — configurez votre établissement (essai gratuit de 2 mois)', 'success');
    });

    const gsiMount = wrap.querySelector('#gsi-login');
    if (gsiMount) {
      U.Google.button(gsiMount, (payload) => googleLogin(payload)).catch((err) => {
        gsiMount.innerHTML = `<p style="font-size:12.5px;color:var(--muted);text-align:center">${U.esc(err.message)}</p>`;
      });
    }
    showPanel('con');
  }


  /* Connexion par compte Google : l'email doit avoir été rattaché par le
     promoteur (Paramètres > Utilisateurs) ou être celui du propriétaire. */
  function googleLogin(payload) {
    const email = (payload.email || '').toLowerCase();
    if (!email) { U.toast('Aucun email reçu de Google', 'error'); return; }
    if (payload.email_verified === false) { U.toast('Email Google non vérifié', 'error'); return; }
    const cfg = DB.platform().adminConfig || {};
    const ownerEmail = ((U.Google && U.Google.ownerEmail && U.Google.ownerEmail()) || cfg.ownerEmail || '').toLowerCase();
    if (ownerEmail && email === ownerEmail) {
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
      Sec.registerFailure('login');
      const wait = Sec.blockRemaining('login');
      U.toast(wait > 0
        ? `Trop de tentatives refusées : connexion bloquée ${wait} s.`
        : `Compte Google non reconnu (${email}). Le promoteur ou le directeur doit créer votre compte (Paramètres → Utilisateurs).`, 'error');
      return;
    }
    Sec.clearFailures('login');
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

  /* Verrouillage automatique : ferme la session après une inactivité prolongée. */
  let idleWatchStarted = false;
  function startIdleWatch() {
    if (idleWatchStarted) return;
    idleWatchStarted = true;
    ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach((ev) => {
      window.addEventListener(ev, () => Sec.touch(), { passive: true });
    });
    setInterval(() => {
      if (!DB.getSession()) return;
      if (Sec.lockMinutes() <= 0) return;
      if (Sec.idleSeconds() >= Sec.idleLimitSeconds()) {
        DB.audit('Sécurité', `Session fermée après ${Sec.lockMinutes()} min d'inactivité`);
        mySessionToken = null;
        DB.setSession(null);
        location.hash = '';
        renderLogin();
        U.toast(`Session fermée après ${Sec.lockMinutes()} min d'inactivité`, 'error');
      }
    }, 30000);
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
    startIdleWatch();

    const navItems = NAV_GROUPS.map((g) => {
      const items = g.items.filter((k) => ROUTES[k] && ROUTES[k].roles.includes(user.role) && !ROUTES[k].hidden);
      if (!items.length) return '';
      return `<div class="nav-group-label">${g.label}</div>` +
        items.map((key) =>
          `<button class="nav-item" data-route="${key}" type="button"><span class="ico" aria-hidden="true">${ROUTES[key].ico}</span>${ROUTES[key].title}</button>`
        ).join('');
    }).join('');

    const mobileNav = MOBILE_NAV
      .filter((k) => ROUTES[k] && ROUTES[k].roles.includes(user.role))
      .map((key) =>
        `<button data-route="${key}" type="button"><span class="ico" aria-hidden="true">${ROUTES[key].ico}</span>${ROUTES[key].title.split(' ')[0]}</button>`
      ).join('');

    const switcher = allowed.length > 1
      ? `<select id="school-switcher" title="Changer d'établissement" style="max-width:200px">
          ${allowed.map((s) => `<option value="${s.id}" ${s.id === user.activeSchoolId ? 'selected' : ''}>🏫 ${U.esc(schoolName(s.id))}</option>`).join('')}
        </select>`
      : '';

    const wrap = document.getElementById('app');
    wrap.innerHTML = `
      <header class="app-header">
        <div class="brand">${d.settings.logo ? `<img src="${d.settings.logo}" alt="" style="height:30px;width:auto;border-radius:8px;object-fit:contain">` : '<span class="emoji">🎓</span>'}<span class="name">${U.esc(schoolName(user.activeSchoolId))}</span></div>
        <div class="spacer"></div>
        ${switcher}
        ${notifsBtnHTML(user)}
        <span class="user-chip">${user.photo ? `<img src="${user.photo}" alt="" style="height:24px;width:24px;border-radius:50%;object-fit:cover;vertical-align:-6px;margin-right:4px">` : ''}${U.esc(user.name)} · ${ROLE_LABELS[user.role] || user.role}</span>
        <button class="icon-btn" id="btn-theme" type="button" title="Changer le thème" aria-label="Changer le thème">◐</button>
        <button class="icon-btn" id="btn-logout" type="button" title="Déconnexion" aria-label="Déconnexion">⏻</button>
      </header>
      ${(user.role === 'promoteur' || user.role === 'directeur') ? subBannerHTML(DB.subscription(user.activeSchoolId)) : ''}
      <div class="app-shell">
        <nav class="sidebar" aria-label="Navigation principale">
          <div class="school-badge">📅 Année scolaire ${U.esc(d.settings.year)}</div>
          ${user.role === 'promoteur' ? '<div class="school-badge" style="margin-top:-6px">🌐 Portail promoteur</div>' : ''}
          ${navItems}
        </nav>
        <main class="main" id="view"></main>
      </div>
      <nav class="bottom-nav" aria-label="Navigation mobile">${mobileNav}</nav>
      <div id="pwa-slot"></div>`;

    wrap.querySelector('#btn-logout').addEventListener('click', () => {
      U.confirmDialog('Voulez-vous vous déconnecter ?', logout);
    });
    const themeBtn = wrap.querySelector('#btn-theme');
    if (themeBtn) {
      themeBtn.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀️' : '🌙';
      themeBtn.title = document.documentElement.getAttribute('data-theme') === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre';
      themeBtn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem('gs_theme', next); } catch (e) { /* stockage indisponible */ }
        themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
        themeBtn.title = next === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre';
      });
    }
    const notifBtn = wrap.querySelector('#btn-notifs');
    if (notifBtn) notifBtn.addEventListener('click', openNotifsModal);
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
    view.setAttribute('tabindex', '-1');
    view.setAttribute('aria-busy', 'true');
    view.classList.remove('page-enter');
    void view.offsetWidth;
    view.classList.add('page-enter');
    try {
      r.render()(view, params);
      view.removeAttribute('aria-busy');
      view.focus({ preventScroll: true });
    } catch (err) {
      view.removeAttribute('aria-busy');
      console.error('Erreur vue ' + key, err);
      try { DB.audit('Erreur', `Vue « ${key} » : ${err && err.message ? err.message : 'erreur inconnue'}`); } catch (e) { /* noop */ }
      view.innerHTML = `<div class="card empty"><div class="ico">⚠️</div><h3>Une erreur est survenue, rechargez</h3><p>La page « ${U.esc(r.title)} » n'a pas pu s'afficher. Rechargez l'application (F5) ; vos données sont sauvegardées.</p><div class="form-actions" style="justify-content:center"><button class="btn" onclick="location.reload()">🔄 Recharger</button></div></div>`;
    }
    document.title = `${r.title} — Kalanko Écoles`;
  }

  function setActiveNav(key) {
    document.querySelectorAll('[data-route]').forEach((b) => {
      b.classList.toggle('active', b.dataset.route === key);
      if (b.dataset.route === key) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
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

  /* ---------- Notifications internes de paiement ---------- */
  const NATURE_NOTIF = { salaire: 'Salaire mensuel', avance: 'Avance sur salaire' };
  function myPendingNotifs(user) {
    if (!DB.notifications || !user) return [];
    const rec = DB.users().find((u) => u.username === user.username);
    const uid = user.id || (rec && rec.id);
    if (!uid) return [];
    return DB.notifications().filter((n) => n.toUserId === uid && n.status === 'pending');
  }
  function notifsBtnHTML(user) {
    const list = myPendingNotifs(user);
    if (!list.length) return '';
    return `<button class="icon-btn" id="btn-notifs" title="Notifications de paiement en attente" style="position:relative">🔔<span style="position:absolute;top:-5px;right:-5px;background:#dc2626;color:#fff;border-radius:999px;font-size:10px;line-height:1;padding:3px 6px;font-weight:700">${list.length}</span></button>`;
  }
  function refreshNotifBadge(user) {
    const btn = document.getElementById('btn-notifs');
    const list = myPendingNotifs(user || currentUser());
    if (!list.length) { if (btn) btn.remove(); return; }
    if (btn) {
      const badge = btn.querySelector('span');
      if (badge) badge.textContent = String(list.length);
      else btn.insertAdjacentHTML('beforeend', `<span style="position:absolute;top:-5px;right:-5px;background:#dc2626;color:#fff;border-radius:999px;font-size:10px;line-height:1;padding:3px 6px;font-weight:700">${list.length}</span>`);
    }
  }
  function openNotifsModal() {
    const user = currentUser();
    if (!user || !DB.notifications) return;
    const all = DB.notifications().filter((n) => n.toUserId === user.id);
    const pending = all.filter((n) => n.status === 'pending');
    const done = all.filter((n) => n.status !== 'pending').slice(0, 5);
    const card = (n) => `
      <div style="border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
          <b>💵 ${NATURE_NOTIF[n.payType] || 'Paiement'} — ${U.fcfa(n.amount)}</b>
          ${n.status === 'pending' ? '<span class="badge warn">À confirmer</span>' : '<span class="badge ok">✅ Confirmé</span>'}
        </div>
        <p style="margin:6px 0;font-size:13px">
          Reçu N° ${U.esc(n.receiptNo || '—')} · Mois ${U.esc(n.month || '—')}<br>
          Payé le ${U.fmtDate(n.date)} par ${U.esc(n.method || '—')}<br>
          <b>Payeur :</b> ${U.esc(n.paidByName || '—')}${n.signedBy ? ` (✍️ ${U.esc(n.signedBy)})` : ''}
          ${n.note ? `<br>📝 ${U.esc(n.note)}` : ''}
        </p>
        ${n.status === 'pending'
          ? `<button class="btn" data-confirm="${n.id}">✅ Confirmer la réception du paiement</button>
             <p style="font-size:11.5px;color:var(--muted);margin:6px 0 0">Votre confirmation génère automatiquement le reçu et le signe à votre nom.</p>`
          : `<p style="font-size:12px;color:var(--muted);margin:4px 0 0">✅ Reçu confirmé par ${U.esc(n.confirmedByName || '')} le ${new Date(n.confirmedAt || Date.now()).toLocaleString('fr-FR')}</p>`}
      </div>`;
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:10px">Notifications de paiement de votre établissement.</p>
      ${pending.length ? pending.map(card).join('') : '<p style="font-size:13px">Aucun paiement en attente de confirmation. 🎉</p>'}
      ${done.length ? `<h4 style="margin:14px 0 6px;font-size:13px">Historique récent</h4>${done.map(card).join('')}` : ''}
    </div>`);
    box.querySelectorAll('[data-confirm]').forEach((b) => {
      b.onclick = () => {
        const rec = DB.notifications().find((x) => x.id === b.dataset.confirm);
        if (!rec) return;
        const me = currentUser();
        rec.status = 'confirmed';
        rec.confirmedAt = new Date().toISOString();
        rec.confirmedByName = me.name;
        DB.save();
        DB.audit('Salaire', `Réception de ${NATURE_NOTIF[rec.payType] || 'paiement'} (${U.fcfa(rec.amount)}, reçu ${rec.receiptNo}) confirmée dans l'application par ${me.name} — payé par ${rec.paidByName || '—'}`);
        U.closeModal();
        U.toast('Réception confirmée — le reçu est généré avec vos nom et signature', 'success');
        refreshNotifBadge(me);
        if (window.Views.salaries && Views.salaries.printReceipt) {
          Views.salaries.printReceipt(rec.salaryId, () => App.navigate('dashboard'));
        } else App.navigate('dashboard');
      };
    });
    U.openModal('🔔 Mes notifications', box);
  }

  window.App = { renderLogin, renderApp, navigate, refresh, logout, currentUser, ROUTES, ROLE_LABELS, allowedSchools, schoolName, ALL, FINANCE, DIRECTION, contractModal, openNotifsModal };


})();

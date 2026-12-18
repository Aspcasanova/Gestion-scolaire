/* Plateforme multi-écoles : comptes à rôles, données isolées par établissement. */
(function () {
  'use strict';

  const PLATFORM_KEY = 'gs_platform_v1';
  const SCHOOL_PREFIX = 'gs_school_';
  const SESSION_KEY = 'gs_session_v1';
  const LEGACY_KEY = 'gs_data_v1';

  const ROLES = ['promoteur', 'directeur', 'comptable', 'enseignant', 'surveillant'];

  const defaultSettings = (name) => ({
    schoolName: name || 'École Privée',
    motto: 'Discipline — Travail — Réussite',
    address: 'Bamako, Mali',
    phone: '+223 00 00 00 00',
    year: '2024-2025',
    terms: ['1er Trimestre', '2e Trimestre', '3e Trimestre'],
    termPeriods: [
      { start: '2024-10-01', end: '2024-12-31' },
      { start: '2025-01-01', end: '2025-03-31' },
      { start: '2025-04-01', end: '2025-07-15' }
    ],
    currency: 'FCFA',
    idCardPrimary: '#0b7a3e',
    idCardSecondary: '#f4c430',
    showCardBack: false,
    cardBackText: 'Cette carte est strictement personnelle. Elle doit être portée en permanence dans l\'enceinte de l\'école et présentée à toute demande du personnel.'
  });

  const emptySchoolData = () => ({
    classes: [], subjects: [], teachers: [], staff: [],
    students: [], grades: [], conduct: [], attendance: [], expenses: [],
    payments: [], salaries: [], timetable: [],
    counters: { student: 0, receipt: 0, salary: 0 }
  });

  let platform = null;
  const schoolCaches = new Map();
  let activeCache = null;
  let activeId = null;

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- Plateforme ---------- */
  function loadPlatform() {
    if (platform) return platform;
    try {
      const raw = localStorage.getItem(PLATFORM_KEY);
      if (raw) {
        platform = JSON.parse(raw);
        return platform;
      }
    } catch (e) { /* reseed below */ }
    const legacy = localStorage.getItem(LEGACY_KEY);
    platform = legacy ? migrateLegacy(legacy) : seed();
    savePlatform();
    return platform;
  }

  function savePlatform() {
    try { localStorage.setItem(PLATFORM_KEY, JSON.stringify(platform)); } catch (e) { console.error(e); }
  }

  function newSchoolId() { return 'sc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function migrateLegacy(raw) {
    try {
      const old = JSON.parse(raw);
      const id = 'sc-migrated';
      const data = emptySchoolData();
      ['classes', 'subjects', 'teachers', 'staff', 'students', 'grades', 'conduct', 'attendance', 'payments', 'salaries', 'timetable', 'counters']
        .forEach((k) => { if (old[k] !== undefined) data[k] = old[k]; });
      data.settings = old.settings || defaultSettings();
      localStorage.setItem(SCHOOL_PREFIX + id, JSON.stringify(data));
      const users = (old.users || []).map((u) => ({
        id: u.id || uid('u'),
        username: u.username,
        pass: u.pass,
        name: u.name || u.username,
        role: u.role === 'admin' ? 'directeur' : (ROLES.includes(u.role) ? u.role : 'enseignant'),
        schoolIds: [id],
        linkId: u.linkId || null
      }));
      if (!users.some((u) => u.role === 'promoteur')) {
        users.unshift({ id: uid('u'), username: 'promoteur', pass: 'promoteur123', name: 'Promoteur', role: 'promoteur', schoolIds: [], linkId: null });
      }
      localStorage.removeItem(LEGACY_KEY);
      return { schools: [{ id, status: 'active' }], users };
    } catch (e) {
      return seed();
    }
  }

  /* ---------- Données par école ---------- */
  function loadSchool(id) {
    if (schoolCaches.has(id)) return schoolCaches.get(id);
    let data = null;
    try {
      const raw = localStorage.getItem(SCHOOL_PREFIX + id);
      if (raw) data = JSON.parse(raw);
    } catch (e) { data = null; }
    if (!data || typeof data !== 'object') data = emptySchoolData();
    if (!data.settings) {
      const meta = (loadPlatform().schools || []).find((s) => s.id === id);
      data.settings = defaultSettings(meta ? meta.name : undefined);
    }
    Object.keys(emptySchoolData()).forEach((k) => { if (data[k] === undefined) data[k] = emptySchoolData()[k]; });
    schoolCaches.set(id, data);
    return data;
  }

  function saveSchool(id) {
    const data = schoolCaches.get(id);
    if (!data) return;
    try { localStorage.setItem(SCHOOL_PREFIX + id, JSON.stringify(data)); } catch (e) { console.error(e); }
  }

  /* Remplace les données de l'établissement actif (import de sauvegarde). */
  function replace(data) {
    if (!data || !data.settings || !Array.isArray(data.students)) throw new Error('format');
    if (!activeId) throw new Error('Aucun établissement actif');
    Object.keys(emptySchoolData()).forEach((k) => { if (data[k] === undefined) data[k] = emptySchoolData()[k]; });
    schoolCaches.set(activeId, data);
    activeCache = data;
    try { localStorage.setItem(SCHOOL_PREFIX + activeId, JSON.stringify(data)); } catch (e) { console.error(e); }
  }

  function activeSchoolId() {
    const sess = getSession();
    if (sess && sess.activeSchoolId) {
      const allowed = allowedSchools(sess);
      if (allowed.some((s) => s.id === sess.activeSchoolId)) return sess.activeSchoolId;
      if (allowed.length) return allowed[0].id;
    }
    const all = loadPlatform().schools || [];
    return all.length ? all[0].id : null;
  }

  function load() {
    const id = activeSchoolId();
    if (id !== activeId) { activeCache = loadSchool(id); activeId = id; }
    return activeCache;
  }

  function save() {
    if (activeId) saveSchool(activeId);
  }

  /* ---------- Écoles ---------- */
  /* ---------- Abonnement : essai 60 jours, contrat annuel renouvelable ----------
     Après expiration, les données restent consultables mais la saisie de
     nouveaux enregistrements est bloquée. Rappel affiché 30 jours avant. */
  const TRIAL_DAYS = 60;
  const DAY_MS = 86400000;

  function ensureSub(s) {
    if (!s.sub) {
      s.sub = { trialStart: Date.now(), paidUntil: null, contract: null, payments: [] };
      savePlatform();
    }
    return s.sub;
  }

  function subscription(schoolId) {
    const id = schoolId || activeSchoolId();
    const s = (loadPlatform().schools || []).find((x) => x.id === id);
    if (!s) return null;
    const sub = ensureSub(s);
    const now = Date.now();
    if (sub.paidUntil && now < sub.paidUntil) {
      const daysLeft = Math.ceil((sub.paidUntil - now) / DAY_MS);
      return {
        state: daysLeft <= 30 ? 'actif-fin' : 'actif',
        daysLeft, until: sub.paidUntil, trial: false,
        contract: sub.contract || null, payments: sub.payments || []
      };
    }
    const trialEnd = (sub.trialStart || now) + TRIAL_DAYS * DAY_MS;
    if (now < trialEnd) {
      const daysLeft = Math.ceil((trialEnd - now) / DAY_MS);
      return {
        state: daysLeft <= 30 ? 'essai-fin' : 'essai',
        daysLeft, until: trialEnd, trial: true,
        contract: sub.contract || null, payments: sub.payments || []
      };
    }
    return {
      state: 'expire', daysLeft: 0, until: sub.paidUntil || trialEnd,
      trial: true, contract: sub.contract || null, payments: sub.payments || []
    };
  }

  function canWrite(schoolId) {
    const sub = subscription(schoolId);
    return !sub || sub.state !== 'expire';
  }

  function signContract(schoolId, info) {
    const s = (loadPlatform().schools || []).find((x) => x.id === schoolId);
    if (!s) throw new Error('Établissement introuvable');
    const sub = ensureSub(s);
    const now = Date.now();
    const base = sub.paidUntil && sub.paidUntil > now ? sub.paidUntil : now;
    sub.paidUntil = base + 365 * DAY_MS;
    sub.contract = {
      signedAt: now, name: String(info.name || ''),
      plan: String(info.plan || 'annuel'),
      method: String(info.method || ''), amount: Number(info.amount) || 0,
      reference: String(info.reference || ''), term: '1 an'
    };
    sub.payments = sub.payments || [];
    sub.payments.unshift({
      at: now, amount: sub.contract.amount, method: sub.contract.method,
      reference: sub.contract.reference, until: sub.paidUntil, by: sub.contract.name
    });
    savePlatform();
    audit('Contrat signé', `Abonnement actif jusqu'au ${new Date(sub.paidUntil).toLocaleDateString('fr-FR')} — ${info.name}`);
    return sub;
  }

  /* Accordé à distance par le super-utilisateur (console) : months > 0 active
     ou prolonge ; months = 0 retire l'accès payant (retour essai/expiré). */
  function grantSubscription(schoolId, months) {
    const s = (loadPlatform().schools || []).find((x) => x.id === schoolId);
    if (!s) return;
    const sub = ensureSub(s);
    const now = Date.now();
    if (Number(months) > 0) {
      const base = sub.paidUntil && sub.paidUntil > now ? sub.paidUntil : now;
      sub.paidUntil = base + Number(months) * 30 * DAY_MS;
      audit('Abonnement accordé', `Accès accordé ${months} mois par le super-utilisateur (jusqu'au ${new Date(sub.paidUntil).toLocaleDateString('fr-FR')})`);
    } else {
      sub.paidUntil = null;
      audit('Abonnement retiré', 'Accès payant retiré par le super-utilisateur');
    }
    savePlatform();
  }

  function createSchool(opts) {
    const p = loadPlatform();
    const id = newSchoolId();
    p.schools.push({ id, status: 'active', sub: { trialStart: Date.now(), paidUntil: null, contract: null, payments: [] } });
    const data = emptySchoolData();
    data.settings = Object.assign(defaultSettings(opts.name), {
      motto: opts.motto || data.settings.motto,
      address: opts.address || data.settings.address,
      phone: opts.phone || data.settings.phone,
      year: opts.year || data.settings.year,
      idCardPrimary: opts.idCardPrimary || data.settings.idCardPrimary,
      idCardSecondary: opts.idCardSecondary || data.settings.idCardSecondary
    });
    schoolCaches.set(id, data);
    saveSchool(id);
    savePlatform();
    return id;
  }

  function setSchoolStatus(id, status) {
    const p = loadPlatform();
    const s = p.schools.find((x) => x.id === id);
    if (s) { s.status = status; savePlatform(); }
  }

  /* Révoquer les accès : toutes les sessions ouvertes avant cette date sont invalidées */
  function revokeSchoolAccess(id) {
    const p = loadPlatform();
    const s = p.schools.find((x) => x.id === id);
    if (s) { s.accessRevokedAt = Date.now(); savePlatform(); }
  }

  function deleteSchool(id) {
    const p = loadPlatform();
    p.schools = p.schools.filter((s) => s.id !== id);
    p.users.forEach((u) => { if (u.schoolIds) u.schoolIds = u.schoolIds.filter((x) => x !== id); });
    savePlatform();
    localStorage.removeItem(SCHOOL_PREFIX + id);
    schoolCaches.delete(id);
    if (activeId === id) { activeId = null; activeCache = null; }
  }

  function schools() { return loadPlatform().schools || []; }

  function allowedSchools(sess) {
    const all = loadPlatform().schools || [];
    if (!sess) return all;
    if (sess.role === 'promoteur') return all;
    return all.filter((s) => (sess.schoolIds || []).includes(s.id) && s.status !== 'suspendue');
  }

  function setActiveSchool(id) {
    const sess = getSession();
    if (!sess) return;
    sess.activeSchoolId = id;
    localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    activeId = null; activeCache = null;
  }

  /* ---------- Journal d'audit : sessions et modifications ---------- */
  function audit(action, details) {
    const p = loadPlatform();
    p.auditLogs = p.auditLogs || [];
    const sess = getSession();
    p.auditLogs.unshift({
      id: uid('a'),
      at: Date.now(),
      username: (sess && sess.username) || 'système',
      name: (sess && sess.name) || 'Système',
      role: (sess && sess.role) || '—',
      schoolId: (sess && sess.activeSchoolId) || null,
      action: String(action || ''),
      details: String(details || '')
    });
    if (p.auditLogs.length > 800) p.auditLogs.length = 800;
    savePlatform();
  }

  function auditLogs() { return (loadPlatform().auditLogs || []).slice(); }

  /* ---------- Utilisateurs ---------- */
  function users() { return loadPlatform().users || []; }

  function createUser(u) {
    const p = loadPlatform();
    p.users.push({ id: uid('u'), linkId: null, schoolIds: [], ...u });
    savePlatform();
  }

  /* Activation : l'utilisateur définit son mot de passe avec le code reçu par WhatsApp */
  function activateUser(userId, code, newPassword) {
    const p = loadPlatform();
    const u = (p.users || []).find((x) => x.id === userId);
    if (!u) return { ok: false, error: 'Utilisateur introuvable.' };
    if (u.pass) return { ok: false, error: 'Ce compte est déjà activé.' };
    if (String(code).trim() !== String(u.setupCode || '')) return { ok: false, error: 'Code d\'activation incorrect.' };
    if (!newPassword || newPassword.length < 4) return { ok: false, error: 'Mot de passe trop court (4 caractères minimum).' };
    u.pass = newPassword;
    delete u.setupCode;
    savePlatform();
    return { ok: true, user: u };
  }

  /* ---------- Session ---------- */
  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
  }
  function setSession(user, activeSchoolIdArg) {
    if (!user) { localStorage.removeItem(SESSION_KEY); activeId = null; activeCache = null; return; }
    const sess = {
      username: user.username, role: user.role, name: user.name,
      schoolIds: user.schoolIds || [], linkId: user.linkId || null,
      activeSchoolId: activeSchoolIdArg || null,
      /* Session unique : un seul jeton actif par compte ; ouvrir une session
         ailleurs invalide les sessions précédentes. */
      token: 'tk-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      issuedAt: Date.now()
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    activeId = null; activeCache = null;
  }

  /* ---------- Compteurs ---------- */
  function nextStudentMatricule() {
    const d = load();
    d.counters.student += 1;
    save();
    return d.settings.year.slice(0, 4) + '-' + String(d.counters.student).padStart(4, '0');
  }
  function nextReceiptNo() {
    const d = load();
    d.counters.receipt += 1;
    save();
    return 'R' + d.counters.receipt.toString().padStart(5, '0');
  }
  function nextSalaryReceiptNo() {
    const d = load();
    d.counters.salary += 1;
    save();
    return 'S' + d.counters.salary.toString().padStart(5, '0');
  }

  /* ---------- Jeu de démonstration ---------- */
  function buildDemoData(profile) {
    const data = emptySchoolData();
    const tCount = profile.small ? 2 : 4;
    const classDefs = profile.small
      ? [['6e A', 'Collège', 40000], ['5e A', 'Collège', 40000]]
      : [['6e A', 'Collège', 45000], ['5e B', 'Collège', 45000], ['3e A', 'Collège', 55000], ['2nde S', 'Lycée', 65000]];
    classDefs.forEach((c, i) => data.classes.push({ id: 'c' + (i + 1), name: c[0], level: c[1], fee: c[2], mainTeacherId: 't' + ((i % tCount) + 1) }));

    const teacherDefs = profile.small
      ? [['Bakary', 'Koné', 'Mathématiques', 120000], ['Rokia', 'Fané', 'Français', 115000]]
      : [['Amadou', 'Traoré', 'Mathématiques', 150000], ['Fatoumata', 'Diallo', 'Français', 140000], ['Ibrahim', 'Keïta', 'Sciences', 145000], ['Aïssata', 'Coulibaly', 'Anglais', 130000]];
    teacherDefs.forEach((t, i) => data.teachers.push({ id: 't' + (i + 1), firstName: t[0], lastName: t[1], specialty: t[2], salary: t[3], phone: '+223 76 00 00 0' + i, email: '' }));

    [['Oumar', 'Sissoko', 'Surveillant général', 90000], ['Mariam', 'Bah', 'Comptable', 110000]].forEach((p, i) =>
      data.staff.push({ id: 'p' + (i + 1), firstName: p[0], lastName: p[1], position: p[2], salary: p[3], phone: '+223 66 11 22 3' + i }));

    const subjectDefs = [['Français', 4], ['Mathématiques', 4], ['Anglais', 2], ['SVT', 3], ['Histoire-Géographie', 2]];
    subjectDefs.forEach((s, i) => data.subjects.push({ id: 's' + (i + 1), name: s[0], coefficient: s[1] }));

    const firstNames = ['Moussa', 'Oumou', 'Seydou', 'Mariam', 'Bakary', 'Kadidia', 'Cheick', 'Rokia', 'Modibo', 'Djénéba', 'Souleymane', 'Aminata'];
    const lastNames = ['Sanogo', 'Maïga', 'Cissé', 'Sissoko', 'Dembélé', 'Konaté'];
    let n = 0;
    data.classes.forEach((c) => {
      const count = profile.small ? 5 : 7;
      for (let i = 0; i < count; i++) {
        n += 1;
        data.students.push({
          id: 'st' + c.id + n,
          matricule: '2024-' + String(n).padStart(4, '0'),
          firstName: firstNames[n % firstNames.length],
          lastName: lastNames[(n * 5) % lastNames.length],
          sex: n % 2 === 0 ? 'F' : 'M',
          birthDate: '201' + (n % 4) + '-0' + ((n % 9) + 1) + '-1' + (n % 9),
          classId: c.id,
          guardian: 'Père',
          guardianName: lastNames[(n + 2) % lastNames.length] + ' ' + firstNames[(n + 3) % firstNames.length],
          phone: '+223 7' + (n % 8) + ' 12 34 5' + n % 10,
          address: 'Bamako',
          status: 'actif',
          enrolledAt: '2024-10-01'
        });
      }
    });

    data.students.forEach((st, si) => {
      data.subjects.forEach((sub) => {
        ['devoir1', 'devoir2', 'composition'].forEach((tp, ti) => {
          data.grades.push({
            id: 'g' + si + sub.id + tp,
            studentId: st.id, subjectId: sub.id, term: 1, type: tp,
            value: Math.round((6 + ((si * 7 + sub.name.length * 3 + ti * 11) % 140) / 10) * 4) / 4
          });
        });
      });
      data.conduct.push({ id: 'cd' + si, studentId: st.id, term: 1, value: 5 + (si % 6), remark: '' });
    });

    const months = ['2024-10', '2024-11', '2024-12'];
    data.students.forEach((st, si) => {
      data.payments.push({
        id: 'pi' + si, receiptNo: 'R' + String(si + 1).padStart(5, '0'),
        studentId: st.id, date: '2024-10-05', term: 1, type: 'inscription',
        amount: 25000, method: 'espèces', note: 'Inscription'
      });
      months.forEach((m, mi) => {
        if ((si + mi) % 4 === 0) return;
        data.payments.push({
          id: 'p' + si + mi, receiptNo: 'R' + String(100 + si * 3 + mi).padStart(5, '0'),
          studentId: st.id, date: m + '-05', term: 1, type: 'scolarite',
          amount: (data.classes.find((c) => c.id === st.classId) || {}).fee || 45000,
          method: si % 3 === 0 ? 'Orange Money' : 'espèces', note: 'Mensualité ' + m
        });
      });
    });

    const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
    const hours = [['08:00', '10:00'], ['10:15', '12:15'], ['13:00', '15:00'], ['15:15', '17:15']];
    data.classes.forEach((c) => {
      days.forEach((day, di) => {
        hours.forEach((h, hi) => {
          data.timetable.push({
            id: 'tt' + c.id + di + hi, classId: c.id, day,
            start: h[0], end: h[1],
            subjectId: data.subjects[(di * 2 + hi) % data.subjects.length].id,
            teacherId: data.teachers[(di + hi) % data.teachers.length].id
          });
        });
      });
    });

    data.counters = { student: n, receipt: 200, salary: 0 };
    return data;
  }

  function seed() {
    const s1 = newSchoolId();
    const s2 = newSchoolId();
    const dataA = buildDemoData({ small: false });
    dataA.settings = Object.assign(defaultSettings('École Privée La Réussite'), { motto: 'Discipline — Travail — Réussite' });
    const dataB = buildDemoData({ small: true });
    dataB.settings = Object.assign(defaultSettings('Complexe Scolaire L\'Excellence'), {
      motto: 'Excellence — Rigueur — Avenir',
      idCardPrimary: '#1f618d', idCardSecondary: '#aed6f1'
    });
    schoolCaches.set(s1, dataA);
    schoolCaches.set(s2, dataB);
    saveSchool(s1);
    saveSchool(s2);
    return {
      schools: [{ id: s1, status: 'active' }, { id: s2, status: 'active' }],
      users: [
        { id: 'u1', username: 'promoteur', pass: 'promoteur123', name: 'Promoteur Kalanko', role: 'promoteur', schoolIds: [], linkId: null },
        { id: 'u2', username: 'directeur', pass: 'directeur123', name: 'M. Diarra (Directeur)', role: 'directeur', schoolIds: [s1, s2], linkId: null },
        { id: 'u3', username: 'comptable', pass: 'compta123', name: 'Mme Bah (Comptable)', role: 'comptable', schoolIds: [s1], linkId: null },
        { id: 'u4', username: 'enseignant', pass: 'prof123', name: 'M. Traoré (Enseignant)', role: 'enseignant', schoolIds: [s1], linkId: 't1' },
        { id: 'u5', username: 'surveillant', pass: 'surv123', name: 'M. Sissoko (Surveillant)', role: 'surveillant', schoolIds: [s1], linkId: 'p1' }
      ]
    };
  }

  window.DB = {
    ROLES, load, save, replace, loadSchool, savePlatform, platform: loadPlatform,
    activeSchoolId,
    createSchool, setSchoolStatus, revokeSchoolAccess, deleteSchool, schools, allowedSchools, setActiveSchool,
    subscription, canWrite, signContract, grantSubscription,
    users, createUser, activateUser, audit, auditLogs, getSession, setSession,
    nextStudentMatricule, nextReceiptNo, nextSalaryReceiptNo, uid,
    reset: () => {
      Object.keys(localStorage).filter((k) => k.startsWith('gs_')).forEach((k) => localStorage.removeItem(k));
      platform = null; schoolCaches.clear(); activeId = null; activeCache = null;
      platform = seed(); savePlatform();
      return platform;
    }
  };
})();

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
    payments: [], salaries: [], timetable: [], notifications: [],
    counters: { student: 0, receipt: 0, salary: 0 }
  });

  let platform = null;
  const schoolCaches = new Map();
  let activeCache = null;
  let activeId = null;

  /* ---------- Magasin local avec chiffrement facultatif (Sec) ----------
     Chiffrement activé : le texte clair ne vit qu'en mémoire (plainStore),
     localStorage ne contient que des blobs AES-GCM (gs_enc_*). */
  const plainStore = new Map();
  let encQueue = new Map();
  let encFlushScheduled = false;

  function encOn() { return window.Sec && Sec.encryptionEnabled() && Sec.sessionKeyB64(); }

  function storeGet(key) {
    if (encOn()) return plainStore.has(key) ? plainStore.get(key) : null;
    return localStorage.getItem(key);
  }
  function storeSet(key, val) {
    if (encOn()) {
      plainStore.set(key, val);
      encQueue.set(key, val);
      scheduleEncFlush();
      return;
    }
    try { localStorage.setItem(key, val); } catch (e) {
      console.error(e);
      if (typeof window !== 'undefined' && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent('gs-storage-error', {
          detail: { message: 'Votre stockage local est plein ou indisponible. Exportez une sauvegarde avant de continuer.' }
        }));
      }
    }
  }
  function storeDel(key) {
    if (encOn()) {
      plainStore.delete(key);
      localStorage.removeItem('gs_enc_' + key);
      return;
    }
    localStorage.removeItem(key);
  }
  function scheduleEncFlush() {
    if (encFlushScheduled) return;
    encFlushScheduled = true;
    Promise.resolve().then(flushEnc);
  }
  async function flushEnc() {
    encFlushScheduled = false;
    if (!encOn()) return;
    const batch = new Map(encQueue);
    encQueue = new Map();
    try {
      const key = await Sec.importKeyB64(Sec.sessionKeyB64());
      for (const [k, val] of batch) {
        const blob = await Sec.encryptText(key, val);
        localStorage.setItem('gs_enc_' + k, JSON.stringify(blob));
      }
    } catch (e) {
      console.error('Chiffrement :', e);
      if (typeof window !== 'undefined' && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent('gs-storage-error', {
          detail: { message: 'Les données chiffrées n’ont pas pu être enregistrées. Exportez une sauvegarde.' }
        }));
      }
    }
  }
  /* Déverrouillage : déchiffre toutes les entrées en mémoire. */
  async function unlockStore(pass) {
    const m = Sec.encMeta();
    if (!m.enabled) throw new Error('Chiffrement non activé');
    const key = await Sec.deriveKey(pass, m.salt);
    const check = await Sec.decryptText(key, m.check).catch(() => null);
    if (check !== 'kalanko-ok') throw new Error('Phrase secrète incorrecte');
    Sec.setSessionKeyB64(await Sec.exportKeyB64(key));
    const encKeys = Object.keys(localStorage).filter((k) => k.startsWith('gs_enc_'));
    for (const ek of encKeys) {
      const realKey = ek.slice('gs_enc_'.length);
      try {
        const blob = JSON.parse(localStorage.getItem(ek));
        plainStore.set(realKey, await Sec.decryptText(key, blob));
      } catch (e) { console.error('Déchiffrement ' + realKey, e); }
    }
    return true;
  }
  async function enableStoreEncryption(pass) {
    await Sec.enableEncryption(pass);
    const keys = [PLATFORM_KEY, SESSION_KEY].concat(Object.keys(localStorage).filter((k) => k.startsWith(SCHOOL_PREFIX)).map((k) => k));
    for (const k of keys) {
      const raw = localStorage.getItem(k);
      if (raw !== null) { plainStore.set(k, raw); encQueue.set(k, raw); }
    }
    await flushEnc();
    for (const k of keys) localStorage.removeItem(k);
  }
  async function disableStoreEncryption(pass) {
    const encKeys = Object.keys(localStorage).filter((k) => k.startsWith('gs_enc_'));
    const key = await Sec.deriveKey(pass, Sec.encMeta().salt);
    for (const ek of encKeys) {
      const realKey = ek.slice('gs_enc_'.length);
      try {
        const blob = JSON.parse(localStorage.getItem(ek));
        const val = await Sec.decryptText(key, blob);
        localStorage.setItem(realKey, val);
        localStorage.removeItem(ek);
        plainStore.delete(realKey);
      } catch (e) { throw new Error('Phrase secrète incorrecte'); }
    }
    await Sec.disableEncryption(pass);
    localStorage.removeItem(Sec.ENC_META_KEY);
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- Plateforme ---------- */
  function loadPlatform() {
    if (platform) return platform;
    try {
      const raw = storeGet(PLATFORM_KEY);
      if (raw) {
        platform = JSON.parse(raw);
        purgeDemoData(platform);
        return platform;
      }
    } catch (e) { /* reseed below */ }
    const legacy = localStorage.getItem(LEGACY_KEY);
    platform = legacy ? migrateLegacy(legacy) : seed();
    savePlatform();
    return platform;
  }

  function savePlatform() {
    storeSet(PLATFORM_KEY, JSON.stringify(platform));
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
      storeSet(SCHOOL_PREFIX + id, JSON.stringify(data));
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
        users.unshift({ id: uid('u'), username: 'promoteur', pass: '', name: 'Promoteur', role: 'promoteur', schoolIds: [], linkId: null });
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
      const raw = storeGet(SCHOOL_PREFIX + id);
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
    storeSet(SCHOOL_PREFIX + id, JSON.stringify(data));
  }

  /* Remplace les données de l'établissement actif (import de sauvegarde). */
  function replace(data) {
    if (!data || !data.settings || !Array.isArray(data.students)) throw new Error('format');
    if (!activeId) throw new Error('Aucun établissement actif');
    Object.keys(emptySchoolData()).forEach((k) => { if (data[k] === undefined) data[k] = emptySchoolData()[k]; });
    schoolCaches.set(activeId, data);
    activeCache = data;
    storeSet(SCHOOL_PREFIX + activeId, JSON.stringify(data));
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
    if (id !== activeId) { activeCache = id ? loadSchool(id) : null; activeId = id; }
    if (!activeCache) {
      /* Aucun établissement actif (première installation) : jeu de données
         éphémère, non persisté, le temps de créer la première école. */
      const ephemeral = emptySchoolData();
      ephemeral.settings = defaultSettings('Mon École');
      return ephemeral;
    }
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
    audit('Contrat signé', `Abonnement actif jusqu'au ${new Date(sub.paidUntil).toLocaleDateString('fr-FR')} — ${info.name}`, schoolId);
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
      audit('Abonnement accordé', `Accès accordé ${months} mois par le super-utilisateur (jusqu'au ${new Date(sub.paidUntil).toLocaleDateString('fr-FR')})`, schoolId);
    } else {
      sub.paidUntil = null;
      audit('Abonnement retiré', 'Accès payant retiré par le super-utilisateur', schoolId);
    }
    savePlatform();
  }

  function createSchool(opts) {
    const p = loadPlatform();
    const id = newSchoolId();
    p.schools.push({ id, status: 'active', sub: { trialStart: Date.now(), paidUntil: null, contract: null, payments: [] } });
    const data = emptySchoolData();
    const settings = defaultSettings(opts.name);
    settings.motto = opts.motto || settings.motto;
    settings.address = opts.address || settings.address;
    settings.phone = opts.phone || settings.phone;
    settings.year = opts.year || settings.year;
    settings.idCardPrimary = opts.idCardPrimary || settings.idCardPrimary;
    settings.idCardSecondary = opts.idCardSecondary || settings.idCardSecondary;
    data.settings = settings;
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
    storeDel(SCHOOL_PREFIX + id);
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
    storeSet(SESSION_KEY, JSON.stringify(sess));
    activeId = null; activeCache = null;
  }

  /* ---------- Journal d'audit : sessions et modifications ---------- */
  function audit(action, details, schoolIdArg) {
    const p = loadPlatform();
    p.auditLogs = p.auditLogs || [];
    const sess = getSession();
    p.auditLogs.unshift({
      id: uid('a'),
      at: Date.now(),
      username: (sess && sess.username) || 'système',
      name: (sess && sess.name) || 'Système',
      role: (sess && sess.role) || '—',
      schoolId: schoolIdArg !== undefined ? schoolIdArg : ((sess && sess.activeSchoolId) || null),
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
    try { const raw = storeGet(SESSION_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function setSession(user, activeSchoolIdArg) {
    if (!user) { storeDel(SESSION_KEY); activeId = null; activeCache = null; return; }
    const sess = {
      id: user.id,
      username: user.username, role: user.role, name: user.name,
      schoolIds: user.schoolIds || [], linkId: user.linkId || null,
      activeSchoolId: activeSchoolIdArg || null,
      /* Session unique : un seul jeton actif par compte ; ouvrir une session
         ailleurs invalide les sessions précédentes. */
      token: 'tk-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      issuedAt: Date.now()
    };
    storeSet(SESSION_KEY, JSON.stringify(sess));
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

  /* ---------- Démarrage propre : aucune donnée ni compte de démonstration ---------- */
  function seed() {
    return { schools: [], users: [], demoPurged: true };
  }

  /* Purge définitive (une seule fois) des comptes et écoles de démonstration
     créés par les anciennes versions : écoles aux identifiants sans tiret
     (c1, stc1, t1…) et comptes conservant leur mot de passe par défaut. */
  function looksDemo(data) {
    const ids = [];
    if (data.classes && data.classes[0]) ids.push(data.classes[0].id);
    if (data.students && data.students[0]) ids.push(data.students[0].id);
    if (data.teachers && data.teachers[0]) ids.push(data.teachers[0].id);
    if (data.staff && data.staff[0]) ids.push(data.staff[0].id);
    return ids.length > 0 && ids.every((x) => !String(x).includes('-'));
  }

  const DEMO_ACCOUNTS = [
    ['promoteur', 'promoteur123'], ['directeur', 'directeur123'],
    ['comptable', 'compta123'], ['enseignant', 'prof123'], ['surveillant', 'surv123']
  ];

  function purgeDemoData(pl) {
    if (pl.demoPurged) return;
    const demoSchools = (pl.schools || []).filter((s) => {
      let d = null;
      try { const raw = storeGet(SCHOOL_PREFIX + s.id); d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
      return d && looksDemo(d);
    });
    const demoIds = demoSchools.map((s) => s.id);
    const demoUsers = (pl.users || []).filter((u) =>
      !u.googleEmail && DEMO_ACCOUNTS.some(([un, pw]) => u.username === un && u.pass === pw));
    if (demoSchools.length || demoUsers.length) {
      pl.schools = (pl.schools || []).filter((s) => !demoIds.includes(s.id));
      demoIds.forEach((id) => { storeDel(SCHOOL_PREFIX + id); schoolCaches.delete(id); });
      pl.users = (pl.users || []).filter((u) => !demoUsers.includes(u));
      const sess = getSession();
      if (sess && demoUsers.some((u) => u.username === sess.username)) storeDel(SESSION_KEY);
      savePlatform();
    }
    pl.demoPurged = true;
    savePlatform();
  }


  /* Notifications internes : messages de paiement dans le compte du bénéficiaire. */
  function notifications() {
    const d = load();
    if (!d.notifications) d.notifications = [];
    return d.notifications;
  }
  function createNotification(n) {
    const list = notifications();
    const rec = Object.assign({ id: uid('nt'), status: 'pending', createdAt: new Date().toISOString() }, n);
    list.unshift(rec);
    save();
    return rec;
  }

  window.DB = {
    ROLES, load, save, replace, loadSchool, savePlatform, platform: loadPlatform,
    notifications, createNotification,
    activeSchoolId,
    createSchool, setSchoolStatus, revokeSchoolAccess, deleteSchool, schools, allowedSchools, setActiveSchool,
    subscription, canWrite, signContract, grantSubscription,
    users, createUser, activateUser, audit, auditLogs, getSession, setSession,
    nextStudentMatricule, nextReceiptNo, nextSalaryReceiptNo, uid,
    reset: () => {
      Object.keys(localStorage).filter((k) => k.startsWith('gs_')).forEach((k) => localStorage.removeItem(k));
      sessionStorage.removeItem('gs_enckey');
      plainStore.clear(); encQueue.clear();
      platform = null; schoolCaches.clear(); activeId = null; activeCache = null;
      platform = seed(); savePlatform();
      return platform;
    },
    security: {
      unlockStore, enableStoreEncryption, disableStoreEncryption,
      needsUnlock: () => window.Sec && Sec.encryptionEnabled() && !Sec.sessionKeyB64()
    }
  };
})();

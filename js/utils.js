/* Utilitaires partagés : formatage, calculs scolaires, helpers DOM. */
(function () {
  'use strict';

  const nf = new Intl.NumberFormat('fr-FR');

  function fcfa(amount) {
    if (amount === null || amount === undefined || isNaN(amount)) return '—';
    return nf.format(Math.round(amount)) + ' FCFA';
  }

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function initials(prenom, nom) {
    return ((prenom || '')[0] || '') + ((nom || '')[0] || '');
  }

  /* ---------- Sélecteurs ---------- */
  function classById(id) { return DB.load().classes.find((c) => c.id === id) || null; }
  function studentById(id) { return DB.load().students.find((s) => s.id === id) || null; }
  function subjectById(id) { return DB.load().subjects.find((s) => s.id === id) || null; }
  function teacherById(id) { return DB.load().teachers.find((t) => t.id === id) || null; }
  function studentName(st) { return st ? `${st.lastName || ''} ${st.firstName || ''}`.trim() : '—'; }
  function studentsOfClass(classId) {
    return DB.load().students.filter((s) => s.classId === classId && s.status !== 'radié' && s.status !== 'diplômé')
      .sort((a, b) => (a.lastName + a.firstName).localeCompare(b.lastName + b.firstName, 'fr'));
  }

  /* ---------- Calculs scolaires ---------- */
  /* Évaluations illimitées : interrogations et devoirs ajoutés par matière et trimestre.
     Une évaluation = { id, subjectId, term, kind: 'interro'|'devoir', label }.
     La composition est fixe (toujours comptée, coef. 2). Les anciennes notes
     (devoir1, interro2…) sont converties automatiquement en évaluations. */
  function ensureEvals(d) {
    if (d.evals) return;
    d.evals = [];
    const legacyLabels = {
      devoir1: 'Devoir 1', devoir2: 'Devoir 2',
      interro1: 'Interrogation 1', interro2: 'Interrogation 2',
      interro3: 'Interrogation 3', interro4: 'Interrogation 4'
    };
    const seen = new Set();
    d.grades.forEach((g) => {
      if (g.type === 'composition' || seen.has(g.type)) return;
      seen.add(g.type);
      d.evals.push({
        id: g.type,
        subjectId: g.subjectId,
        term: Number(g.term),
        kind: /^interro/.test(g.type) ? 'interro' : 'devoir',
        label: legacyLabels[g.type] || g.type
      });
    });
    DB.save();
  }

  function evalsFor(subjectId, term) {
    const d = DB.load();
    ensureEvals(d);
    return d.evals.filter((e) => e.subjectId === subjectId && Number(e.term) === Number(term));
  }

  function addEval(subjectId, term, kind) {
    const d = DB.load();
    ensureEvals(d);
    const n = d.evals.filter((e) => e.subjectId === subjectId && Number(e.term) === Number(term) && e.kind === kind).length + 1;
    const ev = {
      id: DB.uid('ev'),
      subjectId,
      term: Number(term),
      kind,
      label: (kind === 'interro' ? 'Interrogation ' : 'Devoir ') + n
    };
    d.evals.push(ev);
    DB.save();
    return ev;
  }

  function removeEval(evalId) {
    const d = DB.load();
    d.evals = (d.evals || []).filter((e) => e.id !== evalId);
    d.grades = d.grades.filter((g) => g.type !== evalId);
    DB.save();
  }

  function renameEval(evalId, label) {
    const d = DB.load();
    const ev = (d.evals || []).find((e) => e.id === evalId);
    if (ev && label && label.trim()) {
      ev.label = label.trim();
      DB.save();
    }
  }

  function gradeConfigKey(subjectId, term) {
    return subjectId + '|' + term;
  }

  function countedTypes(subjectId, term) {
    const d = DB.load();
    ensureEvals(d);
    const evalIds = d.evals
      .filter((e) => e.subjectId === subjectId && Number(e.term) === Number(term))
      .map((e) => e.id);
    const cfg = (d.gradeConfig || {})[gradeConfigKey(subjectId, term)];
    if (cfg && Array.isArray(cfg.counted)) {
      const set = new Set(cfg.counted);
      set.add('composition');
      return evalIds.filter((id) => set.has(id)).concat(['composition']);
    }
    return evalIds.concat(['composition']);
  }

  function setCountedTypes(subjectId, term, keys) {
    const d = DB.load();
    d.gradeConfig = d.gradeConfig || {};
    d.gradeConfig[gradeConfigKey(subjectId, term)] = { counted: [...new Set(keys.filter((k) => k !== 'composition'))] };
    DB.save();
  }

  /* Cycle : Collège/Lycée (7e-9e année et plus) -> note de trimestre (composition)
     calculée à part, moyenne = (note de classe + note de trimestre) / 2.
     Primaire/Préscolaire -> composition intégrée à la note de classe (coef. 2). */
  function classCycle(classId) {
    const c = classById(classId);
    return c && (c.level === 'Collège' || c.level === 'Lycée') ? 'college' : 'primaire';
  }

  function subjectAverageParts(studentId, subjectId, term) {
    const d = DB.load();
    const rows = d.grades.filter(
      (g) => g.studentId === studentId && g.subjectId === subjectId && Number(g.term) === Number(term)
    );
    if (!rows.length) return null;
    const round = (v) => Math.round(v * 100) / 100;
    const counted = countedTypes(subjectId, term);
    const st = studentById(studentId);

    if (st && classCycle(st.classId) === 'college') {
      const classRows = rows.filter((g) => g.type !== 'composition' && counted.includes(g.type));
      const compo = rows.find((g) => g.type === 'composition');
      const classAvg = classRows.length
        ? classRows.reduce((a, g) => a + (Number(g.value) || 0), 0) / classRows.length
        : null;
      const termAvg = compo !== undefined ? Number(compo.value) || 0 : null;
      const avg = classAvg !== null && termAvg !== null ? (classAvg + termAvg) / 2
        : classAvg !== null ? classAvg
        : termAvg;
      return { classAvg, termAvg, avg: avg !== null ? round(avg) : null };
    }

    const used = rows.filter((g) => counted.includes(g.type));
    if (!used.length) return null;
    let sum = 0, w = 0;
    used.forEach((g) => {
      const wi = g.type === 'composition' ? 2 : 1;
      sum += (Number(g.value) || 0) * wi;
      w += wi;
    });
    return { classAvg: null, termAvg: null, avg: w ? round(sum / w) : null };
  }

  function subjectAverage(studentId, subjectId, term) {
    const p = subjectAverageParts(studentId, subjectId, term);
    return p ? p.avg : null;
  }

  function termReport(studentId, term) {
    const st = studentById(studentId);
    const college = st && classCycle(st.classId) === 'college';
    const rows = DB.load().subjects.map((sub) => {
      const parts = subjectAverageParts(studentId, sub.id, term);
      const avg = parts ? parts.avg : null;
      return {
        subject: sub, avg,
        classAvg: college && parts ? parts.classAvg : null,
        termAvg: college && parts ? parts.termAvg : null,
        points: avg === null ? null : avg * sub.coefficient
      };
    });
    const done = rows.filter((r) => r.avg !== null);
    const totalCoef = done.reduce((a, r) => a + r.subject.coefficient, 0);
    const totalPoints = done.reduce((a, r) => a + r.points, 0);
    const moyenne = totalCoef ? Math.round((totalPoints / totalCoef) * 100) / 100 : null;
    return { student: st, rows, totalCoef, totalPoints, moyenne };
  }

  function mention(moy) {
    if (moy === null) return { label: '—', cls: 'muted' };
    if (moy >= 16) return { label: 'Très Bien', cls: 'ok' };
    if (moy >= 14) return { label: 'Bien', cls: 'ok' };
    if (moy >= 12) return { label: 'Assez Bien', cls: 'info' };
    if (moy >= 10) return { label: 'Passable', cls: 'warn' };
    return { label: 'Insuffisant', cls: 'danger' };
  }

  function classRanking(classId, term) {
    return studentsOfClass(classId)
      .map((s) => ({ student: s, report: termReport(s.id, term) }))
      .filter((r) => r.report.moyenne !== null)
      .sort((a, b) => b.report.moyenne - a.report.moyenne);
  }

  /* ---------- Finances ---------- */
  function expectedForStudent(st) {
    const c = classById(st.classId);
    return (c ? c.fee : 0) * 9;
  }

  function paidForStudent(studentId, term) {
    return DB.load().payments
      .filter((p) => p.studentId === studentId && (term ? Number(p.term) === Number(term) : true))
      .reduce((a, p) => a + (Number(p.amount) || 0), 0);
  }

  /* ---------- Bourses & échéanciers de paiement ---------- */
  function scheduleOfClass(classId) {
    const c = classById(classId);
    const list = c && Array.isArray(c.schedule) ? c.schedule : [];
    return list.slice().sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
  }

  /* Base de calcul complète de l'élève : échéancier s'il existe, sinon frais mensuels × 9. */
  function fullDueBase(st) {
    const sched = scheduleOfClass(st.classId).filter((t) => trancheApplies(t, st));
    return sched.length ? sched.reduce((a, t) => a + (Number(t.amount) || 0), 0) : expectedForStudent(st);
  }

  /* Prise en charge (bourse) d'un élève : réduction appliquée au dû.
     totale → tout couvert ; partielle → pourcentage ou montant fixe.
     La réduction est ramenée à un taux appliqué à chaque tranche. */
  function aidRate(st) {
    const a = st && st.aid;
    if (!a || !a.type || a.type === 'aucune') return 1;
    if (a.type === 'totale') return 0;
    if (a.type === 'partielle') {
      const pct = Number(a.percent) || 0;
      if (pct > 0) return Math.max(0, 1 - pct / 100);
      const amt = Number(a.amount) || 0;
      if (amt > 0) { const base = fullDueBase(st); return base ? Math.max(0, 1 - amt / base) : 1; }
      return 1;
    }
    return 1;
  }

  function aidForStudent(st) {
    const a = st && st.aid;
    if (!a || !a.type || a.type === 'aucune') return { type: 'aucune', reduction: 0 };
    const base = fullDueBase(st);
    return { type: a.type, reduction: Math.round(base * (1 - aidRate(st))) };
  }

  function aidLabel(st) {
    const a = st && st.aid;
    if (!a || !a.type || a.type === 'aucune') return '';
    if (a.type === 'totale') return 'Bourse totale';
    if (a.type === 'partielle') {
      const pct = Number(a.percent) || 0;
      if (pct > 0) return `Bourse ${pct}%`;
      const amt = Number(a.amount) || 0;
      return amt ? `Bourse ${fcfa(amt)}` : 'Bourse partielle';
    }
    return '';
  }

  /* Une tranche s'applique à l'élève si elle est ouverte à tous (pas de date
     de début) ou si l'élève était déjà inscrit à cette date (arrivée en cours
     d'année : les tranches passées ne lui sont pas facturées). */
  function trancheApplies(t, st) {
    if (!t.fromDate) return true;
    return Boolean(st.enrolledAt && st.enrolledAt <= t.fromDate) || Boolean(!st.enrolledAt);
  }

  /* Montant réellement dû par l'élève à la date asOf :
     échéancier de la classe s'il existe (sinon frais mensuels × 9),
     multiplié par le taux restant après bourse. */
  function dueForStudent(st, asOf) {
    const date = asOf || todayISO();
    const rate = aidRate(st);
    const sched = scheduleOfClass(st.classId);
    if (!sched.length) return Math.round(expectedForStudent(st) * rate);
    const base = sched.filter((t) => trancheApplies(t, st) && (t.dueDate || '9999-12-31') <= date)
      .reduce((a, t) => a + (Number(t.amount) || 0), 0);
    return Math.max(0, Math.round(base * rate));
  }

  /* Prochaine tranche non encore couverte par les paiements de l'élève. */
  function nextTranche(st) {
    const sched = scheduleOfClass(st.classId).filter((t) => trancheApplies(t, st));
    if (!sched.length) return null;
    const rate = aidRate(st);
    const paid = paidForStudent(st.id);
    let cumul = 0;
    for (const t of sched) {
      cumul += Number(t.amount) || 0;
      if (Math.round(cumul * rate) > paid) return t;
    }
    return null;
  }

  /* Montant en retard : somme des tranches échues non couvertes, 0 si à jour. */
  function overdueForStudent(st, asOf) {
    const date = asOf || todayISO();
    const sched = scheduleOfClass(st.classId);
    const rate = aidRate(st);
    if (!sched.length) {
      const bal = Math.round(expectedForStudent(st) * rate) - paidForStudent(st.id);
      return bal > 0 ? bal : 0;
    }
    const paid = paidForStudent(st.id);
    let cumul = 0;
    sched.filter((t) => trancheApplies(t, st)).forEach((t) => {
      if ((t.dueDate || '9999-12-31') <= date) cumul += Number(t.amount) || 0;
    });
    const dueNow = Math.round(cumul * rate);
    return dueNow > paid ? dueNow - paid : 0;
  }

  /* Nombre de jours de retard sur la première tranche non couverte (0 si à jour). */
  function lateDays(st, asOf) {
    const date = asOf || todayISO();
    const sched = scheduleOfClass(st.classId).filter((t) => trancheApplies(t, st));
    if (!sched.length) return 0;
    const rate = aidRate(st);
    const paid = paidForStudent(st.id);
    let cumul = 0;
    for (const t of sched) {
      cumul += Number(t.amount) || 0;
      if (Math.round(cumul * rate) > paid) {
        if (t.dueDate && t.dueDate <= date) {
          return Math.floor((new Date(date) - new Date(t.dueDate)) / 86400000);
        }
        return 0;
      }
    }
    return 0;
  }

  /* Statut de paiement : 🟢 à jour / 🟠 en retard / 🔴 très en retard (échéance dépassée de plus de 30 jours). */
  function paymentStatus(st, asOf) {
    const overdue = overdueForStudent(st, asOf);
    if (!overdue) return { cls: 'ok', label: 'À jour', overdue: 0 };
    const days = lateDays(st, asOf);
    return { cls: days > 30 ? 'danger' : 'warn', label: days > 30 ? 'Très en retard' : 'En retard', overdue };
  }

  function monthKey(iso) { return (iso || '').slice(0, 7); }

  /* ---------- Journal d'audit ---------- */
  function audit(action, details) {
    if (DB.audit) DB.audit(action, details);
  }

  /* ---------- Relance WhatsApp des impayés ---------- */
  function paymentReminder(studentId) {
    const st = studentById(studentId);
    if (!st) return null;
    const d = DB.load();
    const due = dueForStudent(st);
    const paid = paidForStudent(st.id);
    const balance = Math.max(0, due - paid);
    const cls = classById(st.classId);
    const nt = nextTranche(st);
    const sched = scheduleOfClass(st.classId);
    let lines = '';
    if (nt) {
      lines += `\n📅 Prochaine échéance : *${nt.name || 'Tranche'}* — ${fcfa(nt.amount)} avant le ${fmtDate(nt.dueDate)}\n`;
    }
    const overdue = overdueForStudent(st);
    if (sched.length && overdue > 0) {
      lines += `⚠️ Dont ${fcfa(overdue)} en retard sur une échéance déjà dépassée\n`;
    }
    const defaultMsg = `🎓 *${d.settings.schoolName}*\n\n` +
      `Bonjour ${st.guardianName || 'Cher parent'},\n\n` +
      `Sauf erreur de notre part, la scolarité de *${studentName(st)}* (classe ${cls ? cls.name : '—'}) présente un solde impayé à ce jour.\n\n` +
      `🧾 Dû à ce jour : ${fcfa(due)}\n✅ Déjà payé : ${fcfa(paid)}\n⚠️ Reste à payer : *${fcfa(balance)}*\n` +
      lines +
      `\nNous vous prions de bien vouloir procéder au règlement. Merci de votre confiance !`;
    const tpl = (d.settings || {}).reminderTemplate;
    let msg = defaultMsg;
    if (tpl && String(tpl).trim()) {
      msg = String(tpl)
        .replace(/{ecole}/g, d.settings.schoolName || '')
        .replace(/{tuteur}/g, st.guardianName || 'Cher parent')
        .replace(/{eleve}/g, studentName(st))
        .replace(/{classe}/g, cls ? cls.name : '—')
        .replace(/{due}/g, fcfa(due))
        .replace(/{paye}/g, fcfa(paid))
        .replace(/{reste}/g, fcfa(balance))
        .replace(/{echeance}/g, nt ? `${nt.name || 'Tranche'} — ${fcfa(nt.amount)} avant le ${fmtDate(nt.dueDate)}` : '—')
        .replace(/{retard}/g, overdue > 0 ? fcfa(overdue) : '0 FCFA');
    }
    return { balance, due, paid, phone: st.phone || '', msg, defaultMsg };
  }

  function logReminder(studentId, balance) {
    const d = DB.load();
    const st = studentById(studentId);
    if (!d.reminders) d.reminders = [];
    let by = '';
    try { by = (window.App && App.currentUser() || {}).name || ''; } catch (e) { by = ''; }
    d.reminders.unshift({ at: new Date().toISOString(), studentId, name: st ? studentName(st) : '—', balance: Number(balance) || 0, by });
    if (d.reminders.length > 200) d.reminders.length = 200;
    DB.save();
  }

  function reminderHistory() {
    return (DB.load().reminders || []);
  }

  function openWhatsApp(phone, msg) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return false;
    if (digits.length === 8) digits = '223' + digits;
    window.open('https://wa.me/' + digits + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    return true;
  }

  /* Abonnement expiré : les données restent consultables, mais toute nouvelle
     saisie est refusée. À appeler en début de chaque handler de création. */
  function guardWrite() {
    const sub = DB.subscription();
    if (sub && sub.state === 'expire') {
      U.toast('Abonnement expiré — consultation seule. Renouvelez (Paramètres ou bannière) pour reprendre la saisie.', 'error');
      return false;
    }
    return true;
  }

  /* ---------- Code-barres Code 39 (SVG, sans dépendance) ---------- */
  const CODE39 = {
    '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000',
    '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101',
    '8': '100100100', '9': '001100100', 'A': '100001001', 'B': '001001001',
    'C': '101001000', 'D': '000011001', 'E': '100011000', 'F': '001011000',
    'G': '000001101', 'H': '100001100', 'I': '001001100', 'J': '000011100',
    'K': '100000011', 'L': '001000011', 'M': '101000010', 'N': '000010011',
    'O': '100010010', 'P': '001010010', 'Q': '000000111', 'R': '100000110',
    'S': '001000110', 'T': '000010110', 'U': '110000001', 'V': '011000001',
    'W': '111000000', 'X': '010010001', 'Y': '110010000', 'Z': '011010000',
    '-': '010000101', '.': '110000100', ' ': '011000100', '*': '010010100'
  };

  function barcode39(text) {
    const chars = ('*' + String(text || '').toUpperCase() + '*').split('');
    const narrow = 2, wide = 5, gap = narrow, height = 40;
    let x = 0;
    const bars = [];
    for (const ch of chars) {
      const pat = CODE39[ch];
      if (!pat) continue;
      for (let i = 0; i < 9; i++) {
        const w = pat[i] === '1' ? wide : narrow;
        if (i % 2 === 0) bars.push({ x, w });
        x += w;
      }
      x += gap;
    }
    const width = x - gap + narrow;
    return `<svg class="barcode" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Code-barres ${esc(text)}">`
      + bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="${height}" fill="#111"/>`).join('')
      + `</svg>`;
  }

  /* ---------- Présences sur une période ---------- */
  function attendanceInPeriod(studentId, start, end) {
    return DB.load().attendance.filter(
      (a) => a.studentId === studentId && (!start || a.date >= start) && (!end || a.date <= end)
    );
  }

  function conductFor(studentId, term) {
    return DB.load().conduct.find(
      (c) => c.studentId === studentId && Number(c.term) === Number(term)
    ) || null;
  }

  function termPeriod(term) {
    const periods = DB.load().settings.termPeriods || [];
    return periods[Number(term) - 1] || { start: '', end: '' };
  }

  /* ---------- Trésorerie ---------- */
  function receiptsTotal(month) {
    return DB.load().payments
      .filter((p) => !month || U.monthKey(p.date) === month)
      .reduce((a, p) => a + (Number(p.amount) || 0), 0);
  }

  function salariesTotal(month) {
    return DB.load().salaries
      .filter((s) => !month || s.month === month)
      .reduce((a, s) => a + (Number(s.amount) || 0), 0);
  }

  function expensesTotal(month) {
    return (DB.load().expenses || [])
      .filter((e) => !month || U.monthKey(e.date) === month)
      .reduce((a, e) => a + (Number(e.amount) || 0), 0);
  }

  /* Solde automatique : tout encaissement (paiement élève) et tout décaissement
     (salaires + dépenses) met à jour le solde dès l'enregistrement. */
  function treasuryBalance(month) {
    return receiptsTotal(month) - salariesTotal(month) - expensesTotal(month);
  }

  function staffById(id) { return DB.load().staff.find((p) => p.id === id) || null; }

  function allStaff() {
    const db = DB.load();
    const sess = DB.getSession();
    const active = sess ? sess.activeSchoolId : null;
    const directors = (DB.users() || [])
      .filter((u) => u.role === 'directeur' && (u.schoolIds || []).includes(active))
      .map((u) => ({ type: 'directeur', id: u.id, name: u.name, position: 'Directeur', salary: Number(u.salary) || 0, phone: u.phone || '' }));
    return [
      ...directors,
      ...db.teachers.map((t) => ({ type: 'enseignant', id: t.id, name: `${t.lastName || ''} ${t.firstName || ''}`.trim(), position: t.specialty || 'Enseignant', salary: Number(t.salary) || 0, phone: t.phone || '' })),
      ...db.staff.map((p) => ({ type: 'personnel', id: p.id, name: `${p.lastName || ''} ${p.firstName || ''}`.trim(), position: p.position || 'Personnel', salary: Number(p.salary) || 0, phone: p.phone || '' }))
    ];
  }


  /* ---------- Images : logo de l'école et photos (facultatives) ---------- */
  /* ---------- Aides performance (v68) ---------- */
  function debounce(fn, ms) {
    let t = null;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms || 200);
    };
  }

  /* Remplace uniquement le contenu d'un noeud (évite de re-rendre toute la vue) */
  function patch(el, html) {
    if (!el) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html == null ? '' : html).trim();
    el.replaceChildren(tpl.content);
  }

  /* Liste virtualisée vanilla : ne rend que les lignes visibles (+ overscan).
     container : élément défilable ; renderRow(item, index) -> HTML string. */
  function virtualList(container, items, renderRow, opts) {
    const o = opts || {};
    const rowHeight = o.rowHeight || 48;
    const overscan = o.overscan || 8;
    let data = items || [];
    let topPad = null; let bottomPad = null; let inner = null;

    function build() {
      container.innerHTML = '';
      container.style.position = 'relative';
      inner = document.createElement('div');
      inner.style.position = 'relative';
      topPad = document.createElement('div');
      bottomPad = document.createElement('div');
      const body = document.createElement('div');
      body.style.position = 'absolute';
      body.style.left = '0'; body.style.right = '0'; body.style.top = '0';
      inner.appendChild(topPad); inner.appendChild(body); inner.appendChild(bottomPad);
      container.appendChild(inner);
      layout();
    }

    function layout() {
      const total = data.length * rowHeight;
      const viewH = container.clientHeight || 600;
      const start = Math.max(0, Math.floor(container.scrollTop / rowHeight) - overscan);
      const end = Math.min(data.length, Math.ceil((container.scrollTop + viewH) / rowHeight) + overscan);
      inner.style.height = total + 'px';
      topPad.style.height = (start * rowHeight) + 'px';
      bottomPad.style.height = Math.max(0, total - end * rowHeight) + 'px';
      const body = topPad.nextElementSibling;
      const frag = document.createDocumentFragment();
      const wrap = document.createElement('div');
      let html = '';
      for (let i = start; i < end; i++) html += renderRow(data[i], i);
      wrap.innerHTML = html;
      while (wrap.firstChild) frag.appendChild(wrap.firstChild);
      body.replaceChildren(frag);
    }

    build();
    let raf = null;
    container.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = null; layout(); });
    }, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => layout()).observe(container);
    }
    return {
      update(newItems) { data = newItems || []; layout(); },
      refresh: layout
    };
  }

  function imageDataUrl(file, maxPx, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ratio = Math.min(maxPx / img.width, maxPx / img.height, 1);
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          /* WebP d'abord (plus léger), JPEG en secours ; limite dure 80 Ko. */
          const MAX_BLOB = 80 * 1024;
          const finish = (dataUrl) => {
            if (dataUrl.length <= MAX_BLOB) { resolve(dataUrl); return; }
            let q = quality || 0.82;
            const shrink = () => {
              if (q <= 0.3) {
                const smaller = document.createElement('canvas');
                smaller.width = Math.max(1, Math.round(canvas.width * 0.7));
                smaller.height = Math.max(1, Math.round(canvas.height * 0.7));
                smaller.getContext('2d').drawImage(canvas, 0, 0, smaller.width, smaller.height);
                canvas.width = smaller.width; canvas.height = smaller.height;
                canvas.getContext('2d').drawImage(smaller, 0, 0);
                q = 0.82;
              } else { q -= 0.12; }
              canvas.toBlob((blob) => {
                if (blob && blob.size <= MAX_BLOB) {
                  const fr = new FileReader();
                  fr.onload = () => resolve(fr.result);
                  fr.readAsDataURL(blob);
                } else if (blob) shrink();
                else resolve(canvas.toDataURL('image/jpeg', 0.85));
              }, 'image/webp', q);
            };
            shrink();
          };
          canvas.toBlob((blob) => {
            if (blob && blob.type === 'image/webp') {
              const fr = new FileReader();
              fr.onload = () => finish(fr.result);
              fr.readAsDataURL(blob);
            } else finish(canvas.toDataURL('image/jpeg', quality || 0.82));
          }, 'image/webp', quality || 0.82);
        };
        img.onerror = () => reject(new Error('Image illisible'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Fichier illisible'));
      reader.readAsDataURL(file);
    });
  }

  /* Logo de l'école sur les documents (facultatif : chaîne vide si absent) */
  function logoHTML(px) {
    const d = DB.load();
    return d.settings && d.settings.logo
      ? `<img src="${d.settings.logo}" alt="Logo" class="doc-logo" style="height:${px || 56}px">`
      : '';
  }

  /* ---------- Cloisonnement : classes visibles selon le rôle ---------- */
  function allowedClasses() {
    const d = DB.load();
    const user = window.App ? App.currentUser() : null;
    if (user && user.role === 'enseignant' && user.linkId) {
      const ids = [...new Set(d.timetable.filter((t) => t.teacherId === user.linkId).map((t) => t.classId))];
      if (ids.length) return d.classes.filter((c) => ids.includes(c.id));
    }
    return d.classes;
  }

  /* ---------- CSV : analyse et helpers ---------- */
  function normKey(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = (text.split(/\r?\n/)[0] || '');
    const counts = { ',': (firstLine.match(/,/g) || []).length, ';': (firstLine.match(/;/g) || []).length, '\t': (firstLine.match(/\t/g) || []).length };
    const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || ';';
    const rows = []; let row = []; let field = ''; let inQ = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
        else field += c;
      } else if (c === '"') inQ = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c === '\r') { /* ignoré */ }
      else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    const clean = rows.filter((r) => r.some((c) => String(c).trim() !== ''));
    const headers = (clean.shift() || []).map((h) => normKey(h));
    const data = clean.map((r) => {
      const o = {};
      headers.forEach((h, i) => { o[h] = String(r[i] === undefined ? '' : r[i]).trim(); });
      return o;
    });
    return { headers, rows: data, delimiter: delim };
  }

  function pickField(row, keys) {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== '') return row[k];
    }
    return '';
  }

  function parseDateFR(s) {
    const v = String(s || '').trim();
    if (!v) return '';
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2})$/);
    if (m) return `19${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return '';
  }

  function csvEscape(v) {
    return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
  }

  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ---------- DOM helpers ---------- */
  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function openModal(title, bodyEl) {
    closeModal();
    const overlay = el(`<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true"><h3>${esc(title)}</h3></div></div>`);
    overlay.querySelector('.modal').appendChild(bodyEl);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
    document.body.appendChild(overlay);
  }
  function closeModal() {
    const m = document.querySelector('.modal-overlay');
    if (m) m.remove();
  }

  function toast(msg, type) {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const t = el(`<div class="toast ${type || ''}">${esc(msg)}</div>`);
    c.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  function confirmDialog(message, onYes) {
    const box = el(`<div>
      <p style="margin-bottom:16px">${esc(message)}</p>
      <div class="form-actions">
        <button class="btn danger" data-yes>Confirmer</button>
        <button class="btn secondary" data-no>Annuler</button>
      </div></div>`);
    box.querySelector('[data-yes]').onclick = () => { closeModal(); onYes(); };
    box.querySelector('[data-no]').onclick = closeModal;
    openModal('Confirmation', box);
  }

  /* Action sensible : confirmation + code PIN si l'école en a défini un. */
  function guardDanger(message, onOk) {
    confirmDialog(message, () => {
      if (typeof Sec === 'undefined' || !Sec.pinDefined()) { onOk(); return; }
      const box = el(`<div>
        <p style="margin-bottom:12px">🔒 Action sensible : saisissez votre <b>code PIN</b> pour confirmer.</p>
        <div class="field"><label>Code PIN</label><input name="pin" type="password" inputmode="numeric" autocomplete="off" required style="width:100%"></div>
        <div class="form-actions">
          <button class="btn danger" data-ok>Valider</button>
          <button class="btn secondary" data-cancel>Annuler</button>
        </div></div>`);
      const run = () => {
        const pin = String(box.querySelector('[name=pin]').value);
        if (Sec.verifyPin(pin)) { closeModal(); onOk(); }
        else U.toast('Code PIN incorrect', 'error');
      };
      box.querySelector('[data-ok]').onclick = run;
      box.querySelector('[name=pin]').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      box.querySelector('[data-cancel]').onclick = closeModal;
      openModal('Confirmation PIN', box);
      setTimeout(() => box.querySelector('[name=pin]').focus(), 50);
    });
  }

  function fieldHTML(label, inputHTML) {
    return `<div class="field"><label>${esc(label)}</label>${inputHTML}</div>`;
  }

  function selectOptions(list, valueKey, labelFn, selected) {
    return list.map((item) =>
      `<option value="${esc(item[valueKey])}" ${item[valueKey] === selected ? 'selected' : ''}>${esc(labelFn(item))}</option>`
    ).join('');
  }

  window.U = {
    fcfa, esc, fmtDate, todayISO, initials, el, openModal, closeModal, toast, confirmDialog, guardDanger,
    fieldHTML, selectOptions, classById, studentById, subjectById, teacherById,
    studentName, studentsOfClass, subjectAverage, subjectAverageParts, termReport, mention, classRanking,
    classCycle,
    countedTypes, setCountedTypes, gradeConfigKey,
    evalsFor, addEval, removeEval, renameEval,
    expectedForStudent, paidForStudent, monthKey, barcode39, attendanceInPeriod,
    conductFor, termPeriod, receiptsTotal, salariesTotal, expensesTotal, treasuryBalance,
    staffById, allStaff, allowedClasses, parseCSV, pickField, parseDateFR, imageDataUrl, logoHTML,
    debounce, patch, virtualList,
    normKey, csvEscape, downloadFile, paymentReminder, openWhatsApp, logReminder, reminderHistory, guardWrite, audit,
    scheduleOfClass, aidForStudent, aidLabel, dueForStudent, nextTranche, overdueForStudent, paymentStatus, lateDays, aidRate, fullDueBase
  };
})();

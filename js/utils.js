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
    return DB.load().students.filter((s) => s.classId === classId && s.status !== 'radié')
      .sort((a, b) => (a.lastName + a.firstName).localeCompare(b.lastName + b.firstName, 'fr'));
  }

  /* ---------- Calculs scolaires ---------- */
  const NOTE_TYPES = [
    { key: 'devoir1', label: 'Devoir 1' },
    { key: 'devoir2', label: 'Devoir 2' },
    { key: 'composition', label: 'Composition' }
  ];

  function subjectAverage(studentId, subjectId, term) {
    const rows = DB.load().grades.filter(
      (g) => g.studentId === studentId && g.subjectId === subjectId && Number(g.term) === Number(term)
    );
    if (!rows.length) return null;
    const weights = { devoir1: 1, devoir2: 1, composition: 2 };
    let sum = 0, w = 0;
    rows.forEach((g) => {
      const wi = weights[g.type] || 1;
      sum += (Number(g.value) || 0) * wi;
      w += wi;
    });
    return w ? Math.round((sum / w) * 100) / 100 : null;
  }

  function termReport(studentId, term) {
    const st = studentById(studentId);
    const rows = DB.load().subjects.map((sub) => {
      const avg = subjectAverage(studentId, sub.id, term);
      return { subject: sub, avg, points: avg === null ? null : avg * sub.coefficient };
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

  function monthKey(iso) { return (iso || '').slice(0, 7); }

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

  function treasuryBalance(month) {
    return receiptsTotal(month) - salariesTotal(month);
  }

  function staffById(id) { return DB.load().staff.find((p) => p.id === id) || null; }

  function allStaff() {
    const db = DB.load();
    return [
      ...db.teachers.map((t) => ({ type: 'enseignant', id: t.id, name: `${t.lastName || ''} ${t.firstName || ''}`.trim(), position: t.specialty || 'Enseignant', salary: Number(t.salary) || 0 })),
      ...db.staff.map((p) => ({ type: 'personnel', id: p.id, name: `${p.lastName || ''} ${p.firstName || ''}`.trim(), position: p.position || 'Personnel', salary: Number(p.salary) || 0 }))
    ];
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

  function fieldHTML(label, inputHTML) {
    return `<div class="field"><label>${esc(label)}</label>${inputHTML}</div>`;
  }

  function selectOptions(list, valueKey, labelFn, selected) {
    return list.map((item) =>
      `<option value="${esc(item[valueKey])}" ${item[valueKey] === selected ? 'selected' : ''}>${esc(labelFn(item))}</option>`
    ).join('');
  }

  window.U = {
    fcfa, esc, fmtDate, todayISO, initials, el, openModal, closeModal, toast, confirmDialog,
    fieldHTML, selectOptions, classById, studentById, subjectById, teacherById,
    studentName, studentsOfClass, subjectAverage, termReport, mention, classRanking,
    expectedForStudent, paidForStudent, monthKey, barcode39, attendanceInPeriod,
    conductFor, termPeriod, receiptsTotal, salariesTotal, treasuryBalance,
    staffById, allStaff, allowedClasses, NOTE_TYPES
  };
})();

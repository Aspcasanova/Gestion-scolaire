/* Couche de persistance : localStorage, une clé unique, sauvegarde automatique. */
(function () {
  'use strict';

  const KEY = 'gs_data_v1';
  const SESSION_KEY = 'gs_session_v1';

  const defaultSettings = {
    schoolName: 'École Privée La Réussite',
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
    cardBackText: 'Cette carte est strictement personnelle. Elle doit être portée en permanence dans l\'enceinte de l\'école et présentée à toute demande du personnel. En cas de perte, prévenir immédiatement l\'administration.'
  };

  const emptyData = () => ({
    settings: { ...defaultSettings },
    users: [],
    classes: [],
    subjects: [],
    teachers: [],
    students: [],
    grades: [],
    conduct: [],
    attendance: [],
    payments: [],
    salaries: [],
    timetable: [],
    staff: [],
    counters: { student: 0, receipt: 0, salary: 0 }
  });

  let cache = null;

  function load() {
    if (cache) return cache;
    try {
      const raw = localStorage.getItem(KEY);
      cache = raw ? Object.assign(emptyData(), JSON.parse(raw)) : seed();
    } catch (e) {
      cache = seed();
    }
    return cache;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(cache));
    } catch (e) {
      console.error('Sauvegarde impossible', e);
    }
  }

  function replace(data) {
    cache = Object.assign(emptyData(), data);
    save();
  }

  function reset() {
    cache = seed();
    save();
    return cache;
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function nextStudentMatricule() {
    const d = load();
    d.counters.student += 1;
    const n = String(d.counters.student).padStart(4, '0');
    save();
    return d.settings.year.slice(0, 4) + '-' + n;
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

  /* ---------- Session ---------- */
  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
  }
  function setSession(user) {
    if (user) localStorage.setItem(SESSION_KEY, JSON.stringify({ username: user.username, role: user.role, name: user.name }));
    else localStorage.removeItem(SESSION_KEY);
  }

  /* ---------- Jeu de données de démonstration ---------- */
  function seed() {
    const d = emptyData();
    d.users = [
      { id: 'u1', username: 'admin', pass: 'admin123', name: 'Directeur', role: 'admin' },
      { id: 'u2', username: 'enseignant', pass: 'prof123', name: 'Professeur', role: 'enseignant' }
    ];

    const teachers = [
      { firstName: 'Amadou', lastName: 'Traoré', phone: '+223 76 12 34 56', email: '', specialty: 'Mathématiques', salary: 150000 },
      { firstName: 'Fatoumata', lastName: 'Diallo', phone: '+223 66 23 45 67', email: '', specialty: 'Français', salary: 140000 },
      { firstName: 'Ibrahim', lastName: 'Keïta', phone: '+223 70 34 56 78', email: '', specialty: 'Sciences', salary: 145000 },
      { firstName: 'Aïssata', lastName: 'Coulibaly', phone: '+223 78 45 67 89', email: '', specialty: 'Anglais', salary: 130000 }
    ];
    teachers.forEach((t, i) => { t.id = 't' + (i + 1); d.teachers.push(t); });

    const staff = [
      { firstName: 'Oumar', lastName: 'Sissoko', position: 'Surveillant général', phone: '+223 76 11 22 33', salary: 90000 },
      { firstName: 'Mariam', lastName: 'Bah', position: 'Comptable', phone: '+223 66 44 55 66', salary: 110000 },
      { firstName: 'Sekou', lastName: 'Doumbia', position: 'Gardien', phone: '+223 70 77 88 99', salary: 60000 }
    ];
    staff.forEach((p, i) => { p.id = 'p' + (i + 1); d.staff.push(p); });

    const thisMonth = new Date().toISOString().slice(0, 7);
    d.salaries.push({
      id: 'sal1',
      receiptNo: 'S00001',
      personType: 'enseignant',
      personId: 't1',
      personName: 'Traoré Amadou',
      position: 'Mathématiques',
      month: thisMonth,
      amount: 150000,
      date: new Date().toISOString().slice(0, 10),
      method: 'espèces',
      note: '',
      paidBy: 'admin',
      paidByName: 'Directeur'
    });

    const classes = [
      { name: '6e A', level: 'Collège', fee: 45000, mainTeacherId: 't1' },
      { name: '5e B', level: 'Collège', fee: 45000, mainTeacherId: 't2' },
      { name: '3e A', level: 'Collège', fee: 55000, mainTeacherId: 't3' },
      { name: '2nde S', level: 'Lycée', fee: 65000, mainTeacherId: 't4' }
    ];
    classes.forEach((c, i) => { c.id = 'c' + (i + 1); d.classes.push(c); });

    const subjectDefs = [
      ['Français', 4], ['Mathématiques', 4], ['Anglais', 2],
      ['Sciences physiques', 3], ['Sciences de la vie et de la terre', 3],
      ['Histoire-Géographie', 2], ['Éducation physique', 1]
    ];
    subjectDefs.forEach((s, i) => d.subjects.push({ id: 's' + (i + 1), name: s[0], coefficient: s[1] }));

    const firstNames = ['Moussa', 'Oumou', 'Seydou', 'Mariam', 'Bakary', 'Kadidia', 'Cheick', 'Rokia', 'Modibo', 'Djénéba', 'Souleymane', 'Aminata', 'Yacouba', 'Salimata', 'Boubacar', 'Fanta', 'Mamadou', 'Awa', 'Adama', 'Nana', 'Issa', 'Kani', 'Lassana', 'Bintou'];
    const lastNames = ['Sanogo', 'Maïga', 'Cissé', 'Sissoko', 'Dembélé', 'Konaté', 'Bagayoko', 'Sangaré', 'Fofana', 'Togola'];
    const guardians = ['Père', 'Mère', 'Oncle', 'Tante', 'Grand-mère'];
    let n = 0;
    d.classes.forEach((c) => {
      const count = 6 + (c.id.charCodeAt(1) % 3);
      for (let i = 0; i < count; i++) {
        n += 1;
        const fn = firstNames[n % firstNames.length];
        const ln = lastNames[(n * 7 + c.id.charCodeAt(1)) % lastNames.length];
        d.students.push({
          id: 'st' + n,
          matricule: '2024-' + String(n).padStart(4, '0'),
          firstName: fn,
          lastName: ln,
          sex: n % 2 === 0 ? 'F' : 'M',
          birthDate: `201${n % 4}-0${(n % 9) + 1}-1${n % 9}`,
          classId: c.id,
          guardian: guardians[n % guardians.length],
          guardianName: `${lastNames[(n + 3) % lastNames.length]} ${firstNames[(n + 5) % firstNames.length]}`,
          phone: `+223 7${n % 8} ${String(10 + (n % 89))} ${String(10 + ((n * 3) % 89))} ${String(10 + ((n * 7) % 89))}`,
          address: 'Quartier ' + ['Badalabougou', 'Hamdallaye', 'Kalaban', 'Sotuba', 'Magnambougou'][n % 5],
          status: 'actif',
          enrolledAt: '2024-10-01'
        });
      }
    });

    const types = ['devoir1', 'devoir2', 'composition'];
    d.students.forEach((st, si) => {
      d.subjects.forEach((sub) => {
        types.forEach((tp, ti) => {
          d.grades.push({
            id: `g${si}-${sub.id}-${tp}`,
            studentId: st.id,
            subjectId: sub.id,
            term: 1,
            type: tp,
            value: Math.round((6 + ((si * 7 + sub.name.length * 3 + ti * 11) % 140) / 10) * 4) / 4
          });
        });
      });
    });

    d.students.forEach((st, si) => {
      d.conduct.push({
        id: 'cd' + si,
        studentId: st.id,
        term: 1,
        value: 5 + ((si * 3) % 6),
        remark: si % 4 === 0 ? 'Élève exemplaire' : (si % 4 === 2 ? 'Doit se montrer plus sérieux(se)' : '')
      });
    });

    const today = new Date();
    for (let day = 0; day < 10; day++) {
      const dt = new Date(today);
      dt.setDate(dt.getDate() - day);
      if (dt.getDay() === 0) continue;
      const iso = dt.toISOString().slice(0, 10);
      d.students.forEach((st, i) => {
        const r = (i * 31 + day * 17) % 20;
        const status = r < 16 ? 'present' : (r < 18 ? 'retard' : 'absent');
        d.attendance.push({ id: `a${day}-${st.id}`, date: iso, classId: st.classId, studentId: st.id, status, justified: status === 'absent' && r === 19 });
      });
    }

    const months = ['2024-10', '2024-11', '2024-12'];
    d.students.forEach((st, si) => {
      d.payments.push({
        id: 'p-ins' + si,
        receiptNo: 'R' + String(si + 1).padStart(5, '0'),
        studentId: st.id,
        date: '2024-10-05',
        term: 1,
        type: 'inscription',
        amount: 25000,
        method: 'espèces',
        note: 'Frais d\'inscription'
      });
      months.forEach((m, mi) => {
        if ((si + mi) % 5 === 0) return;
        d.payments.push({
          id: `p-${si}-${mi}`,
          receiptNo: 'R' + String(100 + si * 3 + mi).padStart(5, '0'),
          studentId: st.id,
          date: m + '-05',
          term: 1,
          type: 'scolarite',
          amount: (d.classes.find(c => c.id === st.classId) || {}).fee || 45000,
          method: si % 3 === 0 ? 'Orange Money' : 'espèces',
          note: 'Mensualité ' + m
        });
      });
    });

    const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
    const hours = ['08:00-10:00', '10:15-12:15', '13:00-15:00', '15:15-17:15'];
    d.classes.forEach((c) => {
      days.forEach((day, di) => {
        hours.forEach((h, hi) => {
          const sub = d.subjects[(di * 2 + hi) % d.subjects.length];
          d.timetable.push({
            id: `tt-${c.id}-${di}-${hi}`,
            classId: c.id,
            day,
            start: h.split('-')[0],
            end: h.split('-')[1],
            subjectId: sub.id,
            teacherId: d.teachers[(di + hi) % d.teachers.length].id
          });
        });
      });
    });

    return d;
  }

  window.DB = { load, save, replace, reset, uid, nextStudentMatricule, nextReceiptNo, nextSalaryReceiptNo, getSession, setSession };
})();

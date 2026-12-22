/* Page cachée #/seed : remplissage de données de test réalistes (Mali) dans
   l'établissement actif. Accessible uniquement aux rôles promoteur/directeur,
   hors navigation : il faut taper l'adresse kalanko.com/#/seed. */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
  const SLOTS = [['08:00', '10:00'], ['10:15', '12:15'], ['13:00', '15:00'], ['15:15', '17:15']];

  const SUBJECTS = ['Français', 'Mathématiques', 'Anglais', 'Histoire-Géographie', 'SVT', 'Physique-Chimie', 'Éducation Civique', 'EPS'];

  const FIRST_M = ['Amadou', 'Moussa', 'Oumar', 'Seydou', 'Ibrahim', 'Cheick', 'Modibo', 'Salif', 'Bakary', 'Adama', 'Youssouf', 'Lassana'];
  const FIRST_F = ['Fatoumata', 'Aïcha', 'Mariam', 'Awa', 'Kadiatou', 'Bintou', 'Fanta', 'Assitan', 'Oumou', 'Djénéba', 'Rokia', 'Kani'];
  const LAST = ['Traoré', 'Coulibaly', 'Keïta', 'Diallo', 'Sidibé', 'Camara', 'Konaté', 'Diarra', 'Sissoko', 'Tangara', 'Maïga', 'Cissé', 'Fané', 'Doumbia'];
  const QUARTIERS = ['Badalabougou', 'Hamdallaye', 'Kalaban Coura', 'Magnambougou', 'Sotuba', 'Faladié', 'Yirimadio', 'Lassa', 'Niamakoro', 'Sébénikoro'];

  /* Générateur déterministe : mêmes données à chaque exécution. */
  let _s = 42;
  const rnd = () => ((_s = (_s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pad2 = (n) => String(n).padStart(2, '0');
  const dateIn = (y, m1, m2) => y + '-' + pad2(int(m1, m2)) + '-' + pad2(int(1, 28));
  const phone = () => '+223 ' + pick(['76', '66', '70', '90', '55', '79']) + ' ' + pad2(int(10, 99)) + ' ' + pad2(int(10, 99)) + ' ' + pad2(int(10, 99));

  function run() {
    _s = 42;
    const d = DB.load();

    d.settings.year = '2026-2027';
    d.settings.terms = ['1er Trimestre', '2e Trimestre', '3e Trimestre'];
    d.settings.termPeriods = [
      { start: '2026-10-01', end: '2026-12-31' },
      { start: '2027-01-01', end: '2027-03-31' },
      { start: '2027-04-01', end: '2027-07-15' }
    ];

    d.subjects = []; d.teachers = []; d.classes = []; d.students = [];
    d.payments = []; d.timetable = []; d.grades = []; d.conduct = [];
    d.attendance = []; d.salaries = []; d.evals = []; d.expenses = []; d.staff = [];
    d.counters = { student: 0, receipt: 0, salary: 0 };

    /* Matières */
    const subId = {};
    const COEFS = { Français: 4, Mathématiques: 4, Anglais: 2, 'Histoire-Géographie': 2, SVT: 2, 'Physique-Chimie': 2, 'Éducation Civique': 1, EPS: 1 };
    SUBJECTS.forEach((name) => {
      const id = DB.uid('s');
      subId[name] = id;
      d.subjects.push({ id, name, coefficient: COEFS[name] || 1 });
    });

    /* Enseignants : un spécialiste par matière + 2 polyvalents */
    const teacherOf = {};
    const tNames = [];
    SUBJECTS.forEach((sub) => {
      const sex = rnd() < 0.5 ? 'M' : 'F';
      const first = sex === 'M' ? pick(FIRST_M) : pick(FIRST_F);
      const last = pick(LAST);
      tNames.push(last + ' ' + first);
      const id = DB.uid('t');
      teacherOf[sub] = id;
      d.teachers.push({
        id, firstName: first, lastName: last, specialty: sub,
        phone: phone(), email: '', salary: int(12, 24) * 5000
      });
    });
    for (let i = 0; i < 2; i++) {
      const first = pick(FIRST_M), last = pick(LAST);
      tNames.push(last + ' ' + first);
      d.teachers.push({
        id: DB.uid('t'), firstName: first, lastName: last, specialty: 'Polyvalent',
        phone: phone(), email: '', salary: int(9, 15) * 5000
      });
    }
    const allTeachers = d.teachers.map((t) => t.id);

    /* Classes : 1ère à 9ème année, échéancier en 3 tranches */
    const classList = [];
    for (let i = 1; i <= 9; i++) {
      const fee = i <= 3 ? 6000 : (i <= 6 ? 7500 : 9000);
      const tranche = Math.round((fee * 9) / 3 / 500) * 500;
      const id = DB.uid('c');
      classList.push({
        id, name: (i === 1 ? '1ère année' : i + 'e année'),
        level: i <= 6 ? 'Fondamental 1 (1ᵉʳ–6ᵉ an)' : 'Fondamental 2 (7ᵉ–9ᵉ an)',
        exam: i === 9 ? 'DEF' : '',
        mainTeacherId: allTeachers[i % allTeachers.length],
        fee,
        schedule: [
          { id: DB.uid('tr'), name: '1er Trimestre', amount: tranche, dueDate: '2026-11-15', fromDate: '' },
          { id: DB.uid('tr'), name: '2e Trimestre', amount: tranche, dueDate: '2027-01-15', fromDate: '' },
          { id: DB.uid('tr'), name: '3e Trimestre', amount: tranche, dueDate: '2027-04-15', fromDate: '' }
        ]
      });
      d.classes.push(classList[i - 1]);
    }

    /* Élèves : 12 par classe, paiements du 2e trimestre mélangés */
    let overdue = 0, ok = 0, partial = 0, t2paid = 0;
    classList.forEach((cls, ci) => {
      for (let n = 0; n < 12; n++) {
        const sex = rnd() < 0.52 ? 'M' : 'F';
        const first = sex === 'M' ? pick(FIRST_M) : pick(FIRST_F);
        const last = pick(LAST);
        const birthYear = 2019 + ci - int(0, 1);
        const rate = rnd();
        const st = {
          id: DB.uid('st'),
          matricule: DB.nextStudentMatricule(),
          firstName: first, lastName: last, sex,
          birthDate: birthYear + '-' + pad2(int(1, 12)) + '-' + pad2(int(1, 28)),
          classId: cls.id,
          guardianName: pick(FIRST_F) + ' ' + last, guardian: pick(['Père', 'Mère', 'Tuteur']),
          phone: phone(), address: pick(QUARTIERS),
          status: 'actif', enrolledAt: dateIn(2026, 9, 10),
          aid: null
        };
        if (rnd() < 0.08) {
          st.aid = rnd() < 0.5
            ? { percent: 50, amount: '', note: 'Bourse de mérite' }
            : { percent: '', amount: 25000, note: 'Prise en charge mairie' };
        }
        d.students.push(st);

        /* Profils de paiement : à jour (T1+T2), à jour T1 seul, partiel, rien du tout */
        const pay = (amount, term, date) => {
          d.counters.receipt += 1;
          d.payments.push({
            id: DB.uid('p'), studentId: st.id, type: 'scolarite', term,
            amount, date, method: pick(['espèces', 'Orange Money', 'Wave', 'Moov Money']),
            note: '', receiptNo: 'R' + String(d.counters.receipt).padStart(5, '0')
          });
        };
        const t1 = cls.schedule[0].amount, t2 = cls.schedule[1].amount;
        if (rate < 0.40) {
          pay(t1, 1, dateIn(2026, 10, 11));
          pay(t2, 2, dateIn(2026, 12, 12));
          t2paid += 1; ok += 1;
        } else if (rate < 0.65) {
          pay(t1, 1, dateIn(2026, 10, 11));
          ok += 1;
        } else if (rate < 0.90) {
          pay(Math.round(t1 * int(50, 80) / 100 / 500) * 500, 1, dateIn(2026, 10, 11));
          partial += 1; overdue += 1;
        } else {
          overdue += 1;
        }
      }
    });

    /* Emploi du temps : 5 jours × 4 créneaux par classe */
    classList.forEach((cls, ci) => {
      DAYS.forEach((day, di) => {
        SLOTS.forEach(([start, end], si) => {
          const sub = SUBJECTS[(ci + di + si) % SUBJECTS.length];
          d.timetable.push({
            id: DB.uid('tt'), classId: cls.id, day, start, end,
            subjectId: subId[sub], teacherId: teacherOf[sub]
          });
        });
      });
    });

    /* Personnel administratif */
    [['Surveillant général', 'M', 90000], ['Comptable', 'F', 85000], ['Secrétaire', 'F', 70000],
     ['Gardien', 'M', 50000], ['Agent d\'entretien', 'F', 45000]].forEach(([position, sex, sal]) => {
      d.staff.push({
        id: DB.uid('p'), firstName: sex === 'M' ? pick(FIRST_M) : pick(FIRST_F), lastName: pick(LAST),
        position, phone: phone(), hiredAt: dateIn(2024, 9, 10), salary: sal
      });
    });

    /* Évaluations (T1 : devoir + interro ; T2 : devoir) */
    const evalId = {};
    SUBJECTS.forEach((sub) => {
      const sid = subId[sub];
      const evD1 = DB.uid('ev'), evI1 = DB.uid('ev'), evD2 = DB.uid('ev');
      d.evals.push({ id: evD1, subjectId: sid, term: 1, kind: 'devoir', label: 'Devoir 1' });
      d.evals.push({ id: evI1, subjectId: sid, term: 1, kind: 'interro', label: 'Interrogation 1' });
      d.evals.push({ id: evD2, subjectId: sid, term: 2, kind: 'devoir', label: 'Devoir 1' });
      evalId[sid] = { d1: evD1, i1: evI1, d2: evD2 };
    });

    /* Notes : trimestre 1 complet (bulletins), trimestre 2 en cours */
    d.students.forEach((st) => {
      const ability = 8 + rnd() * 10;
      SUBJECTS.forEach((sub) => {
        const sid = subId[sub];
        const note = () => Math.max(2, Math.min(20, Math.round((ability + (rnd() * 6 - 3)) * 2) / 2));
        const ev = evalId[sid];
        d.grades.push({ id: DB.uid('g'), studentId: st.id, subjectId: sid, term: 1, type: ev.d1, value: note() });
        d.grades.push({ id: DB.uid('g'), studentId: st.id, subjectId: sid, term: 1, type: ev.i1, value: note() });
        d.grades.push({ id: DB.uid('g'), studentId: st.id, subjectId: sid, term: 1, type: 'composition', value: note() });
        if (rnd() < 0.6) d.grades.push({ id: DB.uid('g'), studentId: st.id, subjectId: sid, term: 2, type: ev.d2, value: note() });
      });
    });

    /* Conduite (trimestre 1) */
    d.students.forEach((st) => {
      const v = int(11, 20);
      d.conduct.push({
        id: DB.uid('cd'), studentId: st.id, term: 1, value: v,
        remark: v >= 17 ? 'Excellente conduite' : v >= 13 ? 'Bonne conduite' : pick(['Bavard en classe', 'Doit se corriger', 'Retards fréquents'])
      });
    });

    /* Présences : 12 derniers jours d'école (lundi-vendredi) */
    const days = [];
    const cur = new Date();
    while (days.length < 12) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) days.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() - 1);
    }
    days.forEach((date) => {
      d.students.forEach((st) => {
        const r = rnd();
        const status = r < 0.86 ? 'present' : r < 0.94 ? 'absent' : 'retard';
        d.attendance.push({ id: DB.uid('a'), date, classId: st.classId, studentId: st.id, status, justified: status === 'absent' && rnd() < 0.5 });
      });
    });

    /* Salaires : novembre payé pour la majorité, quelques-uns restent dus */
    const sess = DB.getSession();
    const people = [
      ...d.teachers.map((t) => ({ type: 'enseignant', id: t.id, name: `${t.lastName} ${t.firstName}`, position: t.specialty, salary: t.salary })),
      ...d.staff.map((p) => ({ type: 'personnel', id: p.id, name: `${p.lastName} ${p.firstName}`, position: p.position, salary: p.salary }))
    ];
    people.forEach((person, idx) => {
      if (idx % 7 === 3) return;
      d.counters.salary += 1;
      d.salaries.push({
        id: DB.uid('sal'), receiptNo: 'S' + String(d.counters.salary).padStart(5, '0'),
        personType: person.type, personId: person.id, personName: person.name, position: person.position,
        month: '2026-11', amount: person.salary, date: '2026-11-28',
        method: pick(['espèces', 'virement', 'Orange Money']), note: '',
        paidBy: sess ? sess.username : 'direction', paidByName: sess ? sess.name : 'Direction'
      });
    });

    /* Décaissements */
    [['Facture électricité EDE', 'Électricité / Eau', 45000, '2026-10-25'],
     ['Facture eau SOMAGEP', 'Électricité / Eau', 22000, '2026-11-03'],
     ['Réparation table-bancs', 'Réparation', 35000, '2026-11-12'],
     ['Fournitures de bureau', 'Fournitures', 28000, '2026-11-20'],
     ['Carburant car de ramassage', 'Transport', 60000, '2026-12-02'],
     ['Cantine — vivres', 'Cantine', 75000, '2026-12-05'],
     ['Journée culturelle', 'Événement', 40000, '2026-12-10'],
     ['Produits d\'entretien', 'Fonctionnement', 15000, '2026-12-14']
    ].forEach(([label, category, amount, date]) => d.expenses.push({ id: DB.uid('e'), label, category, amount, date }));

    DB.save();
    U.audit('Import', `Données de test générées : ${d.classes.length} classes, ${d.students.length} élèves, ${d.teachers.length + d.staff.length} personnels, ${d.grades.length} notes, ${d.attendance.length} présences, ${d.payments.length} paiements`);
    return {
      classes: d.classes.length, students: d.students.length, teachers: d.teachers.length, staff: d.staff.length,
      timetable: d.timetable.length, payments: d.payments.length, grades: d.grades.length,
      attendance: d.attendance.length, conduct: d.conduct.length, salaries: d.salaries.length, expenses: d.expenses.length,
      ok, overdue, partial, t2paid
    };
  }

  Views.seed = function (view) {
    const sess = DB.getSession();
    if (!sess || !['promoteur', 'directeur'].includes(sess.role)) {
      view.innerHTML = `<div class="card empty"><div class="ico">🔒</div><p>Page réservée au promoteur et au directeur.</p></div>`;
      return;
    }
    const d = DB.load();
    view.innerHTML = `
      <div class="page-head"><h2>🧪 Données de test</h2></div>
      <div class="card">
        <p><b>Établissement concerné :</b> ${U.esc(d.settings.schoolName)}</p>
        <p style="font-size:13.5px">Cette page génère un jeu de données réaliste pour tester l'interface :</p>
        <ul style="font-size:13.5px;margin:6px 0 12px 20px">
          <li>9 classes : de la 1ère à la 9e année (Fondamental 1 et 2, DEF en 9e)</li>
          <li>8 matières, 10 enseignants, 5 membres du personnel, 108 élèves avec tuteurs</li>
          <li>Échéanciers en 3 tranches, paiements du 2e trimestre : à jour, partiels et en retard</li>
          <li>Notes du 1er trimestre complètes (bulletins prêts) + 2e trimestre en cours, conduite</li>
          <li>Présences des 12 derniers jours d'école, salaires de novembre (quelques-uns dus), décaissements</li>
          <li>Emploi du temps complet : 5 jours × 4 créneaux pour chaque classe</li>
        </ul>
        <div class="card" style="background:var(--danger-light);border:none;padding:12px;margin-bottom:12px">
          <b style="color:var(--danger)">⚠️ Attention :</b> toutes les données pédagogiques et financières <b>existantes de cette école seront remplacées</b> (classes, élèves, enseignants, personnel, notes, présences, paiements, salaires, décaissements).
        </div>
        <button class="btn danger" id="btn-seed">⚡ Générer les données de test</button>
      </div>`;
    view.querySelector('#btn-seed').onclick = () => {
      U.confirmDialog(`Remplacer les données de « ${d.settings.schoolName} » par le jeu de test ? Cette opération est irréversible.`, () => {
        const r = run();
        U.toast(`Données générées : ${r.classes} classes, ${r.students} élèves, ${r.payments} paiements`, 'success');
        setTimeout(() => { location.hash = '#/dashboard'; refresh(); }, 900);
      });
    };
  };

  /* Crochet pour les tests automatisés */
  Views.seedRun = run;

  /* 🧪 École de démonstration Kariba : efface TOUTES les données locales de
     l'application (écoles, comptes, données) puis crée l'école Kariba avec un
     compte démo (directeur) et toutes les données simulées. Retourne l'utilisateur. */
  Views.demoKariba = function () {
    DB.reset();
    const schoolId = DB.createSchool({
      name: 'Complexe Scolaire Kariba',
      address: 'Badalabougou, Bamako, Mali',
      phone: '+223 76 00 11 22',
      motto: 'Discipline • Travail • Réussite'
    });
    DB.createUser({
      name: 'Compte Démo',
      username: 'demo',
      pass: '',
      role: 'directeur',
      schoolIds: [schoolId],
      linkId: null,
      googleEmail: 'demo@kariba.ml'
    });
    const user = DB.users().find((x) => x.username === 'demo');
    DB.setSession(user, schoolId);
    run();
    DB.grantSubscription(schoolId, 12);
    DB.savePlatform();
    DB.audit('Création', 'École de démonstration Kariba chargée (compte démo, données simulées)');
    return user;
  };
})();

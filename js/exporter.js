/* Dossier structuré de l'école : création d'une arborescence de dossiers
   sur la machine (File System Access API — Chrome/Edge) avec repli
   téléchargement. L'application écrit et met à jour les fichiers ; elle ne
   supprime jamais rien elle-même. */
(function () {
  'use strict';

  const handles = {};

  function supported() { return typeof window.showDirectoryPicker === 'function'; }

  function folderName(raw) {
    const name = String(raw || 'École').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 80);
    return name || 'École';
  }

  function csv(rows) {
    return rows.map((r) => r.map((c) => U.csvEscape(c == null ? '' : String(c))).join(',')).join('\r\n');
  }

  function className(d, id) {
    const c = d.classes.find((x) => x.id === id);
    return c ? c.name : '';
  }

  function studentName(d, id) {
    const s = d.students.find((x) => x.id === id);
    return s ? `${s.lastName || ''} ${s.firstName || ''}`.trim() : '';
  }

  function subjectName(d, id) {
    const s = d.subjects.find((x) => x.id === id);
    return s ? s.name : '';
  }

  function studentRows(d) {
    const rows = [['Matricule', 'Prénom', 'Nom', 'Sexe', 'Naissance', 'Classe', 'Statut', 'Parent', 'Téléphone parent']];
    d.students.forEach((s) => rows.push([
      s.matricule || '', s.firstName || '', s.lastName || '', s.sex || '', s.birthDate || '',
      className(d, s.classId), s.status || 'actif', s.parentName || s.parent || '', s.parentPhone || s.phone || ''
    ]));
    return rows;
  }

  function teacherRows(d) {
    const rows = [['Prénom', 'Nom', 'Spécialité', 'Salaire (FCFA)', 'Téléphone', 'Email']];
    d.teachers.forEach((t) => rows.push([
      t.firstName || '', t.lastName || '', t.specialty || '', t.salary || 0, t.phone || '', t.email || ''
    ]));
    return rows;
  }

  function staffRows(d) {
    const rows = [['Prénom', 'Nom', 'Poste', 'Salaire (FCFA)', 'Téléphone']];
    d.staff.forEach((p) => rows.push([
      p.firstName || '', p.lastName || '', p.position || '', p.salary || 0, p.phone || ''
    ]));
    return rows;
  }

  function paymentRows(d) {
    const rows = [['Date', 'N° reçu', 'Élève', 'Classe', 'Type', 'Trimestre', 'Montant (FCFA)', 'Mode', 'Note']];
    d.payments.forEach((p) => rows.push([
      p.date || '', p.receiptNo || p.receipt || p.id || '', studentName(d, p.studentId),
      className(d, p.classId), p.type || '', p.term || '', p.amount || 0, p.method || '', p.note || ''
    ]));
    return rows;
  }

  function staffName(d, id) {
    const p = d.staff.find((x) => x.id === id) || d.teachers.find((x) => x.id === id);
    if (p) return `${p.lastName || ''} ${p.firstName || ''}`.trim();
    const u = (DB.users() || []).find((x) => x.id === id);
    return u ? u.name : (id || '');
  }

  function salaryRows(d) {
    const rows = [['Date', 'Bénéficiaire', 'Mois', 'Montant (FCFA)', 'Note']];
    d.salaries.forEach((s) => rows.push([
      s.date || '', s.name || staffName(d, s.staffId || s.personId), s.month || '', s.amount || 0, s.note || ''
    ]));
    return rows;
  }

  function expenseRows(d) {
    const rows = [['Date', 'Catégorie', 'Libellé', 'Montant (FCFA)', 'Note']];
    d.expenses.forEach((e) => rows.push([
      e.date || '', e.category || '', e.label || e.title || '', e.amount || 0, e.note || ''
    ]));
    return rows;
  }

  function gradeRows(d) {
    const rows = [['Matricule', 'Élève', 'Matière', 'Trimestre', 'Type', 'Note']];
    d.grades.forEach((g) => {
      const st = d.students.find((x) => x.id === g.studentId);
      rows.push([
        (st && st.matricule) || '', studentName(d, g.studentId), subjectName(d, g.subjectId),
        g.term || '', g.type || '', g.value == null ? '' : g.value
      ]);
    });
    return rows;
  }

  function treasury(d) {
    const sum = (arr) => arr.reduce((a, x) => a + (Number(x.amount) || 0), 0);
    const receipts = sum(d.payments);
    const salaries = sum(d.salaries);
    const expenses = sum(d.expenses);
    return { recettes: receipts, salaires: salaries, depenses: expenses, solde: receipts - salaries - expenses };
  }

  function readme(schoolName) {
    return [
      `DOSSIER DE L'ÉTABLISSEMENT : ${schoolName}`,
      `Généré par Kalanko Écoles le ${U.todayISO()}`,
      '',
      'CONTENU :',
      '- informations.json       : paramètres de l\'établissement',
      '- 01_Eleves/              : liste des élèves (eleves.csv)',
      '- 02_Personnel/           : enseignants et personnel (CSV)',
      '- 03_Finances/            : paiements, salaires, dépenses (CSV) et trésorerie (JSON)',
      '- 04_Notes_Bulletins/     : toutes les notes saisies (notes.csv)',
      '- 05_Documents/           : emplacement pour vos documents (OS)',
      '- 06_Sauvegardes/         : sauvegarde complète datée de l\'établissement',
      '- 07_Historique/          : journal des actions (journal.json)',
      '',
      'RÈGLES :',
      '- L\'application ÉCRIT et MET À JOUR ces fichiers (bouton 🔄 Synchroniser) ;',
      '  elle ne supprime jamais un fichier du dossier.',
      '- Les sauvegardes de 06_Sauvegardes sont datées : chaque synchronisation',
      '  ajoute la sauvegarde du jour sans écraser les autres jours.',
      '',
      'LIMITE TECHNIQUE (à connaître) :',
      'Un site web ne peut pas verrouiller des fichiers au niveau du système',
      'd\'exploitation : rien n\'empêche techniquement une personne accédant à',
      'cet ordinateur de modifier un fichier ici. La protection réelle des',
      'données reste la sauvegarde 06_Sauvegardes (restaurable dans',
      'Paramètres > Sauvegarde) et le journal 07_Historique, qui révèle toute',
      'divergence. Ne partagez cet ordinateur qu\'avec des personnes de confiance.'
    ].join('\r\n');
  }

  /* Construit la liste des fichiers { path, name, content } du dossier. */
  function buildExports(schoolId) {
    const d = DB.loadSchool(schoolId);
    const schoolName = (d.settings && d.settings.name) || 'École';
    const logs = (DB.auditLogs() || []).filter((l) => l.schoolId === schoolId);
    return [
      { path: '', name: 'lisez-moi.txt', content: readme(schoolName) },
      { path: '', name: 'informations.json', content: JSON.stringify(d.settings, null, 2) },
      { path: '01_Eleves', name: 'eleves.csv', content: csv(studentRows(d)) },
      { path: '02_Personnel', name: 'enseignants.csv', content: csv(teacherRows(d)) },
      { path: '02_Personnel', name: 'personnel.csv', content: csv(staffRows(d)) },
      { path: '03_Finances', name: 'paiements.csv', content: csv(paymentRows(d)) },
      { path: '03_Finances', name: 'salaires.csv', content: csv(salaryRows(d)) },
      { path: '03_Finances', name: 'depenses.csv', content: csv(expenseRows(d)) },
      { path: '03_Finances', name: 'tresorerie.json', content: JSON.stringify(treasury(d), null, 2) },
      { path: '04_Notes_Bulletins', name: 'notes.csv', content: csv(gradeRows(d)) },
      { path: '05_Documents', name: 'a-remplir.txt', content: 'Placez ici vos documents scannés (reçus, autorisations, bulletins signés…).' },
      { path: '06_Sauvegardes', name: `sauvegarde-${U.todayISO()}.json`, content: JSON.stringify(d, null, 2) },
      { path: '07_Historique', name: 'journal.json', content: JSON.stringify(logs, null, 2) }
    ];
  }

  async function getSub(dir, path) {
    let h = dir;
    for (const part of String(path).split('/')) {
      if (!part) continue;
      h = await h.getDirectoryHandle(part, { create: true });
    }
    return h;
  }

  async function sync(schoolId, dir) {
    const files = buildExports(schoolId);
    for (const f of files) {
      const sub = await getSub(dir, f.path);
      const fh = await sub.getFileHandle(f.name, { create: true });
      const w = await fh.createWritable();
      await w.write(f.content);
      await w.close();
    }
    return files.length;
  }

  /* Crée (ou retrouve) le dossier de l'école et le remplit. */
  async function open(schoolId) {
    const d = DB.loadSchool(schoolId);
    const name = folderName(d.settings && d.settings.name);
    if (!supported()) return downloadAll(schoolId);
    const parent = await window.showDirectoryPicker({ mode: 'readwrite', id: 'kalanko-ecoles' });
    const dir = await parent.getDirectoryHandle(name, { create: true });
    handles[schoolId] = dir;
    const n = await sync(schoolId, dir);
    return { name: dir.name, files: n };
  }

  /* Met à jour le dossier déjà lié dans cette session d'onglet. */
  async function resync(schoolId) {
    const dir = handles[schoolId];
    if (!dir) return open(schoolId);
    const n = await sync(schoolId, dir);
    return { name: dir.name, files: n };
  }

  /* Repli sans File System Access API : téléchargements des fichiers clés. */
  function downloadAll(schoolId) {
    const d = DB.loadSchool(schoolId);
    const base = folderName(d.settings && d.settings.name);
    const wanted = ['eleves.csv', 'enseignants.csv', 'paiements.csv', 'notes.csv'];
    const files = buildExports(schoolId).filter((f) => wanted.includes(f.name) || f.name === 'lisez-moi.txt');
    files.forEach((f, i) => {
      setTimeout(() => U.downloadFile(`${base}_${f.name}`, f.content, 'text/plain'), i * 400);
    });
    setTimeout(() => {
      U.downloadFile(
        `${base}_sauvegarde-${U.todayISO()}.json`,
        JSON.stringify(d, null, 2),
        'application/json'
      );
      U.toast(`Dossier « ${base} » exporté en téléchargements (navigateur sans accès dossiers)`, 'success');
    }, files.length * 400 + 100);
    return { name: base, files: files.length + 1, fallback: true };
  }

  window.U = window.U || {};
  U.SchoolFolder = { supported, folderName, buildExports, open, resync, downloadAll };
})();

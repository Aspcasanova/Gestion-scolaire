/* Vue : Élèves (liste, recherche, fiche, ajout, modification, import/export CSV) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const CSV_HEADERS = ['Matricule', 'Prénom', 'Nom', 'Sexe', 'Date de naissance', 'Classe', 'Nom du tuteur', 'Lien de parenté', 'Téléphone', 'Adresse', 'Statut', 'Prise en charge', 'Motif'];

  function toCSV(rows) {
    return '\uFEFF' + rows.map((r) => r.map(U.csvEscape).join(';')).join('\r\n');
  }

  function exportCSV() {
    const d = DB.load();
    const rows = [CSV_HEADERS];
    [...d.students].sort((a, b) => U.studentName(a).localeCompare(U.studentName(b), 'fr')).forEach((s) => {
      rows.push([
        s.matricule, s.firstName, s.lastName, s.sex, s.birthDate,
        (U.classById(s.classId) || {}).name || '',
        s.guardianName || '', s.guardian || '', s.phone || '', s.address || '', s.status || 'actif',
        U.aidLabel(s), (s.aid && s.aid.note) || ''
      ]);
    });
    U.downloadFile(`eleves-${U.esc((d.settings.schoolName || 'ecole').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase())}-${U.todayISO()}.csv`, toCSV(rows), 'text/csv;charset=utf-8');
    U.toast('Export CSV téléchargé', 'success');
  }

  function downloadTemplate() {
    const rows = [CSV_HEADERS,
      ['2024-0101', 'Moussa', 'Sanogo', 'M', '2012-05-14', '6e A', 'Sanogo Amadou', 'Père', '+223 76 12 34 56', 'Badalabougou', 'actif'],
      ['2024-0102', 'Oumou', 'Cissé', 'F', '15/06/2013', '5e B', 'Cissé Fatoumata', 'Mère', '+223 66 23 45 67', 'Hamdallaye', 'actif']
    ];
    U.downloadFile('modele-import-eleves.csv', toCSV(rows), 'text/csv;charset=utf-8');
    U.toast('Modèle CSV téléchargé', 'success');
  }

  function importModal(render) {
    const d = DB.load();
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
        Importez vos élèves depuis un fichier CSV (Excel → « Enregistrer sous → CSV »).
        Colonnes reconnues : Matricule, Prénom, Nom, Sexe, Date de naissance, Classe, Nom du tuteur,
        Lien de parenté, Téléphone, Adresse, Statut. L'ordre des colonnes est libre ; les colonnes
        inconnues sont ignorées.
      </p>
      <div class="form-actions" style="margin-bottom:12px">
        <button class="btn secondary small" data-template>⬇️ Télécharger le modèle CSV</button>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Fichier CSV *</label>
          <input type="file" name="csvfile" accept=".csv,.txt,text/csv">
        </div>
        <div class="field">
          <label>Frais mensuels des nouvelles classes (FCFA)</label>
          <input type="number" name="newfee" min="0" step="500" value="0">
        </div>
      </div>
      <div class="field" style="margin-top:4px">
        <label>… ou collez directement vos lignes Excel (sélectionnez vos cellules → Ctrl+C → collez ici)</label>
        <textarea id="paste-area" rows="5" placeholder="Prénom	Nom	Classe	Téléphone	tuteur…" style="width:100%;font-family:monospace;font-size:12.5px"></textarea>
      </div>
      <div class="form-actions" style="margin-bottom:12px">
        <button class="btn secondary small" id="btn-paste-preview">👁️ Aperçu du contenu collé</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;font-size:13.5px">
        <label style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" name="createclasses" checked> Créer automatiquement les classes manquantes
        </label>
        <label style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" name="updateexisting"> Mettre à jour les élèves existants (même matricule) — sinon ils sont ignorés
        </label>
      </div>
      <div id="import-preview" style="margin-top:14px"></div>
    </div>`);

    box.querySelector('[data-template]').onclick = downloadTemplate;

    box.querySelector('#btn-paste-preview').onclick = () => {
      const text = box.querySelector('#paste-area').value;
      if (!text.trim()) { U.toast('Collez d\'abord vos lignes dans la zone de texte', 'error'); return; }
      const opts = {
        createClasses: box.querySelector('[name=createclasses]').checked,
        updateExisting: box.querySelector('[name=updateexisting]').checked,
        newFee: Number(box.querySelector('[name=newfee]').value) || 0
      };
      showImportPreview(box, text, opts, render);
    };

    box.querySelector('input[name=csvfile]').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const opts = {
          createClasses: box.querySelector('[name=createclasses]').checked,
          updateExisting: box.querySelector('[name=updateexisting]').checked,
          newFee: Number(box.querySelector('[name=newfee]').value) || 0
        };
        showImportPreview(box, reader.result, opts, render);
      };
      reader.readAsText(file, 'UTF-8');
    });

    U.openModal('Importer des élèves (CSV)', box);
  }

  function showImportPreview(box, text, opts, render) {
    const d = DB.load();
    const parsed = U.parseCSV(text);
    if (!parsed.rows.length) {
      box.querySelector('#import-preview').innerHTML = `<div class="empty">Fichier vide ou illisible.</div>`;
      return;
    }

    const normClassMap = {};
    d.classes.forEach((c) => { normClassMap[U.normKey(c.name)] = c; });
    const newClasses = [];
    const matriculeIndex = {};
    d.students.forEach((s) => { if (s.matricule) matriculeIndex[s.matricule] = s; });

    const toCreate = [], toUpdate = [], errors = [], duplicateSkips = [];
    parsed.rows.forEach((row, i) => {
      const line = i + 2;
      const firstName = U.pickField(row, ['prenom', 'prenoms', 'firstname', 'firstname']);
      const lastName = U.pickField(row, ['nom', 'nomfamille', 'lastname', 'nomde Famille', 'nomdefamille']);
      if (!firstName && !lastName) {
        errors.push(`Ligne ${line} : prénom et nom manquants — ignorée.`);
        return;
      }
      let classId = null;
      const className = U.pickField(row, ['classe', 'classeactuelle', 'class']);
      if (className) {
        const key = U.normKey(className);
        if (normClassMap[key]) classId = normClassMap[key].id;
        else if (opts.createClasses) {
          const c = { id: DB.uid('c'), name: className.trim(), level: '', fee: opts.newFee, mainTeacherId: '' };
          newClasses.push(c);
          normClassMap[key] = c;
          classId = c.id;
        } else {
          errors.push(`Ligne ${line} : classe « ${className} » introuvable — activez la création automatique ou créez-la.`);
          return;
        }
      } else {
        errors.push(`Ligne ${line} : colonne Classe vide — ignorée.`);
        return;
      }

      const sexRaw = U.pickField(row, ['sexe', 'genre', 'sex']).toLowerCase();
      const sex = sexRaw.startsWith('f') ? 'F' : (sexRaw.startsWith('m') ? 'M' : 'M');
      const birthDate = U.parseDateFR(U.pickField(row, ['datenaissance', 'naissance', 'datedenaissance', 'birthdate']));
      const statusRaw = U.normKey(U.pickField(row, ['statut', 'status']));
      const status = statusRaw.includes('rad') ? 'radié' : (statusRaw.includes('dipl') ? 'diplômé' : 'actif');

      const record = {
        matricule: U.pickField(row, ['matricule', 'matriculeeleve', 'id']),
        firstName, lastName, sex, birthDate, classId,
        guardianName: U.pickField(row, ['nomtuteur', 'tuteur', 'nomdututeur', 'parent', 'nomduparent']),
        guardian: U.pickField(row, ['lienparente', 'lien', 'parente', 'lienparental']),
        phone: U.pickField(row, ['telephone', 'tel', 'portable', 'telephonetuteur', 'phone']),
        address: U.pickField(row, ['adresse', 'quartier', 'address']),
        status
      };

      if (record.matricule && matriculeIndex[record.matricule]) {
        if (opts.updateExisting) toUpdate.push({ existing: matriculeIndex[record.matricule], record, line });
        else duplicateSkips.push(`Ligne ${line} : matricule ${record.matricule} déjà présent — ignorée.`);
        return;
      }
      if (!record.matricule) record.matricule = DB.nextStudentMatricule();
      toCreate.push(record);
    });

    const preview = box.querySelector('#import-preview');
    const sample = toCreate.slice(0, 6);
    preview.innerHTML = `
      <div class="grid-stats">
        <div class="stat"><div class="ico green">➕</div><div><div class="val">${toCreate.length}</div><div class="lbl">À inscrire</div></div></div>
        <div class="stat"><div class="ico blue">✏️</div><div><div class="val">${toUpdate.length}</div><div class="lbl">À mettre à jour</div></div></div>
        <div class="stat"><div class="ico gold">🏫</div><div><div class="val">${newClasses.length}</div><div class="lbl">Classes à créer</div></div></div>
        <div class="stat"><div class="ico red">⚠️</div><div><div class="val">${errors.length}</div><div class="lbl">Lignes en erreur</div></div></div>
      </div>
      ${newClasses.length ? `<p style="font-size:13px;margin-bottom:8px"><b>Nouvelles classes :</b> ${U.esc([...new Set(newClasses.map((c) => c.name))].join(', '))}</p>` : ''}
      ${sample.length ? `
      <div class="table-wrap" style="box-shadow:none;margin-bottom:10px"><table>
        <thead><tr><th>Matricule</th><th>Élève</th><th>Classe</th><th>Sexe</th><th>Naissance</th></tr></thead>
        <tbody>${sample.map((r) => `<tr>
          <td>${U.esc(r.matricule)}</td><td><b>${U.esc(r.lastName)} ${U.esc(r.firstName)}</b></td>
          <td>${U.esc((d.classes.concat(newClasses).find((c) => c.id === r.classId) || {}).name || '—')}</td>
          <td>${r.sex}</td><td>${r.birthDate || '—'}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
      ${errors.length ? `<div class="card" style="background:var(--danger-light);border:none;padding:12px;margin-bottom:10px">
        <b style="color:var(--danger)">${errors.length} ligne(s) en erreur :</b>
        <ul style="font-size:12.5px;margin:6px 0 0 18px;color:var(--danger)">${errors.slice(0, 8).map((e) => `<li>${U.esc(e)}</li>`).join('')}${errors.length > 8 ? `<li>… et ${errors.length - 8} autres</li>` : ''}</ul>
      </div>` : ''}
      ${duplicateSkips.length ? `<p style="font-size:12.5px;color:var(--warn)">${duplicateSkips.length} doublon(s) ignoré(s) (matricules déjà présents).</p>` : ''}
      <div class="form-actions">
        <button class="btn" data-apply ${(toCreate.length + toUpdate.length) ? '' : 'disabled'}>✅ Importer ${toCreate.length + toUpdate.length} élève(s)</button>
        <button class="btn secondary" data-cancel2>Annuler</button>
      </div>`;

    preview.querySelector('[data-cancel2]').onclick = U.closeModal;
    preview.querySelector('[data-apply]').onclick = () => {
      if (newClasses.length) d.classes.push(...newClasses);
      toCreate.forEach((r) => {
        d.students.push({ id: DB.uid('st'), enrolledAt: U.todayISO(), ...r });
      });
      toUpdate.forEach(({ existing, record }) => {
        Object.keys(record).forEach((k) => { if (record[k]) existing[k] = record[k]; });
      });
      DB.save();
      U.closeModal();
      U.toast(`Import terminé : ${toCreate.length} inscrit(s), ${toUpdate.length} mis à jour, ${newClasses.length} classe(s) créée(s)`, 'success');
        U.audit('Import', `Import CSV élèves : ${toCreate.length} inscrit(s), ${toUpdate.length} mis à jour`);
      render();
    };
  }

  function studentForm(st, onDone) {
    const d = DB.load();
    /* Balise <form> obligatoire : FormData et l'événement submit exigent un vrai formulaire. */
    const box = U.el(`<form>
      <div class="form-grid">
        ${U.fieldHTML('Matricule', st ? `<input name="matricule" value="${U.esc(st.matricule)}" readonly>` : `<input name="matricule" value="${U.esc(DB.nextStudentMatricule())}" readonly>`)}
        ${U.fieldHTML('Prénom *', `<input name="firstName" required value="${U.esc(st && st.firstName)}">`)}
        ${U.fieldHTML('Nom *', `<input name="lastName" required value="${U.esc(st && st.lastName)}">`)}
        ${U.fieldHTML('Sexe', `<select name="sex">
            <option value="M" ${st && st.sex === 'M' ? 'selected' : ''}>Masculin</option>
            <option value="F" ${st && st.sex === 'F' ? 'selected' : ''}>Féminin</option>
          </select>`)}
        ${U.fieldHTML('Date de naissance', `<input name="birthDate" type="date" value="${U.esc(st && st.birthDate)}">`)}
        ${U.fieldHTML('Classe *', `<select name="classId" required>${U.selectOptions(d.classes, 'id', (c) => c.name, st && st.classId)}</select>`)}
        ${U.fieldHTML('Nom du tuteur', `<input name="guardianName" value="${U.esc(st && st.guardianName)}">`)}
        ${U.fieldHTML('Lien de parenté', `<select name="guardian">
            ${['Père', 'Mère', 'Oncle', 'Tante', 'Grand-père', 'Grand-mère', 'Tuteur légal'].map((g) =>
              `<option ${st && st.guardian === g ? 'selected' : ''}>${g}</option>`).join('')}
          </select>`)}
        ${U.fieldHTML('Téléphone tuteur', `<input name="phone" type="tel" placeholder="+223 …" value="${U.esc(st && st.phone)}">`)}
        ${U.fieldHTML('Adresse / quartier', `<input name="address" value="${U.esc(st && st.address)}">`)}
        ${U.fieldHTML('Prise en charge', `<select name="aidType" id="sel-aid">
            <option value="aucune" ${!st || !st.aid || st.aid.type === 'aucune' ? 'selected' : ''}>Aucune</option>
            <option value="totale" ${st && st.aid && st.aid.type === 'totale' ? 'selected' : ''}>Bourse totale (exonéré)</option>
            <option value="partielle" ${st && st.aid && st.aid.type === 'partielle' ? 'selected' : ''}>Bourse partielle</option>
          </select>`)}
        <div id="aid-fields" style="display:${st && st.aid && st.aid.type === 'partielle' ? 'contents' : 'none'}">
          ${U.fieldHTML('Bourse — % couvert (prioritaire)', `<input name="aidPercent" type="number" min="0" max="100" step="5" value="${st && st.aid ? U.esc(st.aid.percent || '') : ''}" placeholder="50">`)}
          ${U.fieldHTML('Bourse — ou montant fixe (FCFA)', `<input name="aidAmount" type="number" min="0" step="1000" value="${st && st.aid ? U.esc(st.aid.amount || '') : ''}" placeholder="25000">`)}
        </div>
        ${U.fieldHTML('Motif de la prise en charge', `<input name="aidNote" value="${U.esc(st && st.aid ? st.aid.note : '')}" placeholder="Bourse de l'État, fondation, mérite…">`)}
        ${U.fieldHTML('Statut', `<select name="status">
            <option value="actif" ${!st || st.status === 'actif' ? 'selected' : ''}>Actif</option>
            <option value="radié" ${st && st.status === 'radié' ? 'selected' : ''}>Radié</option>
            <option value="diplômé" ${st && st.status === 'diplômé' ? 'selected' : ''}>Diplômé (fin de cycle)</option>
          </select>`)}
      </div>
      <div class="form-actions">
        <button class="btn" type="submit">${st ? 'Enregistrer' : 'Inscrire l\'élève'}</button>
        <button class="btn secondary" type="button" data-cancel>Annuler</button>
      </div>
    </form>`);

    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('#sel-aid').addEventListener('change', (e) => {
      box.querySelector('#aid-fields').style.display = e.target.value === 'partielle' ? 'contents' : 'none';
    });
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!st && !U.guardWrite()) return;
      const fd = new FormData(box);
      const data = Object.fromEntries(fd.entries());
      const aidType = data.aidType || 'aucune';
      const aid = aidType === 'aucune' ? null : {
        type: aidType,
        percent: aidType === 'partielle' ? (Number(data.aidPercent) || 0) : 0,
        amount: aidType === 'partielle' ? (Number(data.aidAmount) || 0) : 0,
        note: (data.aidNote || '').trim()
      };
      if (aidType === 'partielle' && !aid.percent && !aid.amount) {
        U.toast('Bourse partielle : indiquez un pourcentage ou un montant', 'error');
        return;
      }
      delete data.aidType; delete data.aidPercent; delete data.aidAmount; delete data.aidNote;
      const db = DB.load();
      if (st) {
        Object.assign(st, data);
        st.aid = aid;
        U.toast('Élève mis à jour', 'success');
        U.audit('Modification', `Élève ${data.firstName} ${data.lastName} mis à jour${aid ? ` — prise en charge : ${U.aidLabel(st)}` : ''}`);
      } else {
        db.students.push({ id: DB.uid('st'), enrolledAt: U.todayISO(), aid, ...data });
        U.toast('Élève inscrit avec succès', 'success');
        U.audit('Création', `Inscription de ${data.firstName} ${data.lastName}`);
      }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(st ? 'Modifier l\'élève' : 'Nouvelle inscription', box);
  }

  function showStudent(id, rerender) {
    const st = U.studentById(id);
    if (!st) return;
    const cls = U.classById(st.classId);
    const paid = U.paidForStudent(id);
    const due = U.dueForStudent(st);
    const balance = due - paid;
    const sched = U.scheduleOfClass(st.classId);
    const nt = U.nextTranche(st);
    const aidInfo = U.aidForStudent(st);
    const aidText = U.aidLabel(st);
    const report = U.termReport(id, 1);

    const box = U.el(`<div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
        <span class="avatar" style="width:48px;height:48px;font-size:16px">${U.esc(U.initials(st.firstName, st.lastName))}</span>
        <div>
          <div style="font-weight:700;font-size:16px">${U.esc(U.studentName(st))}</div>
          <div style="font-size:12.5px;color:var(--muted)">${U.esc(st.matricule)} — ${U.esc(cls ? cls.name : 'sans classe')} · ${U.esc(st.sex === 'F' ? 'Féminin' : 'Masculin')}</div>
        </div>
      </div>
      <div class="form-grid">
        <div>${U.fieldHTML('Né(e) le', `<p>${U.fmtDate(st.birthDate)}</p>`)}
        ${U.fieldHTML('Tuteur', `<p>${U.esc(st.guardianName || '—')} (${U.esc(st.guardian || '—')})</p>`)}</div>
        <div>${U.fieldHTML('Téléphone', `<p>${U.esc(st.phone || '—')}</p>`)}
        ${U.fieldHTML('Adresse', `<p>${U.esc(st.address || '—')}</p>`)}</div>
      </div>
      ${aidText ? `<p style="font-size:13px;margin:0 0 6px"><span class="badge warn">🎓 ${U.esc(aidText)}</span> ${st.aid && st.aid.note ? `— ${U.esc(st.aid.note)}` : ''} <span style="color:var(--muted)">(scolarité réduite de ${U.fcfa(aidInfo.reduction)})</span></p>` : ''}
      ${sched.length ? `<p style="font-size:12.5px;color:var(--muted);margin:0 0 6px">📅 Échéancier : ${sched.length} tranche(s)${nt ? ` — prochaine : <b>${U.esc(nt.name)}</b> ${U.fcfa(nt.amount)} avant le ${U.fmtDate(nt.dueDate)}` : ' — toutes couvertes'}</p>` : ''}
      <div class="moyenne-box">
        <div class="m-item"><div class="v">${U.fcfa(paid)}</div><div class="l">Payé</div></div>
        <div class="m-item"><div class="v" style="color:${balance > 0 ? 'var(--danger)' : 'var(--ok)'}">${U.fcfa(Math.max(0, balance))}</div><div class="l">Reste à payer</div></div>
        <div class="m-item"><div class="v">${report.moyenne !== null ? report.moyenne + '/20' : '—'}</div><div class="l">Moyenne T1</div></div>
      </div>
      <div class="form-actions">
        <button class="btn secondary" data-print>🖨️ Bulletin T1</button>
        <button class="btn secondary" data-edit>✏️ Modifier</button>
        <button class="btn danger" data-del>🗑️ Supprimer</button>
      </div>
    </div>`);

    box.querySelector('[data-edit]').onclick = () => { U.closeModal(); studentForm(st, rerender); };
    box.querySelector('[data-print]').onclick = () => { U.closeModal(); location.hash = '#/notes'; };
    box.querySelector('[data-del]').onclick = () => {
      U.closeModal();
      U.confirmDialog(`Supprimer définitivement ${U.studentName(st)} et toutes ses données ?`, () => {
        const db = DB.load();
        db.students = db.students.filter((s) => s.id !== id);
        db.grades = db.grades.filter((g) => g.studentId !== id);
        db.payments = db.payments.filter((p) => p.studentId !== id);
        db.attendance = db.attendance.filter((a) => a.studentId !== id);
        DB.save();
        U.toast('Élève supprimé', 'success');
        U.audit('Suppression', `Élève ${U.studentName(st)} supprimé`);
        rerender();
      });
    };
    U.openModal('Fiche élève', box);
  }

  Views.students = function (view) {
    const d = DB.load();

    function render() {
      const q = (view.querySelector('[name=q]') || {}).value || '';
      const classId = (view.querySelector('[name=fclass]') || {}).value || '';
      const term = q.trim().toLowerCase();

      let list = [...d.students];
      if (classId) list = list.filter((s) => s.classId === classId);
      if (term) {
        list = list.filter((s) =>
          `${s.lastName} ${s.firstName} ${s.matricule}`.toLowerCase().includes(term));
      }
      list.sort((a, b) => (a.lastName + a.firstName).localeCompare(b.lastName + b.firstName, 'fr'));

      view.innerHTML = `
        <div class="page-head">
          <h2>Élèves (${list.length})</h2>
          <div class="actions">
            <button class="btn secondary small" id="btn-export-csv" title="Exporter les élèves en CSV">⬇️ CSV</button>
            <button class="btn secondary" id="btn-import">⬆️ Importer</button>
            <button class="btn" id="btn-add">＋ Inscrire un élève</button>
          </div>
        </div>
        <div class="filters">
          <input type="search" name="q" placeholder="🔍 Rechercher un élève (nom, matricule)…" value="${U.esc(q)}">
          <select name="fclass">
            <option value="">Toutes les classes</option>
            ${U.selectOptions(d.classes, 'id', (c) => c.name, classId)}
          </select>
        </div>
        ${list.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Élève</th><th>Matricule</th><th>Classe</th><th>Tuteur</th><th>Téléphone</th><th>Solde</th><th>Statut</th><th></th></tr></thead>
          <tbody>
            ${list.map((s) => {
              const balance = U.dueForStudent(s) - U.paidForStudent(s.id);
              const aidText = U.aidLabel(s);
              const stt = U.paymentStatus(s);
              return `<tr data-id="${s.id}" style="cursor:pointer">
                <td><span class="stud-cell"><span class="avatar">${U.esc(U.initials(s.firstName, s.lastName))}</span><b>${U.esc(U.studentName(s))}</b></span></td>
                <td>${U.esc(s.matricule)}</td>
                <td>${U.esc((U.classById(s.classId) || {}).name || '—')}</td>
                <td>${U.esc(s.guardianName || '—')}${aidText ? ` <span class="badge warn" title="${U.esc(s.aid && s.aid.note || 'Prise en charge')}">🎓</span>` : ''}</td>
                <td>${U.esc(s.phone || '—')}</td>
                <td>${U.dueForStudent(s) === 0 ? `<span class="badge ok">${aidText || 'À jour'}</span>` : (balance > 0 ? `<span class="badge ${stt.cls}">${U.fcfa(balance)}</span>` : `<span class="badge ok">À jour</span>`)}</td>
                <td><span class="badge ${s.status === 'actif' ? 'ok' : 'muted'}">${U.esc(s.status)}</span></td>
                <td><div class="actions-cell">
                  ${balance > 0 && s.phone ? `<button class="btn small secondary" data-remind="${s.id}" title="Relance WhatsApp du solde">📤</button>` : ''}
                  <button class="btn small secondary" data-edit="${s.id}">✏️</button>
                  <button class="btn small danger" data-del="${s.id}">🗑️</button>
                </div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">🧑‍🎓</div><p>Aucun élève trouvé.</p></div>`}`;

      view.querySelector('#btn-add').onclick = () => studentForm(null, render);
      view.querySelector('#btn-import').onclick = () => importModal(render);
      view.querySelector('#btn-export-csv').onclick = exportCSV;
      view.querySelectorAll('tr[data-id]').forEach((tr) => {
        tr.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          showStudent(tr.dataset.id, render);
        });
      });
      view.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); studentForm(U.studentById(b.dataset.edit), render); };
      });
      view.querySelectorAll('[data-remind]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const rem = U.paymentReminder(b.dataset.remind);
          if (rem && U.openWhatsApp(rem.phone, rem.msg)) U.toast('Relance WhatsApp préparée — appuyez sur Envoyer', 'success');
        };
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const st = U.studentById(b.dataset.del);
          U.confirmDialog(`Supprimer ${U.studentName(st)} ?`, () => {
            const db = DB.load();
            db.students = db.students.filter((s) => s.id !== st.id);
            db.grades = db.grades.filter((g) => g.studentId !== st.id);
            db.payments = db.payments.filter((p) => p.studentId !== st.id);
            db.attendance = db.attendance.filter((a) => a.studentId !== st.id);
            DB.save();
            U.toast('Élève supprimé', 'success');
            U.audit('Suppression', `Élève ${U.studentName(st)} supprimé`);
            render();
          });
        };
      });
      view.querySelectorAll('.filters [name=q]').forEach((inp) => {
        inp.addEventListener('input', () => render());
        inp.addEventListener('input', () => {
          const i = view.querySelector('[name=q]');
          i.focus();
          i.setSelectionRange(i.value.length, i.value.length);
        });
      });
      view.querySelector('[name=fclass]').addEventListener('change', render);
    }

    render();
  };
})();

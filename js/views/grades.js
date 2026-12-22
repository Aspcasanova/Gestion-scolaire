/* Vue : Notes & Bulletins */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const NOTE_HEADERS = [
    { keys: ['interrogation1', 'interro1', 'interogation1', 'i1'], label: 'Interrogation 1', kind: 'interro' },
    { keys: ['interrogation2', 'interro2', 'interogation2', 'i2'], label: 'Interrogation 2', kind: 'interro' },
    { keys: ['interrogation3', 'interro3', 'interogation3', 'i3'], label: 'Interrogation 3', kind: 'interro' },
    { keys: ['interrogation4', 'interro4', 'interogation4', 'i4'], label: 'Interrogation 4', kind: 'interro' },
    { keys: ['devoir1', 'devoire1', 'd1', 'devoir1sur20', 'devoirun'], label: 'Devoir 1', kind: 'devoir' },
    { keys: ['devoir2', 'devoire2', 'd2', 'devoir2sur20', 'devoirdeux'], label: 'Devoir 2', kind: 'devoir' },
    { keys: ['composition', 'compo', 'compositionsur20', 'examen'], label: 'Composition', kind: 'composition' }
  ];

  function parseNoteVal(raw) {
    const v = String(raw === undefined || raw === null ? '' : raw).trim().replace(',', '.');
    if (v === '') return { skip: true };
    const n = Number(v);
    if (isNaN(n) || n < 0 || n > 20) return { invalid: true };
    return { value: Math.round(n * 100) / 100 };
  }

  function findStudentForImport(d, row) {
    const mat = U.pickField(row, ['matricule', 'matriculeeleve', 'id']);
    if (mat) {
      const s = d.students.find((x) => x.matricule === mat);
      if (s) return s;
    }
    const ln = U.pickField(row, ['nom', 'nomfamille', 'lastname']);
    const fn = U.pickField(row, ['prenom', 'prenoms', 'firstname']);
    const cls = U.pickField(row, ['classe', 'classeactuelle', 'class']);
    if (ln && fn && cls) {
      const c = d.classes.find((x) => U.normKey(x.name) === U.normKey(cls));
      if (c) {
        const matches = d.students.filter((x) => x.classId === c.id
          && U.normKey(x.lastName) === U.normKey(ln)
          && U.normKey(x.firstName) === U.normKey(fn));
        if (matches.length === 1) return matches[0];
      }
    }
    return null;
  }

  function importNotesModal(render) {
    const d = DB.load();
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
        Une ligne par élève et par matière : <b>Matricule ; Classe ; Matière</b> puis une colonne par évaluation
        (<b>Interrogation 1, 2…, Devoir 1, 2…, Composition</b> — autant de colonnes que voulu).
        Notes sur 20, virgules décimales acceptées (12,5). Une cellule vide = note non modifiée.
        Le matricule est prioritaire ; à défaut, élève retrouvé par Nom + Prénom + Classe.
      </p>
      <div class="form-actions" style="margin-bottom:12px">
        <button class="btn secondary small" data-template>⬇️ Télécharger le modèle CSV</button>
      </div>
      <div class="form-grid">
        ${U.fieldHTML('Trimestre concerné *', `<select name="nterm">${d.settings.terms.map((t, i) => `<option value="${i + 1}">${U.esc(t)}</option>`).join('')}</select>`)}
        ${U.fieldHTML('Coefficient des nouvelles matières', `<input type="number" name="newcoef" min="1" max="10" value="1">`)}
      </div>
      <div style="margin-top:6px;font-size:13.5px">
        <label style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" name="createsubjects" checked> Créer automatiquement les matières manquantes
        </label>
      </div>
      <div class="field" style="margin-top:10px">
        <label>Fichier CSV *</label>
        <input type="file" name="csvfile" accept=".csv,.txt,text/csv">
      </div>
      <div id="notes-preview" style="margin-top:14px"></div>
    </div>`);

    box.querySelector('[data-template]').onclick = () => {
      const rows = [
        ['Matricule', 'Classe', 'Matière', 'Interrogation 1', 'Devoir 1', 'Devoir 2', 'Composition'],
        ['2024-0001', '6e A', 'Mathématiques', '6,5', '12,5', '14', '15,25'],
        ['2024-0001', '6e A', 'Français', '5', '10', '11,5', '12'],
        ['2024-0002', '6e A', 'Mathématiques', '4', '8', '9,5', '13']
      ];
      const csv = '\uFEFF' + rows.map((r) => r.map(U.csvEscape).join(';')).join('\r\n');
      U.downloadFile('modele-import-notes.csv', csv, 'text/csv;charset=utf-8');
      U.toast('Modèle CSV téléchargé', 'success');
    };

    box.querySelector('input[name=csvfile]').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const term = Number(box.querySelector('[name=nterm]').value);
        const opts = {
          createSubjects: box.querySelector('[name=createsubjects]').checked,
          newCoef: Number(box.querySelector('[name=newcoef]').value) || 1
        };
        showNotesPreview(box, reader.result, term, opts, render);
      };
      reader.readAsText(file, 'UTF-8');
    });

    U.openModal('Importer des notes (CSV)', box);
  }

  function showNotesPreview(box, text, term, opts, render) {
    const d = DB.load();
    const parsed = U.parseCSV(text);
    if (!parsed.rows.length) {
      box.querySelector('#notes-preview').innerHTML = `<div class="empty">Fichier vide ou illisible.</div>`;
      return;
    }

    const subjectMap = {};
    d.subjects.forEach((s) => { subjectMap[U.normKey(s.name)] = s; });
    const newSubjects = [];
    const toWrite = [];
    const errors = [];
    const newEvals = [];
    let noStudent = 0;

    const evalCols = parsed.headers
      .map((h) => NOTE_HEADERS.find((nh) => nh.keys.includes(h)))
      .filter(Boolean);

    const evalFor = (subject, col) => {
      const label = col.kind === 'composition' ? 'Composition' : col.label;
      if (col.kind === 'composition') return { id: 'composition', label: 'Composition' };
      let ev = (d.evals || []).find((e) =>
        e.subjectId === subject.id && Number(e.term) === Number(term) && U.normKey(e.label) === U.normKey(label));
      if (!ev) {
        ev = { id: DB.uid('ev'), subjectId: subject.id, term: Number(term), kind: col.kind, label };
        d.evals.push(ev);
        newEvals.push(ev);
      }
      return ev;
    };

    parsed.rows.forEach((row, i) => {
      const line = i + 2;
      const st = findStudentForImport(d, row);
      if (!st) { noStudent += 1; errors.push(`Ligne ${line} : élève introuvable (matricule ou Nom+Prénom+Classe).`); return; }

      const subjName = U.pickField(row, ['matiere', 'matières', 'matieres', 'subject', 'discipline']);
      if (!subjName) { errors.push(`Ligne ${line} : colonne Matière vide.`); return; }
      const key = U.normKey(subjName);
      let subject = subjectMap[key];
      if (!subject) {
        if (!opts.createSubjects) { errors.push(`Ligne ${line} : matière « ${subjName} » introuvable — activez la création automatique.`); return; }
        subject = { id: DB.uid('s'), name: subjName.trim(), coefficient: opts.newCoef };
        newSubjects.push(subject);
        subjectMap[key] = subject;
      }

      let wrote = false;
      evalCols.forEach((col) => {
        const raw = row[col.keys[0]];
        const parsedVal = parseNoteVal(raw);
        if (parsedVal.skip) return;
        if (parsedVal.invalid) { errors.push(`Ligne ${line} : note invalide « ${raw} » (${U.esc(subjName)}, ${col.label}) — ignorée.`); return; }
        const ev = evalFor(subject, col);
        toWrite.push({ studentId: st.id, subjectId: subject.id, term, type: ev.id, label: ev.label, value: parsedVal.value, line });
        wrote = true;
      });
      if (!wrote) errors.push(`Ligne ${line} : aucune note renseignée pour ${U.esc(st.lastName)} (${U.esc(subjName)}) — ligne ignorée.`);
    });

    const preview = box.querySelector('#notes-preview');
    const sample = toWrite.slice(0, 8);
    preview.innerHTML = `
      <div class="grid-stats">
        <div class="stat"><div class="ico green">📝</div><div><div class="val">${toWrite.length}</div><div class="lbl">Notes à enregistrer</div></div></div>
        <div class="stat"><div class="ico gold">📚</div><div><div class="val">${newSubjects.length}</div><div class="lbl">Matières à créer</div></div></div>
        <div class="stat"><div class="ico gold">🧮</div><div><div class="val">${new Set(newEvals.map((e) => e.subjectId + '|' + e.label)).size}</div><div class="lbl">Interros/devoirs à créer</div></div></div>
        <div class="stat"><div class="ico red">⚠️</div><div><div class="val">${errors.length}</div><div class="lbl">Lignes en erreur</div></div></div>
      </div>
      ${newSubjects.length ? `<p style="font-size:13px;margin-bottom:8px"><b>Nouvelles matières :</b> ${U.esc([...new Set(newSubjects.map((s) => s.name))].join(', '))} (coef. ${opts.newCoef})</p>` : ''}
      ${newEvals.length ? `<p style="font-size:13px;margin-bottom:8px"><b>Nouvelles évaluations :</b> ${U.esc([...new Set(newEvals.map((e) => e.label))].join(', '))} — par matière et trimestre</p>` : ''}
      ${sample.length ? `
      <div class="table-wrap" style="box-shadow:none;margin-bottom:10px"><table>
        <thead><tr><th>Élève</th><th>Matière</th><th>Évaluation</th><th>Note /20</th></tr></thead>
        <tbody>${sample.map((r) => {
          const st = U.studentById(r.studentId);
          const sub = d.subjects.concat(newSubjects).find((s) => s.id === r.subjectId);
          return `<tr><td><b>${U.esc(U.studentName(st))}</b></td><td>${U.esc(sub ? sub.name : '—')}</td>
            <td><span class="badge muted">${U.esc(r.label || r.type)}</span></td><td style="font-weight:700">${r.value}</td></tr>`;
        }).join('')}</tbody>
      </table></div>` : ''}
      ${errors.length ? `<div class="card" style="background:var(--danger-light);border:none;padding:12px;margin-bottom:10px">
        <b style="color:var(--danger)">${errors.length} problème(s) :</b>
        <ul style="font-size:12.5px;margin:6px 0 0 18px;color:var(--danger)">${errors.slice(0, 8).map((e) => `<li>${U.esc(e)}</li>`).join('')}${errors.length > 8 ? `<li>… et ${errors.length - 8} autres</li>` : ''}</ul>
      </div>` : ''}
      <div class="form-actions">
        <button class="btn" data-apply ${toWrite.length ? '' : 'disabled'}>✅ Importer ${toWrite.length} note(s)</button>
        <button class="btn secondary" data-cancel2>Annuler</button>
      </div>`;

    preview.querySelector('[data-cancel2]').onclick = U.closeModal;
    preview.querySelector('[data-apply]').onclick = () => {
      if (!d.evals) d.evals = [];
      if (newSubjects.length) d.subjects.push(...newSubjects);
      toWrite.forEach((r) => {
        const existing = d.grades.find((g) => g.studentId === r.studentId && g.subjectId === r.subjectId && Number(g.term) === Number(r.term) && g.type === r.type);
        if (existing) existing.value = r.value;
        else d.grades.push({ id: DB.uid('g'), studentId: r.studentId, subjectId: r.subjectId, term: r.term, type: r.type, value: r.value });
      });
      DB.save();
      U.closeModal();
      U.toast(`Import terminé : ${toWrite.length} note(s), ${newSubjects.length} matière(s), ${new Set(newEvals.map((e) => e.subjectId + '|' + e.label)).size} évaluation(s) créée(s)`, 'success');
      U.audit('Import', `Import CSV notes : ${toWrite.length} note(s) enregistrée(s)`);
      render();
    };
  }

  function gradeEntry(view, render, classId, subjectId, term) {
    const d = DB.load();
    const students = U.studentsOfClass(classId);
    const sub = U.subjectById(subjectId);
    const evals = U.evalsFor(subjectId, term);
    const counted = U.countedTypes(subjectId, term);
    const backFn = () => render();
    const college = U.classCycle(classId) === 'college';
    const compoLabel = college
      ? 'Note de trimestre (composition) — calculée à part : moyenne = (note de classe + trimestre) / 2'
      : 'Composition (toujours comptée, coef. 2)';

    view.innerHTML = `
      <div class="page-head no-print">
        <h2>Saisie des notes</h2>
        <div class="actions"><button class="btn secondary" data-back>← Retour</button></div>
      </div>
      <div class="card">
        <h3>${U.esc(sub.name)} — ${U.esc((U.classById(classId) || {}).name)} — ${U.esc(d.settings.terms[term - 1] || 'Trimestre ' + term)}</h3>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;margin-bottom:12px;background:var(--bg-soft, #f6f7f5);border:1px solid var(--border);border-radius:12px;font-size:13px">
          <b>Évaluations :</b>
          <button class="btn secondary small" id="btn-add-interro">➕ Interrogation</button>
          <button class="btn secondary small" id="btn-add-devoir">➕ Devoir</button>
          <span style="color:var(--muted)">— en nombre illimité, cochées ci-dessous si elles comptent dans la note de classe</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:10px 14px;margin-bottom:12px;border:1px solid var(--border);border-radius:12px;font-size:13px">
          <b>Note de classe calculée sur :</b>
          ${evals.map((ev) =>
            `<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" data-counted="${ev.id}" ${counted.includes(ev.id) ? 'checked' : ''}> ${U.esc(ev.label)}</label>`).join('')}
          <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" checked disabled> ${compoLabel}</label>
        </div>
        ${students.length ? `
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Élève</th>
            ${evals.map((ev) => `<th>${U.esc(ev.label)} /20
              <span class="no-print" style="white-space:nowrap;font-size:11px">
                <a href="#" data-rename="${ev.id}" title="Renommer" style="text-decoration:none">✏️</a>
                <a href="#" data-remove="${ev.id}" title="Supprimer l'évaluation et ses notes" style="text-decoration:none">❌</a>
                ${counted.includes(ev.id) ? '<span style="color:var(--ok, #0a7d4f)" title="Comptée dans la note de classe">✓</span>' : ''}
              </span></th>`).join('')}
            <th>Composition /20 <span style="color:var(--ok, #0a7d4f)">✓</span></th><th>Moyenne</th></tr></thead>
          <tbody>
            ${students.map((s) => {
              const cells = evals.concat([{ id: 'composition' }]).map((ev) => {
                const g = d.grades.find((x) => x.studentId === s.id && x.subjectId === subjectId && Number(x.term) === Number(term) && x.type === ev.id);
                return `<td><input type="number" min="0" max="20" step="0.25" style="width:72px;padding:6px 8px;border:1px solid var(--border);border-radius:8px"
                  data-student="${s.id}" data-type="${ev.id}" value="${g ? g.value : ''}"></td>`;
              }).join('');
              const avg = U.subjectAverage(s.id, subjectId, term);
              return `<tr><td><b>${U.esc(U.studentName(s))}</b></td>${cells}<td>${avg !== null ? avg.toFixed(2) : '—'}</td></tr>`;
            }).join('')}
          </tbody>
        </table></div>` : `<div class="empty">Aucun élève dans cette classe.</div>`}
        <div class="form-actions">
          <button class="btn" id="btn-save-grades">💾 Enregistrer les notes</button>
        </div>
      </div>`;

    view.querySelector('[data-back]').onclick = backFn;
    view.querySelector('#btn-add-interro').onclick = () => { U.addEval(subjectId, term, 'interro'); gradeEntry(view, render, classId, subjectId, term); };
    view.querySelector('#btn-add-devoir').onclick = () => { U.addEval(subjectId, term, 'devoir'); gradeEntry(view, render, classId, subjectId, term); };

    view.querySelectorAll('[data-rename]').forEach((a) => {
      a.onclick = (e) => {
        e.preventDefault();
        const ev = (d.evals || []).find((x) => x.id === a.dataset.rename);
        const name = prompt('Nouveau nom de l\'évaluation :', ev ? ev.label : '');
        if (name !== null) { U.renameEval(a.dataset.rename, name); gradeEntry(view, render, classId, subjectId, term); }
      };
    });
    view.querySelectorAll('[data-remove]').forEach((a) => {
      a.onclick = (e) => {
        e.preventDefault();
        const ev = (d.evals || []).find((x) => x.id === a.dataset.remove);
        U.confirmDialog(`Supprimer « ${ev ? ev.label : 'cette évaluation'} » et toutes les notes saisies pour elle ?`, () => {
          U.removeEval(a.dataset.remove);
          gradeEntry(view, render, classId, subjectId, term);
        });
      };
    });
    view.querySelector('#btn-save-grades').onclick = () => {
      const db = DB.load();
      view.querySelectorAll('input[data-student]').forEach((inp) => {
        const sid = inp.dataset.student;
        const type = inp.dataset.type;
        const val = inp.value.trim();
        const existing = db.grades.find(
          (g) => g.studentId === sid && g.subjectId === subjectId && Number(g.term) === Number(term) && g.type === type
        );
        if (val === '') {
          if (existing) db.grades = db.grades.filter((g) => g !== existing);
          return;
        }
        const num = Math.max(0, Math.min(20, Number(val)));
        if (existing) existing.value = num;
        else db.grades.push({ id: DB.uid('g'), studentId: sid, subjectId, term: Number(term), type, value: num });
      });
      U.setCountedTypes(subjectId, term,
        [...view.querySelectorAll('input[data-counted]:checked')].map((c) => c.dataset.counted));
      DB.save();
      U.toast('Notes enregistrées', 'success');
      U.audit('Modification', `Notes saisies — ${(U.classById(classId) || {}).name || 'classe'} / ${(U.subjectById(subjectId) || {}).name || 'matière'}`);
      render();
    };
  }

  function bulletin(studentId, term, backFn) {
    const d = DB.load();
    const rep = U.termReport(studentId, term);
    const cls = U.classById(rep.student.classId);
    const ranking = U.classRanking(cls.id, term);
    const rankIdx = ranking.findIndex((r) => r.student.id === studentId);
    const rank = rankIdx >= 0 ? `${rankIdx + 1}${rankIdx === 0 ? 'er' : 'e'}/${ranking.length}` : '—';
    const men = U.mention(rep.moyenne);
    const conduct = U.conductFor(studentId, term);
    const period = U.termPeriod(term);
    const college = U.classCycle(cls.id) === 'college';
    const att = U.attendanceInPeriod(studentId, period.start, period.end);
    const absCount = att.filter((a) => a.status === 'absent').length;
    const absJust = att.filter((a) => a.status === 'absent' && a.justified).length;
    const retCount = att.filter((a) => a.status === 'retard').length;

    const view = document.getElementById('view');
    view.innerHTML = `
      <div class="page-head no-print">
        <h2>Bulletin — ${U.esc(U.studentName(rep.student))}</h2>
        <div class="actions">
          <button class="btn secondary" data-back>← Retour</button>
          <button class="btn" data-print>🖨️ Imprimer</button>
        </div>
      </div>
      <div class="card bulletin">
        <div class="bulletin-head${U.logoHTML() ? ' with-logo' : ''}">${U.logoHTML()}<div>
          <div class="school">${U.esc(d.settings.schoolName)}</div>
          <div class="meta">${U.esc(d.settings.motto)} — ${U.esc(d.settings.address)} — Tél : ${U.esc(d.settings.phone)}</div>
          <div class="meta">Année scolaire ${U.esc(d.settings.year)}</div>
        </div>
        <h4>Bulletin du ${U.esc(d.settings.terms[term - 1] || 'Trimestre ' + term)}</h4>
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Matière</th><th>Coef.</th>
            ${college ? '<th>Note classe /20</th><th>Note trimestre /20</th>' : ''}
            <th>Moyenne /20</th><th>Points</th></tr></thead>
          <tbody>
            ${rep.rows.map((r) => `<tr>
              <td>${U.esc(r.subject.name)}</td>
              <td>${r.subject.coefficient}</td>
              ${college ? `<td>${r.classAvg !== null && r.classAvg !== undefined ? r.classAvg.toFixed(2) : '—'}</td>
                <td>${r.termAvg !== null && r.termAvg !== undefined ? r.termAvg.toFixed(2) : '—'}</td>` : ''}
              <td>${r.avg !== null ? r.avg.toFixed(2) : '—'}</td>
              <td>${r.points !== null ? r.points.toFixed(2) : '—'}</td>
            </tr>`).join('')}
            <tr><td colspan="${college ? 5 : 3}" style="text-align:right"><b>Totaux</b></td><td><b>${rep.totalPoints.toFixed(2)}</b></td></tr>
          </tbody>
        </table></div>
        <div class="moyenne-box">
          <div class="m-item"><div class="v">${rep.moyenne !== null ? rep.moyenne.toFixed(2) : '—'}</div><div class="l">Moyenne /20</div></div>
          <div class="m-item"><div class="v">${rep.totalCoef}</div><div class="l">Total coefficients</div></div>
          <div class="m-item"><div class="v">${rank}</div><div class="l">Rang</div></div>
          <div class="m-item"><div class="v" style="font-size:15px;padding-top:4px"><span class="badge ${men.cls}">${men.label}</span></div><div class="l">Mention</div></div>
          <div class="m-item"><div class="v">${conduct ? conduct.value + '/10' : '—'}</div><div class="l">Conduite</div></div>
          <div class="m-item"><div class="v">${absCount}</div><div class="l">Absences</div></div>
          <div class="m-item"><div class="v">${retCount}</div><div class="l">Retards</div></div>
        </div>
        ${(absJust > 0 || (conduct && conduct.remark)) ? `
        <p style="font-size:12px;color:var(--muted);margin:6px 0">
          ${absJust > 0 ? `Dont ${absJust} absence(s) justifiée(s). ` : ''}
          ${conduct && conduct.remark ? `Observation : ${U.esc(conduct.remark)}` : ''}
        </p>` : ''}
        <p style="font-size:12px;color:var(--muted);text-align:center">Fait à ${U.esc(d.settings.address)}, le ${U.fmtDate(U.todayISO())} — Le Directeur</p>
      </div>`;

    view.querySelector('[data-back]').onclick = backFn;
    view.querySelector('[data-print]').onclick = () => window.print();
  }

  /* Calendrier des compositions et trimestres (ex. 6e année) :
     dates créées, fixées et modifiables par le professeur et la direction. */
  function compoCalendarCard(d, render) {
    const items = (d.compoCalendar || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    return `
      <div class="card">
        <h3>📅 Calendrier des compositions & trimestres</h3>
        <p style="font-size:13px;color:var(--muted);margin-bottom:10px">
          Fixez les dates des compositions et des trimestres (utile pour la 6ᵉ année notamment).
          Créables et modifiables à tout moment par le professeur et la direction.
        </p>
        <div class="form-actions" style="margin-bottom:12px">
          <button class="btn" id="btn-add-compo">➕ Fixer une date</button>
        </div>
        ${items.length ? `
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Date</th><th>Évaluation</th><th>Trimestre</th><th>Classes</th><th></th></tr></thead>
          <tbody>
            ${items.map((it) => `<tr>
              <td><b>${U.fmtDate(it.date)}</b></td>
              <td>${U.esc(it.label)}</td>
              <td><span class="badge muted">${U.esc(d.settings.terms[it.term - 1] || 'Trimestre ' + it.term)}</span></td>
              <td>${it.classIds && it.classIds.length
                ? U.esc(it.classIds.map((id) => (U.classById(id) || {}).name).filter(Boolean).join(', '))
                : 'Toutes les classes'}</td>
              <td style="white-space:nowrap">
                <button class="btn secondary small" data-compo-edit="${it.id}">✏️</button>
                <button class="btn danger small" data-compo-del="${it.id}">🗑️</button>
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="empty">Aucune date fixée. Cliquez sur « ➕ Fixer une date » pour commencer.</div>`}
      </div>`;
  }

  function bindCompoCalendar(view, render) {
    const addBtn = view.querySelector('#btn-add-compo');
    if (!addBtn) return;
    addBtn.onclick = () => compoForm(null, render);
    view.querySelectorAll('[data-compo-edit]').forEach((b) => {
      b.onclick = () => compoForm(b.dataset.compoEdit, render);
    });
    view.querySelectorAll('[data-compo-del]').forEach((b) => {
      b.onclick = () => {
        const d = DB.load();
        const it = (d.compoCalendar || []).find((x) => x.id === b.dataset.compoDel);
        U.confirmDialog(`Supprimer la date « ${it ? it.label : ''} » du calendrier ?`, () => {
          d.compoCalendar = (d.compoCalendar || []).filter((x) => x.id !== b.dataset.compoDel);
          DB.save();
          U.toast('Date supprimée', 'success');
          render();
        });
      };
    });
  }

  function compoForm(id, render) {
    const d = DB.load();
    const it = id ? (d.compoCalendar || []).find((x) => x.id === id) : null;
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Évaluation *', `<input name="label" required placeholder="Composition 1, Examen de trimestre…" value="${U.esc(it && it.label)}">`)}
          ${U.fieldHTML('Date *', `<input name="date" type="date" required value="${it ? it.date : ''}">`)}
          ${U.fieldHTML('Trimestre *', `<select name="term">${d.settings.terms.map((t, i) => `<option value="${i + 1}" ${it && it.term === i + 1 ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select>`)}
        </div>
        <div class="field"><label>Classes concernées (rien = toutes)</label>
          <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:13.5px">
            ${d.classes.map((c) => `<label style="display:flex;align-items:center;gap:6px;cursor:pointer">
              <input type="checkbox" name="cls" value="${c.id}" ${it && (it.classIds || []).includes(c.id) ? 'checked' : ''}> ${U.esc(c.name)}</label>`).join('') || '<span style="color:var(--muted)">Aucune classe</span>'}
          </div>
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">${it ? 'Enregistrer' : 'Fixer la date'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      const entry = {
        id: it ? it.id : DB.uid('cal'),
        label: data.label.trim(),
        date: data.date,
        term: Number(data.term),
        classIds: [...box.querySelectorAll('input[name=cls]:checked')].map((c) => c.value)
      };
      if (!d.compoCalendar) d.compoCalendar = [];
      if (it) Object.assign(it, entry);
      else d.compoCalendar.push(entry);
      DB.save();
      U.closeModal();
      U.toast(it ? 'Date modifiée' : 'Date fixée', 'success');
      render();
    });
    U.openModal(it ? 'Modifier la date' : 'Fixer une date', box);
  }

  Views.grades = function (view) {
    const d = DB.load();

    function render() {
      view.innerHTML = `
        <div class="page-head">
          <h2>Notes & Bulletins</h2>
          <div class="actions">
            <button class="btn secondary" id="btn-import-notes">⬆️ Importer des notes</button>
          </div>
        </div>
        <div class="card">
          <h3>Saisie des notes</h3>
          <div class="form-grid">
            ${U.fieldHTML('Classe', `<select name="gclass">${U.selectOptions(U.allowedClasses(), 'id', (c) => c.name)}</select>`)}
            ${U.fieldHTML('Matière', `<select name="gsubject">${U.selectOptions(d.subjects, 'id', (s) => s.name)}</select>`)}
            ${U.fieldHTML('Trimestre', `<select name="gterm">${d.settings.terms.map((t, i) => `<option value="${i + 1}">${U.esc(t)}</option>`).join('')}</select>`)}
          </div>
          <div class="form-actions"><button class="btn" id="btn-open-entry">✏️ Saisir les notes</button></div>
        </div>
        <div class="card">
          <h3>Consulter un bulletin</h3>
          <div class="form-grid">
            ${U.fieldHTML('Classe', `<select name="bclass">${U.selectOptions(U.allowedClasses(), 'id', (c) => c.name)}</select>`)}
            ${U.fieldHTML('Trimestre', `<select name="bterm">${d.settings.terms.map((t, i) => `<option value="${i + 1}">${U.esc(t)}</option>`).join('')}</select>`)}
          </div>
          <div id="bulletin-students" style="margin-top:12px"></div>
        </div>
        <div class="card">
          <h3>Note de conduite (sur 10)</h3>
          <div class="form-grid">
            ${U.fieldHTML('Classe', `<select name="cclass">${U.selectOptions(U.allowedClasses(), 'id', (c) => c.name)}</select>`)}
            ${U.fieldHTML('Trimestre', `<select name="cterm">${d.settings.terms.map((t, i) => `<option value="${i + 1}">${U.esc(t)}</option>`).join('')}</select>`)}
          </div>
          <div id="conduct-list" style="margin-top:12px"></div>
        </div>
        ${compoCalendarCard(d, render)}`;

      const bs = view.querySelector('[name=bclass]');
      const bt = view.querySelector('[name=bterm]');

      function refreshStudentList() {
        const students = U.studentsOfClass(bs.value);
        const box = view.querySelector('#bulletin-students');
        box.innerHTML = students.length ? `
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Élève</th><th>Moyenne</th><th>Mention</th><th></th></tr></thead>
            <tbody>
              ${U.classRanking(bs.value, bt.value).map((r, i) => {
                const men = U.mention(r.report.moyenne);
                return `<tr>
                  <td><b>${i + 1}${i === 0 ? 'er' : 'e'}.</b> ${U.esc(U.studentName(r.student))}</td>
                  <td>${r.report.moyenne.toFixed(2)}/20</td>
                  <td><span class="badge ${men.cls}">${men.label}</span></td>
                  <td><button class="btn small" data-bulletin="${r.student.id}">🖨️ Bulletin</button></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>` : `<div class="empty">Aucun élève avec des notes dans cette classe.</div>`;

        box.querySelectorAll('[data-bulletin]').forEach((b) => {
          b.onclick = () => bulletin(b.dataset.bulletin, bt.value, render);
        });
      }

      bs.addEventListener('change', refreshStudentList);
      bt.addEventListener('change', refreshStudentList);
      refreshStudentList();

      const cc = view.querySelector('[name=cclass]');
      const ct = view.querySelector('[name=cterm]');

      function refreshConduct() {
        const students = U.studentsOfClass(cc.value);
        const box = view.querySelector('#conduct-list');
        const db = DB.load();
        box.innerHTML = students.length ? `
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Élève</th><th>Conduite /10</th><th>Remarque</th></tr></thead>
            <tbody>
              ${students.map((s) => {
                const c = U.conductFor(s.id, ct.value);
                return `<tr>
                  <td><b>${U.esc(U.studentName(s))}</b></td>
                  <td><input type="number" min="0" max="10" step="0.5" style="width:72px;padding:6px 8px;border:1px solid var(--border);border-radius:8px"
                    data-cstudent="${s.id}" value="${c ? c.value : ''}"></td>
                  <td><input type="text" style="width:100%;min-width:180px;padding:6px 8px;border:1px solid var(--border);border-radius:8px"
                    data-rstudent="${s.id}" placeholder="Remarque (optionnel)" value="${U.esc(c ? c.remark || '' : '')}"></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>` : `<div class="empty">Aucun élève dans cette classe.</div>`;
      }

      function saveConduct() {
        const db = DB.load();
        view.querySelectorAll('input[data-cstudent]').forEach((inp) => {
          const sid = inp.dataset.cstudent;
          const val = inp.value.trim();
          const remarkEl = view.querySelector(`input[data-rstudent="${sid}"]`);
          const remark = remarkEl ? remarkEl.value.trim() : '';
          const existing = U.conductFor(sid, ct.value);
          if (val === '') {
            if (existing) db.conduct = db.conduct.filter((c) => c !== existing);
            return;
          }
          const num = Math.max(0, Math.min(10, Number(val)));
          if (existing) { existing.value = num; existing.remark = remark; }
          else db.conduct.push({ id: DB.uid('cd'), studentId: sid, term: Number(ct.value), value: num, remark });
        });
        DB.save();
        U.toast('Conduite enregistrée', 'success');
        refreshConduct();
      }

      cc.addEventListener('change', refreshConduct);
      ct.addEventListener('change', refreshConduct);
      refreshConduct();

      const conductSaveBtn = U.el('<button class="btn">💾 Enregistrer la conduite</button>');
      conductSaveBtn.onclick = saveConduct;
      view.querySelector('#conduct-list').after(conductSaveBtn);

      view.querySelector('#btn-open-entry').onclick = () => {
        gradeEntry(
          view, render,
          view.querySelector('[name=gclass]').value,
          view.querySelector('[name=gsubject]').value,
          view.querySelector('[name=gterm]').value
        );
      };

      const impBtn = view.querySelector('#btn-import-notes');
      if (impBtn) impBtn.onclick = () => importNotesModal(render);

      bindCompoCalendar(view, render);
    }

    if (!d.classes.length || !d.subjects.length) {
      view.innerHTML = `<div class="card empty"><div class="ico">📝</div>
        <p>Créez d'abord des classes et des matières dans « Classes & Matières ».</p></div>`;
      return;
    }
    render();
  };
})();

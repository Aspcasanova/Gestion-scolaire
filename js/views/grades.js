/* Vue : Notes & Bulletins */
(function () {
  'use strict';

  window.Views = window.Views || {};

  function gradeEntry(view, render, classId, subjectId, term) {
    const d = DB.load();
    const students = U.studentsOfClass(classId);
    const sub = U.subjectById(subjectId);

    view.innerHTML = `
      <div class="page-head no-print">
        <h2>Saisie des notes</h2>
        <div class="actions"><button class="btn secondary" data-back>← Retour</button></div>
      </div>
      <div class="card">
        <h3>${U.esc(sub.name)} — ${U.esc((U.classById(classId) || {}).name)} — ${U.esc(d.settings.terms[term - 1] || 'Trimestre ' + term)}</h3>
        ${students.length ? `
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Élève</th>${U.NOTE_TYPES.map((t) => `<th>${t.label} /20</th>`).join('')}<th>Moyenne</th></tr></thead>
          <tbody>
            ${students.map((s) => {
              const cells = U.NOTE_TYPES.map((t) => {
                const g = d.grades.find((x) => x.studentId === s.id && x.subjectId === subjectId && Number(x.term) === Number(term) && x.type === t.key);
                return `<td><input type="number" min="0" max="20" step="0.25" style="width:72px;padding:6px 8px;border:1px solid var(--border);border-radius:8px"
                  data-student="${s.id}" data-type="${t.key}" value="${g ? g.value : ''}"></td>`;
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

    view.querySelector('[data-back]').onclick = () => render();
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
      DB.save();
      U.toast('Notes enregistrées', 'success');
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
        <div class="bulletin-head">
          <div class="school">${U.esc(d.settings.schoolName)}</div>
          <div class="meta">${U.esc(d.settings.motto)} — ${U.esc(d.settings.address)} — Tél : ${U.esc(d.settings.phone)}</div>
          <div class="meta">Année scolaire ${U.esc(d.settings.year)}</div>
        </div>
        <h4>Bulletin du ${U.esc(d.settings.terms[term - 1] || 'Trimestre ' + term)}</h4>
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Matière</th><th>Coef.</th><th>Moyenne /20</th><th>Points</th></tr></thead>
          <tbody>
            ${rep.rows.map((r) => `<tr>
              <td>${U.esc(r.subject.name)}</td>
              <td>${r.subject.coefficient}</td>
              <td>${r.avg !== null ? r.avg.toFixed(2) : '—'}</td>
              <td>${r.points !== null ? r.points.toFixed(2) : '—'}</td>
            </tr>`).join('')}
            <tr><td colspan="3" style="text-align:right"><b>Totaux</b></td><td><b>${rep.totalPoints.toFixed(2)}</b></td></tr>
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

  Views.grades = function (view) {
    const d = DB.load();

    function render() {
      view.innerHTML = `
        <div class="page-head"><h2>Notes & Bulletins</h2></div>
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
        </div>`;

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
    }

    if (!d.classes.length || !d.subjects.length) {
      view.innerHTML = `<div class="card empty"><div class="ico">📝</div>
        <p>Créez d'abord des classes et des matières dans « Classes & Matières ».</p></div>`;
      return;
    }
    render();
  };
})();

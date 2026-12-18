/* Vue : Présences (appel quotidien) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  Views.attendance = function (view) {
    const d = DB.load();

    function render() {
      const date = (view.querySelector('[name=date]') || {}).value || U.todayISO();
      const classId = (view.querySelector('[name=fclass]') || {}).value || (d.classes[0] || {}).id || '';
      const students = U.studentsOfClass(classId);
      const dayRecords = d.attendance.filter((a) => a.date === date && a.classId === classId);

      const counts = { present: 0, absent: 0, retard: 0 };
      students.forEach((s) => {
        const rec = dayRecords.find((a) => a.studentId === s.id);
        if (rec) counts[rec.status] = (counts[rec.status] || 0) + 1;
      });

      view.innerHTML = `
        <div class="page-head">
          <h2>Présences — Appel</h2>
          <div class="actions">
            <span class="badge ok">Présents : ${counts.present}</span>
            <span class="badge warn">Retards : ${counts.retard}</span>
            <span class="badge danger">Absents : ${counts.absent}</span>
          </div>
        </div>
        <div class="filters">
          <select name="fclass">${U.selectOptions(U.allowedClasses(), 'id', (c) => c.name, classId)}</select>
          <input type="date" name="date" value="${U.esc(date)}" max="${U.todayISO()}">
        </div>
        ${students.length ? `
        <div class="card">
          ${students.map((s) => {
            const rec = dayRecords.find((a) => a.studentId === s.id);
            const status = rec ? rec.status : null;
            const btn = (st, lbl) =>
              `<button class="${status === st ? 'on-' + st : ''}" data-status="${st}" data-student="${s.id}">${lbl}</button>`;
            return `<div class="appel-row">
              <span class="stud-cell"><span class="avatar">${U.esc(U.initials(s.firstName, s.lastName))}</span><b>${U.esc(U.studentName(s))}</b></span>
              <span class="seg">
                ${btn('present', 'Présent')}${btn('absent', 'Absent')}${btn('retard', 'Retard')}
              </span>
            </div>`;
          }).join('')}
          <div class="form-actions"><button class="btn" id="btn-save-att">💾 Enregistrer l'appel</button></div>
        </div>

        <div class="card">
          <h3>Historique des absences (30 derniers jours)</h3>
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Élève</th><th>Absences</th><th>Retards</th></tr></thead>
            <tbody>
              ${(() => {
                const since = new Date(); since.setDate(since.getDate() - 30);
                const iso = since.toISOString().slice(0, 10);
                const rows = students.map((s) => {
                  const recs = d.attendance.filter((a) => a.studentId === s.id && a.date >= iso);
                  return { s, abs: recs.filter((r) => r.status === 'absent').length, ret: recs.filter((r) => r.status === 'retard').length };
                }).filter((r) => r.abs + r.ret > 0)
                  .sort((a, b) => b.abs - a.abs);
                return rows.length ? rows.map((r) => `<tr>
                    <td><b>${U.esc(U.studentName(r.s))}</b></td>
                    <td><span class="badge ${r.abs >= 3 ? 'danger' : 'warn'}">${r.abs}</span></td>
                    <td>${r.ret}</td>
                  </tr>`).join('') : `<tr><td colspan="3" class="empty">Aucune absence signalée 🎉</td></tr>`;
              })()}
            </tbody>
          </table></div>
        </div>` : `<div class="card empty"><div class="ico">✅</div><p>Sélectionnez une classe avec des élèves.</p></div>`}`;

      const selClass = view.querySelector('[name=fclass]');
      const inpDate = view.querySelector('[name=date]');
      selClass.addEventListener('change', render);
      inpDate.addEventListener('change', render);

      view.querySelectorAll('.seg button').forEach((b) => {
        b.addEventListener('click', () => {
          const seg = b.closest('.seg');
          seg.querySelectorAll('button').forEach((x) => x.className = '');
          b.className = 'on-' + b.dataset.status;
        });
      });

      const saveBtn = view.querySelector('#btn-save-att');
      if (saveBtn) {
        saveBtn.onclick = () => {
          if (!U.guardWrite()) return;
          const db = DB.load();
          view.querySelectorAll('.seg button.on-present, .seg button.on-absent, .seg button.on-retard').forEach((b) => {
            const sid = b.dataset.student;
            const status = b.dataset.status;
            const existing = db.attendance.find((a) => a.date === date && a.studentId === sid);
            if (existing) existing.status = status;
            else db.attendance.push({ id: DB.uid('a'), date, classId, studentId: sid, status, justified: false });
          });
          DB.save();
          U.toast('Appel enregistré', 'success');
          render();
        };
      }
    }

    render();
  };
})();

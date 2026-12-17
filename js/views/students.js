/* Vue : Élèves (liste, recherche, fiche, ajout, modification) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  function studentForm(st, onDone) {
    const d = DB.load();
    const box = U.el(`<div>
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
        ${U.fieldHTML('Statut', `<select name="status">
            <option value="actif" ${!st || st.status === 'actif' ? 'selected' : ''}>Actif</option>
            <option value="radié" ${st && st.status === 'radié' ? 'selected' : ''}>Radié</option>
          </select>`)}
      </div>
      <div class="form-actions">
        <button class="btn" type="submit">${st ? 'Enregistrer' : 'Inscrire l\'élève'}</button>
        <button class="btn secondary" type="button" data-cancel>Annuler</button>
      </div>
    </div>`);

    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(box);
      const data = Object.fromEntries(fd.entries());
      const db = DB.load();
      if (st) {
        Object.assign(st, data);
        U.toast('Élève mis à jour', 'success');
      } else {
        db.students.push({ id: DB.uid('st'), enrolledAt: U.todayISO(), ...data });
        U.toast('Élève inscrit avec succès', 'success');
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
    const expected = U.expectedForStudent(st);
    const balance = expected - paid;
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
      <div class="moyenne-box">
        <div class="m-item"><div class="v">${U.fcfa(paid)}</div><div class="l">Payé</div></div>
        <div class="m-item"><div class="v" style="color:${balance > 0 ? 'var(--danger)' : 'var(--ok)'}">${U.fcfa(balance)}</div><div class="l">Reste à payer</div></div>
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
          <div class="actions"><button class="btn" id="btn-add">＋ Inscrire un élève</button></div>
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
              const balance = U.expectedForStudent(s) - U.paidForStudent(s.id);
              return `<tr data-id="${s.id}" style="cursor:pointer">
                <td><span class="stud-cell"><span class="avatar">${U.esc(U.initials(s.firstName, s.lastName))}</span><b>${U.esc(U.studentName(s))}</b></span></td>
                <td>${U.esc(s.matricule)}</td>
                <td>${U.esc((U.classById(s.classId) || {}).name || '—')}</td>
                <td>${U.esc(s.guardianName || '—')}</td>
                <td>${U.esc(s.phone || '—')}</td>
                <td>${balance > 0 ? `<span class="badge danger">${U.fcfa(balance)}</span>` : `<span class="badge ok">À jour</span>`}</td>
                <td><span class="badge ${s.status === 'actif' ? 'ok' : 'muted'}">${U.esc(s.status)}</span></td>
                <td><div class="actions-cell">
                  <button class="btn small secondary" data-edit="${s.id}">✏️</button>
                  <button class="btn small danger" data-del="${s.id}">🗑️</button>
                </div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">🧑‍🎓</div><p>Aucun élève trouvé.</p></div>`}`;

      view.querySelector('#btn-add').onclick = () => studentForm(null, render);
      view.querySelectorAll('tr[data-id]').forEach((tr) => {
        tr.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          showStudent(tr.dataset.id, render);
        });
      });
      view.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); studentForm(U.studentById(b.dataset.edit), render); };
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

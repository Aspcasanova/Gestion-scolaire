/* Vue : Classes & Matières */
(function () {
  'use strict';

  window.Views = window.Views || {};

  function classForm(c, onDone) {
    const d = DB.load();
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Nom de la classe *', `<input name="name" required placeholder="6e A" value="${U.esc(c && c.name)}">`)}
          ${U.fieldHTML('Niveau', `<select name="level">
              ${['Préscolaire', 'Primaire', 'Collège', 'Lycée'].map((l) =>
                `<option ${c && c.level === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>`)}
          ${U.fieldHTML('Frais mensuels (FCFA)', `<input name="fee" type="number" min="0" step="500" required value="${c ? c.fee : ''}">`)}
          ${U.fieldHTML('Enseignant principal', `<select name="mainTeacherId">
              <option value="">— Aucun —</option>
              ${U.selectOptions(d.teachers, 'id', (t) => `${t.lastName} ${t.firstName}`, c && c.mainTeacherId)}
            </select>`)}
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">${c ? 'Enregistrer' : 'Créer la classe'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!c && !U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.fee = Number(data.fee) || 0;
      const db = DB.load();
      if (c) { Object.assign(c, data); U.toast('Classe mise à jour', 'success'); U.audit('Modification', `Classe ${data.name} mise à jour`); }
      else { db.classes.push({ id: DB.uid('c'), ...data }); U.toast('Classe créée', 'success'); U.audit('Création', `Classe ${data.name} créée`); }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(c ? 'Modifier la classe' : 'Nouvelle classe', box);
  }

  function subjectForm(s, onDone) {
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Matière *', `<input name="name" required placeholder="Mathématiques" value="${U.esc(s && s.name)}">`)}
          ${U.fieldHTML('Coefficient', `<input name="coefficient" type="number" min="1" max="10" required value="${s ? s.coefficient : 1}">`)}
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">${s ? 'Enregistrer' : 'Ajouter'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!s && !U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.coefficient = Number(data.coefficient) || 1;
      const db = DB.load();
      if (s) { Object.assign(s, data); U.toast('Matière mise à jour', 'success'); U.audit('Modification', `Matière ${data.name} mise à jour`); }
      else { db.subjects.push({ id: DB.uid('s'), ...data }); U.toast('Matière ajoutée', 'success'); U.audit('Création', `Matière ${data.name} ajoutée`); }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(s ? 'Modifier la matière' : 'Nouvelle matière', box);
  }

  Views.classes = function (view) {
    const d = DB.load();

    function render() {
      view.innerHTML = `
        <div class="page-head">
          <h2>Classes (${d.classes.length})</h2>
          <div class="actions"><button class="btn" id="btn-add-class">＋ Créer une classe</button></div>
        </div>
        ${d.classes.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Classe</th><th>Niveau</th><th>Effectif</th><th>Frais mensuels</th><th>Prof. principal</th><th></th></tr></thead>
          <tbody>
            ${d.classes.map((c) => {
              const t = U.teacherById(c.mainTeacherId);
              return `<tr>
                <td><b>${U.esc(c.name)}</b></td>
                <td><span class="badge info">${U.esc(c.level)}</span></td>
                <td>${U.studentsOfClass(c.id).length} élèves</td>
                <td>${U.fcfa(c.fee)}</td>
                <td>${t ? U.esc(t.lastName + ' ' + t.firstName) : '—'}</td>
                <td><div class="actions-cell">
                  <button class="btn small secondary" data-edit="${c.id}">✏️</button>
                  <button class="btn small danger" data-del="${c.id}">🗑️</button>
                </div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">🏫</div><p>Aucune classe créée.</p></div>`}

        <div class="page-head" style="margin-top:26px">
          <h2>Matières (${d.subjects.length})</h2>
          <div class="actions"><button class="btn" id="btn-add-sub">＋ Ajouter une matière</button></div>
        </div>
        ${d.subjects.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Matière</th><th>Coefficient</th><th></th></tr></thead>
          <tbody>
            ${d.subjects.map((s) => `<tr>
              <td><b>${U.esc(s.name)}</b></td>
              <td><span class="badge muted">coef. ${s.coefficient}</span></td>
              <td><div class="actions-cell">
                <button class="btn small secondary" data-sedit="${s.id}">✏️</button>
                <button class="btn small danger" data-sdel="${s.id}">🗑️</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">📚</div><p>Aucune matière définie.</p></div>`}`;

      view.querySelector('#btn-add-class').onclick = () => classForm(null, render);
      view.querySelector('#btn-add-sub').onclick = () => subjectForm(null, render);
      view.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = () => classForm(d.classes.find((c) => c.id === b.dataset.edit), render);
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const c = d.classes.find((x) => x.id === b.dataset.del);
          const nb = U.studentsOfClass(c.id).length;
          U.confirmDialog(
            `Supprimer la classe ${c.name} ?` + (nb ? ` ${nb} élève(s) y sont inscrits et devront être réaffectés.` : ''),
            () => {
              const db = DB.load();
              db.classes = db.classes.filter((x) => x.id !== c.id);
              db.timetable = db.timetable.filter((s) => s.classId !== c.id);
              DB.save();
              U.toast('Classe supprimée', 'success');
              U.audit('Suppression', `Classe supprimée`);
              render();
            });
        };
      });
      view.querySelectorAll('[data-sedit]').forEach((b) => {
        b.onclick = () => subjectForm(d.subjects.find((s) => s.id === b.dataset.sedit), render);
      });
      view.querySelectorAll('[data-sdel]').forEach((b) => {
        b.onclick = () => {
          const s = d.subjects.find((x) => x.id === b.dataset.sdel);
          U.confirmDialog(`Supprimer la matière ${s.name} et toutes les notes associées ?`, () => {
            const db = DB.load();
            db.subjects = db.subjects.filter((x) => x.id !== s.id);
            db.grades = db.grades.filter((g) => g.subjectId !== s.id);
            db.timetable = db.timetable.filter((tt) => tt.subjectId !== s.id);
            DB.save();
            U.toast('Matière supprimée', 'success');
            U.audit('Suppression', `Matière supprimée`);
            render();
          });
        };
      });
    }

    render();
  };
})();

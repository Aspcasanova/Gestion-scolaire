/* Vue : Enseignants */
(function () {
  'use strict';

  window.Views = window.Views || {};

  function teacherForm(t, onDone) {
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Prénom *', `<input name="firstName" required value="${U.esc(t && t.firstName)}">`)}
          ${U.fieldHTML('Nom *', `<input name="lastName" required value="${U.esc(t && t.lastName)}">`)}
          ${U.fieldHTML('Spécialité', `<input name="specialty" placeholder="Mathématiques…" value="${U.esc(t && t.specialty)}">`)}
          ${U.fieldHTML('Téléphone', `<input name="phone" type="tel" placeholder="+223 …" value="${U.esc(t && t.phone)}">`)}
          ${U.fieldHTML('Email', `<input name="email" type="email" value="${U.esc(t && t.email)}">`)}
          ${U.fieldHTML('Salaire mensuel (FCFA)', `<input name="salary" type="number" min="0" step="1000" value="${t && t.salary ? t.salary : ''}">`)}
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">${t ? 'Enregistrer' : 'Ajouter'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);

    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!t && !U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      if (data.salary) data.salary = Number(data.salary);
      const db = DB.load();
      if (t) { Object.assign(t, data); U.toast('Enseignant mis à jour', 'success'); U.audit('Modification', `Enseignant ${data.lastName} ${data.firstName} mis à jour`); }
      else { db.teachers.push({ id: DB.uid('t'), ...data }); U.toast('Enseignant ajouté', 'success'); U.audit('Création', `Enseignant ${data.lastName} ${data.firstName} ajouté`); }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(t ? 'Modifier l\'enseignant' : 'Nouvel enseignant', box);
  }

  Views.teachers = function (view) {
    const d = DB.load();

    function render() {
      view.innerHTML = `
        <div class="page-head">
          <h2>Enseignants (${d.teachers.length})</h2>
          <div class="actions"><button class="btn" id="btn-add">＋ Ajouter un enseignant</button></div>
        </div>
        ${d.teachers.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Enseignant</th><th>Spécialité</th><th>Téléphone</th><th>Email</th><th>Salaire</th><th></th></tr></thead>
          <tbody>
            ${d.teachers.map((t) => `<tr>
              <td><span class="stud-cell"><span class="avatar">${U.esc(U.initials(t.firstName, t.lastName))}</span><b>${U.esc(t.lastName)} ${U.esc(t.firstName)}</b></span></td>
              <td>${U.esc(t.specialty || '—')}</td>
              <td>${U.esc(t.phone || '—')}</td>
              <td>${U.esc(t.email || '—')}</td>
              <td>${U.fcfa(t.salary)}</td>
              <td><div class="actions-cell">
                <button class="btn small secondary" data-edit="${t.id}">✏️</button>
                <button class="btn small danger" data-del="${t.id}">🗑️</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">👨‍🏫</div><p>Aucun enseignant enregistré.</p></div>`}`;

      view.querySelector('#btn-add').onclick = () => teacherForm(null, render);
      view.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = () => teacherForm(d.teachers.find((t) => t.id === b.dataset.edit), render);
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const t = d.teachers.find((x) => x.id === b.dataset.del);
          U.confirmDialog(`Supprimer ${t.lastName} ${t.firstName} ?`, () => {
            const db = DB.load();
            db.teachers = db.teachers.filter((x) => x.id !== t.id);
            db.timetable.forEach((s) => { if (s.teacherId === t.id) s.teacherId = null; });
            DB.save();
            U.toast('Enseignant supprimé', 'success');
            U.audit('Suppression', `Enseignant ${t.lastName} ${t.firstName} supprimé`);
            render();
          });
        };
      });
    }

    render();
  };
})();

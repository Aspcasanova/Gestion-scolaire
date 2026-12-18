/* Vue : Personnel non-enseignant (surveillants, comptable, gardiens…) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const POSITIONS = [
    'Surveillant général', 'Surveillant', 'Comptable', 'Secrétaire',
    'Gardien', 'Agent de sécurité', 'Bibliothécaire', 'Personnel de cantine',
    'Agent d\'entretien', 'Infirmier(ère)', 'A.P.S.', 'Autre'
  ];

  function staffForm(p, onDone) {
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Prénom *', `<input name="firstName" required value="${U.esc(p && p.firstName)}">`)}
          ${U.fieldHTML('Nom *', `<input name="lastName" required value="${U.esc(p && p.lastName)}">`)}
          ${U.fieldHTML('Fonction *', `<select name="position" required>
              ${POSITIONS.map((x) => `<option ${p && p.position === x ? 'selected' : ''}>${x}</option>`).join('')}
            </select>`)}
          ${U.fieldHTML('Téléphone', `<input name="phone" type="tel" placeholder="+223 …" value="${U.esc(p && p.phone)}">`)}
          ${U.fieldHTML('Date d\'embauche', `<input name="hiredAt" type="date" value="${U.esc(p && p.hiredAt)}">`)}
          ${U.fieldHTML('Salaire mensuel (FCFA)', `<input name="salary" type="number" min="0" step="1000" value="${p && p.salary ? p.salary : ''}">`)}
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">${p ? 'Enregistrer' : 'Ajouter'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!p && !U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      if (data.salary) data.salary = Number(data.salary);
      const db = DB.load();
      if (p) { Object.assign(p, data); U.toast('Membre du personnel mis à jour', 'success'); U.audit('Modification', `Personnel ${data.lastName || ''} ${data.firstName || ''} mis à jour`); }
      else { db.staff.push({ id: DB.uid('p'), ...data }); U.toast('Membre du personnel ajouté', 'success'); U.audit('Création', `Personnel ${data.lastName || ''} ${data.firstName || ''} ajouté`); }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(p ? 'Modifier le membre du personnel' : 'Nouveau membre du personnel', box);
  }

  Views.staff = function (view) {
    const d = DB.load();

    function render() {
      const payroll = d.staff.reduce((a, p) => a + (Number(p.salary) || 0), 0);

      view.innerHTML = `
        <div class="page-head">
          <h2>Personnel non-enseignant (${d.staff.length})</h2>
          <div class="actions"><button class="btn" id="btn-add">＋ Ajouter un membre</button></div>
        </div>

        <div class="grid-stats">
          <div class="stat"><div class="ico blue">🧑‍💼</div><div><div class="val">${d.staff.length}</div><div class="lbl">Membres du personnel</div></div></div>
          <div class="stat"><div class="ico green">💵</div><div><div class="val" style="font-size:15px">${U.fcfa(payroll)}</div><div class="lbl">Masse salariale mensuelle</div></div></div>
          <div class="stat"><div class="ico gold">📅</div><div><div class="val" style="font-size:15px">${U.fcfa(payroll * 12)}</div><div class="lbl">Coût annuel estimé</div></div></div>
        </div>

        ${d.staff.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Membre</th><th>Fonction</th><th>Téléphone</th><th>Embauché le</th><th>Salaire</th><th></th></tr></thead>
          <tbody>
            ${d.staff.map((p) => `<tr>
              <td><span class="stud-cell"><span class="avatar">${U.esc(U.initials(p.firstName, p.lastName))}</span><b>${U.esc(p.lastName)} ${U.esc(p.firstName)}</b></span></td>
              <td><span class="badge info">${U.esc(p.position)}</span></td>
              <td>${U.esc(p.phone || '—')}</td>
              <td>${U.fmtDate(p.hiredAt)}</td>
              <td>${U.fcfa(p.salary)}</td>
              <td><div class="actions-cell">
                <button class="btn small secondary" data-edit="${p.id}">✏️</button>
                <button class="btn small danger" data-del="${p.id}">🗑️</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">🧑‍💼</div><p>Aucun membre du personnel enregistré.</p></div>`}`;

      view.querySelector('#btn-add').onclick = () => staffForm(null, render);
      view.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = () => staffForm(d.staff.find((p) => p.id === b.dataset.edit), render);
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const p = d.staff.find((x) => x.id === b.dataset.del);
          U.confirmDialog(`Supprimer ${p.lastName} ${p.firstName} (${p.position}) ?`, () => {
            const db = DB.load();
            db.staff = db.staff.filter((x) => x.id !== p.id);
            DB.save();
            U.toast('Membre du personnel supprimé', 'success');
            U.audit('Suppression', `Membre du personnel ${p.lastName || ''} ${p.firstName || ''} supprimé`);
            render();
          });
        };
      });
    }

    render();
  };
})();

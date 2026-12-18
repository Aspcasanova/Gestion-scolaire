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


  /* ---------- Import CSV ---------- */
  function downloadTemplate() {
    const rows = [
      ['Prénom', 'Nom', 'Spécialité', 'Téléphone', 'Email', 'Salaire mensuel'],
      ['Amadou', 'Keïta', 'Mathématiques', '+223 76 12 34 56', 'amadou.keita@mail.ml', 90000],
      ['Fatoumata', 'Diallo', 'Français', '+223 66 23 45 67', '', 85000]
    ];
    const csv = rows.map((r) => r.map(U.csvEscape).join(';')).join('\n');
    U.downloadFile('modele-import-enseignants.csv', csv, 'text/csv;charset=utf-8');
    U.toast('Modèle CSV téléchargé', 'success');
  }

  function showPreview(box, text, render) {
    const d = DB.load();
    const parsed = U.parseCSV(text);
    if (!parsed.rows.length) {
      box.querySelector('#import-preview').innerHTML = `<div class="empty">Fichier vide ou illisible.</div>`;
      return;
    }
    const existingIndex = {};
    d.teachers.forEach((t) => { existingIndex[U.normKey(`${t.lastName}|${t.firstName}`)] = t; });

    const toCreate = [], toUpdate = [], errors = [];
    parsed.rows.forEach((row, i) => {
      const line = i + 2;
      const firstName = U.pickField(row, ['prenom', 'prenoms', 'firstname']);
      const lastName = U.pickField(row, ['nom', 'nomfamille', 'lastname']);
      if (!firstName || !lastName) {
        errors.push(`Ligne ${line} : prénom ou nom manquant — ignorée.`);
        return;
      }
      const salary = Number(U.pickField(row, ['salaire', 'salairemensuel', 'salairemensuelfcfa'])) || 0;
      const record = {
        firstName, lastName,
        specialty: U.pickField(row, ['specialite', 'matiere', 'specialty']),
        phone: U.pickField(row, ['telephone', 'tel', 'phone']),
        email: U.pickField(row, ['email', 'mail']),
        salary
      };
      const key = U.normKey(`${lastName}|${firstName}`);
      const existing = existingIndex[key];
      if (existing) {
        ['specialty', 'phone', 'email', 'salary'].forEach((k) => { if (record[k]) existing[k] = record[k]; });
        toUpdate.push(existing);
      } else {
        const t = { id: DB.uid('t'), ...record };
        existingIndex[key] = t;
        toCreate.push(t);
      }
    });

    const sample = toCreate.slice(0, 8).concat(toUpdate.slice(0, 4));
    const preview = box.querySelector('#import-preview');
    preview.innerHTML = `
      <div class="grid-stats" style="margin-bottom:10px">
        <div class="stat"><div class="ico green">➕</div><div><div class="val">${toCreate.length}</div><div class="lbl">À ajouter</div></div></div>
        <div class="stat"><div class="ico blue">✏️</div><div><div class="val">${toUpdate.length}</div><div class="lbl">À mettre à jour</div></div></div>
        <div class="stat"><div class="ico red">⚠️</div><div><div class="val">${errors.length}</div><div class="lbl">Lignes en erreur</div></div></div>
      </div>
      ${sample.length ? `
      <div class="table-wrap" style="box-shadow:none;margin-bottom:10px"><table>
        <thead><tr><th>Enseignant</th><th>Spécialité</th><th>Téléphone</th><th>Salaire</th></tr></thead>
        <tbody>${sample.map((t) => `<tr>
          <td><b>${U.esc(t.lastName)} ${U.esc(t.firstName)}</b></td>
          <td>${U.esc(t.specialty || '—')}</td>
          <td>${U.esc(t.phone || '—')}</td>
          <td>${U.fcfa(t.salary)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
      ${errors.length ? `<div class="card" style="background:var(--danger-light);border:none;padding:12px;margin-bottom:10px">
        <b style="color:var(--danger)">${errors.length} ligne(s) en erreur :</b>
        <ul style="font-size:12.5px;margin:6px 0 0 18px;color:var(--danger)">${errors.slice(0, 8).map((e) => `<li>${U.esc(e)}</li>`).join('')}</ul>
      </div>` : ''}
      <div class="form-actions">
        <button class="btn" data-apply ${(toCreate.length + toUpdate.length) ? '' : 'disabled'}>✅ Importer ${toCreate.length + toUpdate.length} enseignant(s)</button>
        <button class="btn secondary" data-cancel2>Annuler</button>
      </div>`;

    preview.querySelector('[data-cancel2]').onclick = U.closeModal;
    preview.querySelector('[data-apply]').onclick = () => {
      const db = DB.load();
      toCreate.forEach((t) => db.teachers.push(t));
      DB.save();
      U.closeModal();
      U.toast(`Import terminé : ${toCreate.length} enseignant(s) ajouté(s), ${toUpdate.length} mis à jour`, 'success');
      U.audit('Import', `Import CSV enseignants : ${toCreate.length} ajouté(s), ${toUpdate.length} mis à jour`);
      render();
    };
  }

  function importModal(render) {
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
        Importez vos enseignants depuis un fichier CSV (Excel → « Enregistrer sous → CSV »).
        Colonnes reconnues : Prénom, Nom, Spécialité, Téléphone, Email, Salaire mensuel.
        Un enseignant déjà présent (même prénom + nom) est mis à jour au lieu d'être dupliqué.
      </p>
      <div class="form-actions" style="margin-bottom:12px">
        <button class="btn secondary small" data-template>⬇️ Télécharger le modèle CSV</button>
      </div>
      <div class="field">
        <label>Fichier CSV</label>
        <input type="file" name="csvfile" accept=".csv,.txt,text/csv">
      </div>
      <div class="field" style="margin-top:4px">
        <label>… ou collez directement vos lignes Excel (sélectionnez vos cellules → Ctrl+C → collez ici)</label>
        <textarea id="paste-area" rows="5" placeholder="Prénom	Nom	Spécialité	Téléphone	Salaire…" style="width:100%;font-family:monospace;font-size:12.5px"></textarea>
      </div>
      <div class="form-actions" style="margin-bottom:12px">
        <button class="btn secondary small" id="btn-paste-preview">👁️ Aperçu du contenu collé</button>
      </div>
      <div id="import-preview" style="margin-top:14px"></div>
    </div>`);

    box.querySelector('[data-template]').onclick = downloadTemplate;
    box.querySelector('#btn-paste-preview').onclick = () => {
      const text = box.querySelector('#paste-area').value;
      if (!text.trim()) { U.toast("Collez d'abord vos lignes dans la zone de texte", 'error'); return; }
      showPreview(box, text, render);
    };
    box.querySelector('input[name=csvfile]').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => showPreview(box, reader.result, render);
      reader.readAsText(file, 'UTF-8');
    });

    U.openModal('Importer des enseignants (CSV)', box);
  }

  Views.teachers = function (view) {
    const d = DB.load();

    function render() {
      view.innerHTML = `
        <div class="page-head">
          <h2>Enseignants (${d.teachers.length})</h2>
          <div class="actions">
            <button class="btn secondary" id="btn-import">⬆️ Importer (CSV)</button>
            <button class="btn" id="btn-add">＋ Ajouter un enseignant</button>
          </div>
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
      view.querySelector('#btn-import').onclick = () => importModal(render);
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

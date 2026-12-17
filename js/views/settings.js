/* Vue : Paramètres (école, année, utilisateurs, sauvegarde/restauration) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  Views.settings = function (view) {
    const d = DB.load();

    function render() {
      const db = DB.load();
      view.innerHTML = `
        <div class="page-head"><h2>Paramètres</h2></div>

        <div class="card">
          <h3>🏫 Établissement</h3>
          <form id="form-school">
            <div class="form-grid">
              ${U.fieldHTML('Nom de l\'école', `<input name="schoolName" required value="${U.esc(db.settings.schoolName)}">`)}
              ${U.fieldHTML('Devise', `<input name="motto" value="${U.esc(db.settings.motto)}">`)}
              ${U.fieldHTML('Adresse', `<input name="address" value="${U.esc(db.settings.address)}">`)}
              ${U.fieldHTML('Téléphone', `<input name="phone" value="${U.esc(db.settings.phone)}">`)}
              ${U.fieldHTML('Année scolaire', `<input name="year" required value="${U.esc(db.settings.year)}">`)}
              ${U.fieldHTML('Devise monétaire', `<input name="currency" value="${U.esc(db.settings.currency)}">`)}
            </div>
            <div class="form-actions"><button class="btn" type="submit">💾 Enregistrer</button></div>
          </form>
        </div>

        <div class="card">
          <h3>📅 Périodes des trimestres (pour les absences du bulletin)</h3>
          <form id="form-periods">
            <div class="form-grid">
              ${db.settings.terms.map((t, i) => {
                const p = (db.settings.termPeriods || [])[i] || { start: '', end: '' };
                return `${U.fieldHTML(U.esc(t) + ' — début', `<input name="p${i}start" type="date" value="${U.esc(p.start)}">`)}
                        ${U.fieldHTML(U.esc(t) + ' — fin', `<input name="p${i}end" type="date" value="${U.esc(p.end)}">`)}`;
              }).join('')}
            </div>
            <div class="form-actions"><button class="btn" type="submit">💾 Enregistrer les périodes</button></div>
          </form>
        </div>

        <div class="card">
          <h3>👤 Utilisateurs (${DB.users().length} sur la plateforme)</h3>
          <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px">
            Vous gérez les accès de vos établissements. Un directeur peut être rattaché à plusieurs écoles.
          </p>
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th>Établissements</th><th></th></tr></thead>
            <tbody>
              ${DB.users().filter((u) => {
                const me = App.currentUser();
                if (me.role === 'promoteur') return true;
                return (u.schoolIds || []).some((id) => (me.schoolIds || []).includes(id));
              }).map((u) => `<tr>
                <td><b>${U.esc(u.name)}</b></td>
                <td>@${U.esc(u.username)}</td>
                <td><span class="badge ${u.role === 'promoteur' ? 'warn' : u.role === 'directeur' ? 'info' : 'muted'}">${U.esc(App.ROLE_LABELS[u.role] || u.role)}</span></td>
                <td style="white-space:normal;max-width:260px">${(u.schoolIds || []).length
                  ? (u.schoolIds || []).map((id) => U.esc(App.schoolName(id))).join(', ')
                  : '<span class="badge warn">Toutes (plateforme)</span>'}</td>
                <td><div class="actions-cell">
                  ${u.role !== 'promoteur' ? `<button class="btn small secondary" data-uedit="${u.id}">✏️</button>
                  <button class="btn small danger" data-udel="${u.id}">🗑️</button>` : ''}
                </div></td>
              </tr>`).join('')}
            </tbody>
          </table></div>
          <div class="form-actions"><button class="btn" id="btn-add-user">＋ Ajouter un utilisateur</button></div>
        </div>

        <div class="card">
          <h3>💾 Données & sauvegarde</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
            Toutes les données sont stockées localement sur l'appareil (fonctionnement hors ligne).
            Exportez régulièrement une sauvegarde et conservez-la en lieu sûr.
          </p>
          <div class="form-actions">
            <button class="btn" id="btn-export">⬇️ Exporter la sauvegarde</button>
            <button class="btn secondary" id="btn-import">⬆️ Importer une sauvegarde</button>
            <button class="btn danger" id="btn-reset">♻️ Réinitialiser (données démo)</button>
          </div>
          <input type="file" id="file-import" accept="application/json" style="display:none">
        </div>

        <div class="card">
          <h3>📱 Application</h3>
          <p style="font-size:13px;color:var(--muted)">
            Gestion Scolaire PWA — fonctionne hors ligne, installable sur téléphone (Android/iOS) et ordinateur.
            Utilisez le menu « Installer » de votre navigateur ou la bannière proposée à l'ouverture.
          </p>
        </div>`;

      view.querySelector('#form-school').addEventListener('submit', (e) => {
        e.preventDefault();
        Object.assign(db.settings, Object.fromEntries(new FormData(e.target).entries()));
        DB.save();
        U.toast('Paramètres enregistrés', 'success');
        App.renderApp();
        App.navigate('parametres');
      });

      view.querySelector('#form-periods').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        db.settings.termPeriods = db.settings.terms.map((t, i) => ({
          start: fd.get(`p${i}start`) || '',
          end: fd.get(`p${i}end`) || ''
        }));
        DB.save();
        U.toast('Périodes enregistrées', 'success');
      });

      function userForm(u) {
        const me = App.currentUser();
        const mySchools = DB.allowedSchools(me);
        const roleOptions = me.role === 'promoteur'
          ? [['directeur', 'Directeur (peut gérer plusieurs écoles)'], ['comptable', 'Comptable / Secrétaire'], ['enseignant', 'Enseignant'], ['surveillant', 'Surveillant']]
          : [['comptable', 'Comptable / Secrétaire'], ['enseignant', 'Enseignant'], ['surveillant', 'Surveillant']];
        const teachers = DB.load().teachers;
        const box = U.el(`<div>
          <form>
            <div class="form-grid">
              ${U.fieldHTML('Nom complet *', `<input name="name" required value="${U.esc(u && u.name)}">`)}
              ${U.fieldHTML('Identifiant *', `<input name="username" required value="${U.esc(u && u.username)}">`)}
              ${U.fieldHTML('Mot de passe *', `<input name="pass" required value="${U.esc(u && u.pass)}">`)}
              ${U.fieldHTML('Rôle', `<select name="role">
                  ${roleOptions.map(([v, l]) => `<option value="${v}" ${u && u.role === v ? 'selected' : ''}>${l}</option>`).join('')}
                </select>`)}
              ${U.fieldHTML('Lier au profil enseignant (pour cloisonner ses classes)', `<select name="linkId">
                  <option value="">— Aucun —</option>
                  ${U.selectOptions(teachers, 'id', (t) => `${t.lastName} ${t.firstName}`, u && u.linkId)}
                </select>`)}
            </div>
            <div class="field" style="margin-top:12px">
              <label>Établissements autorisés</label>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${mySchools.map((s) => `<label style="display:flex;align-items:center;gap:8px;font-size:14px">
                  <input type="checkbox" name="school" value="${s.id}" ${u && (u.schoolIds || []).includes(s.id) ? 'checked' : ''}> 🏫 ${U.esc(App.schoolName(s.id))}
                </label>`).join('')}
              </div>
            </div>
            <div class="form-actions">
              <button class="btn" type="submit">Enregistrer</button>
              <button class="btn secondary" type="button" data-cancel>Annuler</button>
            </div>
          </form>
        </div>`);
        box.querySelector('[data-cancel]').onclick = U.closeModal;
        box.querySelector('form').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const data = Object.fromEntries(fd.entries());
          const schoolIds = fd.getAll('school');
          if (!schoolIds.length) { U.toast('Sélectionnez au moins un établissement', 'error'); return; }
          if (DB.users().some((x) => x.username === data.username && (!u || x.id !== u.id))) {
            U.toast('Cet identifiant existe déjà', 'error');
            return;
          }
          const record = { name: data.name, username: data.username, pass: data.pass, role: data.role, schoolIds, linkId: data.linkId || null };
          if (u) { Object.assign(u, record); U.toast('Utilisateur mis à jour', 'success'); }
          else { DB.createUser(record); U.toast('Utilisateur ajouté', 'success'); }
          DB.savePlatform();
          U.closeModal();
          render();
        });
        U.openModal(u ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur', box);
      }

      view.querySelector('#btn-add-user').onclick = () => userForm(null);
      view.querySelectorAll('[data-uedit]').forEach((b) => {
        b.onclick = () => userForm(DB.users().find((u) => u.id === b.dataset.uedit));
      });
      view.querySelectorAll('[data-udel]').forEach((b) => {
        b.onclick = () => {
          const u = DB.users().find((x) => x.id === b.dataset.udel);
          U.confirmDialog(`Supprimer l'utilisateur ${u.name} (@${u.username}) ?`, () => {
            DB.users().splice(DB.users().indexOf(u), 1);
            DB.savePlatform();
            U.toast('Utilisateur supprimé', 'success');
            render();
          });
        };
      });

      view.querySelector('#btn-export').onclick = () => {
        const blob = new Blob([JSON.stringify(DB.load(), null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sauvegarde-gestion-scolaire-${U.todayISO()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        U.toast('Sauvegarde exportée', 'success');
      };

      view.querySelector('#btn-import').onclick = () => view.querySelector('#file-import').click();
      view.querySelector('#file-import').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const data = JSON.parse(reader.result);
            if (!data || !Array.isArray(data.students) || !data.settings) throw new Error('format');
            DB.replace(data);
            U.toast('Sauvegarde importée', 'success');
            render();
          } catch (err) {
            U.toast('Fichier de sauvegarde invalide', 'error');
          }
        };
        reader.readAsText(file);
      });

      view.querySelector('#btn-reset').onclick = () => {
        U.confirmDialog(
          'Attention : toutes les données actuelles seront remplacées par le jeu de démonstration et vous serez déconnecté. Continuer ?',
          () => {
            DB.reset();
            location.hash = '';
            location.reload();
          });
      };
    }

    render();
  };
})();

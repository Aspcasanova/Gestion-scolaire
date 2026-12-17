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
          <h3>👤 Utilisateurs (${db.users.length})</h3>
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th></th></tr></thead>
            <tbody>
              ${db.users.map((u) => `<tr>
                <td><b>${U.esc(u.name)}</b></td>
                <td>${U.esc(u.username)}</td>
                <td><span class="badge ${u.role === 'admin' ? 'info' : 'muted'}">${U.esc(u.role)}</span></td>
                <td><div class="actions-cell">
                  <button class="btn small secondary" data-uedit="${u.id}">✏️</button>
                  ${db.users.length > 1 ? `<button class="btn small danger" data-udel="${u.id}">🗑️</button>` : ''}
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
        const box = U.el(`<div>
          <form>
            <div class="form-grid">
              ${U.fieldHTML('Nom complet *', `<input name="name" required value="${U.esc(u && u.name)}">`)}
              ${U.fieldHTML('Identifiant *', `<input name="username" required value="${U.esc(u && u.username)}">`)}
              ${U.fieldHTML('Mot de passe *', `<input name="pass" required value="${U.esc(u && u.pass)}">`)}
              ${U.fieldHTML('Rôle', `<select name="role">
                  <option value="admin" ${u && u.role === 'admin' ? 'selected' : ''}>Administrateur (accès complet)</option>
                  <option value="enseignant" ${u && u.role === 'enseignant' ? 'selected' : ''}>Enseignant (sans paiements ni paramètres)</option>
                </select>`)}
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
          const data = Object.fromEntries(new FormData(e.target).entries());
          const users = DB.load().users;
          if (users.some((x) => x.username === data.username && (!u || x.id !== u.id))) {
            U.toast('Cet identifiant existe déjà', 'error');
            return;
          }
          if (u) { Object.assign(u, data); U.toast('Utilisateur mis à jour', 'success'); }
          else { users.push({ id: DB.uid('u'), ...data }); U.toast('Utilisateur ajouté', 'success'); }
          DB.save();
          U.closeModal();
          render();
        });
        U.openModal(u ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur', box);
      }

      view.querySelector('#btn-add-user').onclick = () => userForm(null);
      view.querySelectorAll('[data-uedit]').forEach((b) => {
        b.onclick = () => userForm(db.users.find((u) => u.id === b.dataset.uedit));
      });
      view.querySelectorAll('[data-udel]').forEach((b) => {
        b.onclick = () => {
          const u = db.users.find((x) => x.id === b.dataset.udel);
          U.confirmDialog(`Supprimer l'utilisateur ${u.name} ?`, () => {
            db.users = db.users.filter((x) => x.id !== u.id);
            DB.save();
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
          'Attention : toutes les données actuelles seront remplacées par le jeu de démonstration. Continuer ?',
          () => {
            DB.reset();
            U.toast('Données réinitialisées', 'success');
            App.renderApp();
            App.navigate('parametres');
          });
      };
    }

    render();
  };
})();

/* Portail Promoteur : création d'écoles, premier accès directeur, vue consolidée. */
(function () {
  'use strict';

  window.Views = window.Views || {};

  function schoolStats(id) {
    const d = DB.loadSchool(id);
    const active = d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé');
    let expected = 0, paid = 0;
    active.forEach((st) => {
      const c = d.classes.find((x) => x.id === st.classId);
      expected += (c ? c.fee : 0) * 9;
      paid += d.payments.filter((p) => p.studentId === st.id).reduce((a, p) => a + (Number(p.amount) || 0), 0);
    });
    return {
      students: active.length,
      teachers: d.teachers.length + d.staff.length,
      classes: d.classes.length,
      revenue: d.payments.reduce((a, p) => a + (Number(p.amount) || 0), 0),
      salaries: d.salaries.reduce((a, s) => a + (Number(s.amount) || 0), 0),
      balance: d.payments.reduce((a, p) => a + (Number(p.amount) || 0), 0) - d.salaries.reduce((a, s) => a + (Number(s.amount) || 0), 0),
      expected, paid
    };
  }

  function createSchoolForm(onDone) {
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Nom de l\'établissement *', `<input name="name" required placeholder="Complexe Scolaire …">`)}
          ${U.fieldHTML('Devise', `<input name="motto" placeholder="Discipline — Travail — Réussite">`)}
          ${U.fieldHTML('Adresse', `<input name="address" placeholder="Bamako, Mali">`)}
          ${U.fieldHTML('Téléphone', `<input name="phone" placeholder="+223 …">`)}
          ${U.fieldHTML('Année scolaire', `<input name="year" value="${U.todayISO().slice(0, 4)}-${Number(U.todayISO().slice(0, 4)) + 1}">`)}
          ${U.fieldHTML('Couleur des cartes', `<input type="color" name="idCardPrimary" value="#0b7a3e" style="height:42px;padding:4px">`)}
        </div>
        <div class="field" style="margin-top:12px">
          <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;cursor:pointer">
            <input type="checkbox" name="mkAccess"> ➕ Créer immédiatement un accès professionnel (directeur) pour cette école
          </label>
          <div id="access-fields" style="display:none;margin-top:8px">
            <div class="form-grid">
              ${U.fieldHTML('Nom complet du directeur *', `<input name="accName" placeholder="M./Mme …">`)}
              ${U.fieldHTML('Identifiant *', `<input name="accUsername" autocomplete="off" placeholder="ex. diarra">`)}
              ${U.fieldHTML('Mot de passe *', `<input name="accPass" type="text" autocomplete="off" placeholder="Mot de passe professionnel">`)}
            </div>
            <p style="font-size:12px;color:var(--muted);margin:6px 0 0">
              Ce compte ne verra que cette école (interface dédiée). Pour qu'un même compte gère
              plusieurs écoles sur la même interface, utilisez plutôt « 👤 Créer un accès » en cochant plusieurs écoles.
            </p>
          </div>
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">🏫 Créer l'établissement</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('[name=mkAccess]').onchange = (e) => {
      box.querySelector('#access-fields').style.display = e.target.checked ? '' : 'none';
    };
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      if (data.mkAccess) {
        const accUser = String(data.accUsername || '').trim();
        if (!String(data.accName || '').trim() || !accUser || !String(data.accPass || '').trim()) {
          U.toast("Renseignez le nom, l'identifiant et le mot de passe du directeur", 'error');
          return;
        }
        if (DB.users().some((x) => x.username === accUser)) {
          U.toast('Cet identifiant existe déjà', 'error');
          return;
        }
      }
      const id = DB.createSchool(data);
      if (data.mkAccess) {
        const accUser = String(data.accUsername).trim();
        DB.createUser({
          name: String(data.accName).trim(), username: accUser,
          pass: String(data.accPass).trim(), role: 'directeur',
          schoolIds: [id], linkId: null
        });
        DB.savePlatform();
        U.toast(`Établissement « ${data.name} » créé + accès directeur @${accUser} (interface dédiée)`, 'success');
        U.audit('Création', `Accès directeur @${accUser} créé avec l'établissement ${data.name}`);
      } else {
        U.toast(`Établissement « ${data.name} » créé`, 'success');
      }
      U.closeModal();
      onDone(id);
    });
    U.openModal('Nouvel établissement', box);
  }

  function createAccessForm(onDone) {
    const schools = DB.schools();
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Nom complet *', `<input name="name" required placeholder="M./Mme …">`)}
          ${U.fieldHTML('Email Google (connexion en 1 clic)', `<input name="googleEmail" type="email" placeholder="nom@gmail.com">`)}
          ${U.fieldHTML('Identifiant (auto si email Google)', `<input name="username" autocomplete="off" placeholder="auto">`)}
          ${U.fieldHTML('Mot de passe (vide si email Google)', `<input name="pass" autocomplete="off">`)}
          ${U.fieldHTML('Rôle *', `<select name="role">
              <option value="directeur">Directeur (peut gérer plusieurs écoles)</option>
              <option value="comptable">Comptable / Secrétaire</option>
              <option value="enseignant">Enseignant</option>
              <option value="surveillant">Surveillant</option>
            </select>`)}
        </div>
        <div class="field" style="margin-top:12px">
          <label>Établissements autorisés (plusieurs choix possibles)</label>
          <p style="font-size:12px;color:var(--muted);margin:4px 0 6px">
            💡 <b>Une seule école cochée</b> = interface dédiée à cette école (compte professionnel).
            <b>Plusieurs écoles cochées</b> = toutes gérées sur la même interface, avec un sélecteur d'établissement en haut.
          </p>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${schools.map((s) => `<label style="display:flex;align-items:center;gap:8px;font-size:14px">
              <input type="checkbox" name="school" value="${s.id}"> 🏫 ${U.esc(App.schoolName(s.id))}
            </label>`).join('')}
          </div>
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">👤 Créer l'accès</button>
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
      const gEmail = String(data.googleEmail || '').trim().toLowerCase();
      const username = String(data.username || (gEmail ? gEmail.split('@')[0] : '')).trim();
      if (!username) { U.toast('Renseignez un identifiant ou un email Google', 'error'); return; }
      if (!gEmail && !data.pass) { U.toast('Renseignez un mot de passe ou un email Google', 'error'); return; }
      if (DB.users().some((u2) => u2.username === username)) {
        U.toast('Cet identifiant existe déjà', 'error');
        return;
      }
      if (gEmail && DB.users().some((u2) => String(u2.googleEmail || '').toLowerCase() === gEmail)) {
        U.toast('Cet email Google est déjà rattaché à un autre compte', 'error');
        return;
      }
      DB.createUser({ username, pass: data.pass || '', googleEmail: gEmail, name: data.name, role: data.role, schoolIds, linkId: null });
      U.audit('Création', `Accès créé pour ${data.name} (@${username})${gEmail ? ' — connexion Google' : ''}`);
      U.toast(`Accès créé : ${data.name} (@${username})${gEmail ? ' — connexion avec Google' : ''}`, 'success');
      U.closeModal();
      onDone();
    });
    U.openModal('Créer un accès', box);
  }

  Views.etablissements = function (view) {
    function render() {
      const schools = DB.schools();
      const totals = schools.reduce((acc, s) => {
        const st = schoolStats(s.id);
        acc.students += st.students;
        acc.revenue += st.revenue;
        acc.salaries += st.salaries;
        acc.balance += st.balance;
        return acc;
      }, { students: 0, revenue: 0, salaries: 0, balance: 0 });

      view.innerHTML = `
        <div class="page-head">
          <h2>Mes établissements</h2>
          <div class="actions">
            <a class="btn secondary" href="#/admin" title="Portail Super Admin (connexion Google)">🛡️ Super Admin</a>
            <button class="btn secondary" id="btn-cloud-all" title="Sauvegarder toutes les écoles dans le cloud (D1)">☁️ Tout sauvegarder</button>
            <button class="btn secondary" id="btn-access">👤 Créer un accès</button>
            <button class="btn gold" id="btn-school">🏫 Créer une école</button>
          </div>
        </div>

        <div class="grid-stats">
          <div class="stat"><div class="ico green">🌐</div><div><div class="val" data-count="${schools.length}">0</div><div class="lbl">Établissements</div></div></div>
          <div class="stat"><div class="ico blue">🧑‍🎓</div><div><div class="val" data-count="${totals.students}">0</div><div class="lbl">Élèves (groupe)</div></div></div>
          <div class="stat"><div class="ico gold">💰</div><div><div class="val" data-count="${totals.revenue}" data-suffix=" F">0</div><div class="lbl">Recettes globales</div></div></div>
          <div class="stat"><div class="ico green">🏦</div><div><div class="val" data-count="${totals.balance}" data-suffix=" F">0</div><div class="lbl">Solde consolidé</div></div></div>
        </div>

        ${schools.map((s) => {
          const st = schoolStats(s.id);
          const users = DB.users().filter((u) => (u.schoolIds || []).includes(s.id));
          return `<div class="card">
            <h3>🏫 ${U.esc(App.schoolName(s.id))}
              <span class="badge ${s.status === 'active' ? 'ok' : 'danger'}">${s.status === 'active' ? 'Actif' : 'Suspendu'}</span>
            </h3>
            <div class="moyenne-box">
              <div class="m-item"><div class="v">${st.students}</div><div class="l">Élèves</div></div>
              <div class="m-item"><div class="v">${st.classes}</div><div class="l">Classes</div></div>
              <div class="m-item"><div class="v">${st.teachers}</div><div class="l">Personnel</div></div>
              <div class="m-item"><div class="v" style="font-size:15px">${U.fcfa(st.revenue)}</div><div class="l">Recettes</div></div>
              <div class="m-item"><div class="v" style="font-size:15px;color:${st.balance >= 0 ? 'var(--ok)' : 'var(--danger)'}">${U.fcfa(st.balance)}</div><div class="l">Solde</div></div>
            </div>
            <div class="table-wrap" style="box-shadow:none;margin-bottom:10px"><table>
              <thead><tr><th>Comptes rattachés</th><th>Rôle</th><th>Identifiant</th></tr></thead>
              <tbody>
                ${users.length ? users.map((u) => `<tr>
                  <td>${U.esc(u.name)}</td>
                  <td><span class="badge info">${U.esc(App.ROLE_LABELS[u.role] || u.role)}</span></td>
                  <td>@${U.esc(u.username)}</td>
                </tr>`).join('') : '<tr><td colspan="3" class="empty">Aucun compte rattaché — créez le premier accès du directeur.</td></tr>'}
              </tbody>
            </table></div>
            <div class="form-actions">
              <button class="btn small" data-open="${s.id}">📂 Ouvrir cet établissement</button>
              <button class="btn small secondary" data-access="${s.id}">👤 Ajouter un accès</button>
              <button class="btn small secondary" data-folder="${s.id}" title="Créer le dossier structuré de l'école sur cette machine">📁 Dossier</button>
              <button class="btn small secondary" data-sync="${s.id}" title="Mettre à jour les fichiers du dossier">🔄 Sync</button>
              <button class="btn small secondary" data-cloud="${s.id}" title="Sauvegarder cette école dans le cloud (D1)">☁️ Cloud</button>
              <button class="btn small ${s.status === 'active' ? 'danger' : 'gold'}" data-toggle="${s.id}">
                ${s.status === 'active' ? '⏸️ Suspendre' : '▶️ Réactiver'}
              </button>
              <button class="btn small danger" data-revoke="${s.id}" title="Déconnecte immédiatement toutes les sessions de cet établissement">🚫 Révoquer les accès</button>
              ${schools.length > 1 ? `<button class="btn small danger" data-del="${s.id}">🗑️ Supprimer</button>` : ''}
            </div>
          </div>`;
        }).join('')}`;

      Charts.animateCounters(view);

      view.querySelector('#btn-school').onclick = () => createSchoolForm((id) => render());
      view.querySelector('#btn-access').onclick = () => createAccessForm(render);

      view.querySelectorAll('[data-open]').forEach((b) => {
        b.onclick = () => {
          DB.setActiveSchool(b.dataset.open);
          U.toast('Établissement ouvert : ' + App.schoolName(b.dataset.open), 'success');
          App.renderApp();
          App.navigate('dashboard');
        };
      });
      view.querySelectorAll('[data-access]').forEach((b) => {
        b.onclick = () => createAccessForm(render);
      });
      view.querySelector('#btn-cloud-all').onclick = () => {
        const btn = view.querySelector('#btn-cloud-all');
        btn.disabled = true;
        btn.textContent = '⏳ Envoi…';
        U.Cloud.backupAll().then((n) => {
          U.toast(`Groupe sauvegardé dans le cloud (${n} blocs)`, 'success');
          U.audit('Modification', 'Sauvegarde cloud de tout le groupe envoyée');
          btn.disabled = false;
          btn.textContent = '☁️ Tout sauvegarder';
        }).catch((e) => {
          U.toast('Cloud : ' + e.message, 'error');
          btn.disabled = false;
          btn.textContent = '☁️ Tout sauvegarder';
        });
      };
      view.querySelectorAll('[data-cloud]').forEach((b) => {
        b.onclick = () => {
          U.Cloud.backupSchool(b.dataset.cloud).then(() => {
            U.toast(`« ${App.schoolName(b.dataset.cloud)} » sauvegardée dans le cloud`, 'success');
            U.audit('Modification', `Sauvegarde cloud de « ${App.schoolName(b.dataset.cloud)} » envoyée`);
          }).catch((e) => U.toast('Cloud : ' + e.message, 'error'));
        };
      });
      view.querySelectorAll('[data-folder]').forEach((b) => {
        b.onclick = () => {
          U.SchoolFolder.open(b.dataset.folder).then((r) => {
            if (r && r.fallback) return;
            U.toast(`Dossier « ${r.name} » créé — ${r.files} fichiers écrits`, 'success');
            U.audit('Modification', `Dossier structuré créé pour « ${App.schoolName(b.dataset.folder)} »`);
          }).catch((e) => { if (e && e.name !== 'AbortError') U.toast('Dossier : ' + e.message, 'error'); });
        };
      });
      view.querySelectorAll('[data-sync]').forEach((b) => {
        b.onclick = () => {
          U.SchoolFolder.resync(b.dataset.sync).then((r) => {
            if (r && r.fallback) return;
            U.toast(`Dossier « ${r.name} » synchronisé (${r.files} fichiers)`, 'success');
          }).catch((e) => { if (e && e.name !== 'AbortError') U.toast('Synchronisation : ' + e.message, 'error'); });
        };
      });
      view.querySelectorAll('[data-toggle]').forEach((b) => {
        b.onclick = () => {
          const s = DB.schools().find((x) => x.id === b.dataset.toggle);
          const target = s.status === 'active' ? 'suspendue' : 'active';
          U.confirmDialog(
            target === 'suspendue'
              ? `Suspendre « ${App.schoolName(s.id)} » ? Les comptes rattachés ne pourront plus y accéder (données conservées).`
              : `Réactiver « ${App.schoolName(s.id)} » ?`,
            () => {
              DB.setSchoolStatus(s.id, target);
              DB.audit(target === 'active' ? 'Modification' : 'Sécurité', `Établissement « ${App.schoolName(s.id)} » ${target === 'active' ? 'réactivé' : 'suspendu'}`);
              U.toast('Établissement ' + (target === 'active' ? 'réactivé' : 'suspendu'), 'success');
              render();
            });
        };
      });
      view.querySelectorAll('[data-revoke]').forEach((b) => {
        b.onclick = () => {
          const s = DB.schools().find((x) => x.id === b.dataset.revoke);
          U.confirmDialog(
            `🚫 Révoquer tous les accès de « ${App.schoolName(s.id)} » ?\nToutes les sessions ouvertes seront déconnectées immédiatement ; chaque utilisateur devra se reconnecter. Les données sont conservées.`,
            () => {
              DB.revokeSchoolAccess(s.id);
              DB.audit('Sécurité', `Accès révoqués pour l'établissement « ${App.schoolName(s.id)} » — toutes sessions déconnectées`);
              U.toast('Accès révoqués : toutes les sessions de cet établissement sont déconnectées', 'success');
              render();
            });
        };
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const s = DB.schools().find((x) => x.id === b.dataset.del);
          U.confirmDialog(`⚠️ Supprimer définitivement « ${App.schoolName(s.id)} » et TOUTES ses données ? Action irréversible.`, () => {
            DB.deleteSchool(s.id);
            U.toast('Établissement supprimé', 'success');
            render();
          });
        };
      });
    }

    render();
  };
  /* Réutilisé par le Portail Super Admin (#/admin) */
  Views.etablissements._internal = { schoolStats, createSchoolForm, createAccessForm };
})();

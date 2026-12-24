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
          <div style="border-top:1px solid var(--border);margin-top:14px;padding-top:14px">
            <label style="font-weight:600;font-size:13.5px">🖼️ Logo de l'école (facultatif)</label>
            <p style="font-size:12px;color:var(--muted);margin:4px 0 8px">
              Affiché sur l'interface et sur tous les documents : bulletins, reçus de paiement, reçus et bulletins de paie, cartes scolaires.</p>
            <div style="display:flex;align-items:center;gap:12px">
              ${db.settings.logo ? `<img src="${db.settings.logo}" alt="Logo" style="height:56px;border-radius:10px;object-fit:contain">` : '<span style="font-size:26px">🏫</span>'}
              <button class="btn small secondary" id="btn-logo" type="button">${db.settings.logo ? '🔄 Changer le logo' : '🖼️ Choisir un logo'}</button>
              ${db.settings.logo ? '<button class="btn small danger" id="btn-logo-del" type="button">✕ Retirer</button>' : ''}
            </div>
          </div>
        </div>

        <div class="card">
          <h3>📲 Relance WhatsApp des parents</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:10px">
            Personnalisez le message envoyé aux tuteurs lors des relances d'impayés.
            Laissez vide pour utiliser le message par défaut de Kalanko.
          </p>
          <div style="font-size:12.5px;color:var(--muted);margin-bottom:8px">
            Variables disponibles (cliquez pour insérer) :
            ${['{ecole}', '{tuteur}', '{eleve}', '{classe}', '{due}', '{paye}', '{reste}', '{echeance}', '{retard}'].map((v) => `<button class="btn small secondary" type="button" data-tplvar="${v}" style="margin:2px">${v}</button>`).join('')}
          </div>
          <textarea id="tpl-reminder" rows="6" style="width:100%;font-family:inherit;font-size:13.5px;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg);color:var(--text)" placeholder="Ex : Bonjour {tuteur}, la scolarité de {eleve} (classe {classe}) présente un reste à payer de {reste}. Merci de régulariser. — {ecole}">${U.esc((db.settings || {}).reminderTemplate || '')}</textarea>
          <div class="form-actions">
            <button class="btn" id="btn-tpl-save" type="button">💾 Enregistrer le message</button>
            <button class="btn secondary" id="btn-tpl-reset" type="button">↺ Revenir au message par défaut</button>
          </div>
        </div>

        <div class="card">
          <h3>🔒 Sécurité</h3>
          <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px">
            Protégez les données de l'école sur cet appareil : fermeture automatique de la session,
            code PIN pour les actions sensibles (suppressions) et chiffrement des données locales.</p>
          <div class="form-grid">
            ${U.fieldHTML('Fermeture auto après inactivité (minutes, 0 = désactivé)',
              `<input id="sec-lock" type="number" min="0" max="240" value="${Sec.lockMinutes()}" style="max-width:160px">`)}
            <div class="field"><label>Code PIN actions sensibles</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                ${Sec.pinDefined()
                  ? `<span class="badge" style="background:#e7f5ee;color:#177245">PIN activé</span>
                     <button class="btn small secondary" id="btn-pin-change" type="button">🔄 Changer / retirer</button>`
                  : `<button class="btn small secondary" id="btn-pin-set" type="button">🔒 Définir un code PIN</button>`}
              </div>
            </div>
            <div class="field"><label>Chiffrement des données locales (fort)</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                ${Sec.encryptionEnabled()
                  ? `<span class="badge" style="background:#e7f5ee;color:#177245">Chiffré 🔐</span>
                     <button class="btn small secondary" id="btn-enc-off" type="button">Désactiver</button>`
                  : `<span class="badge" style="background:#f3f4f6;color:#555">Non chiffré</span>
                     <button class="btn small secondary" id="btn-enc-on" type="button">🔐 Activer</button>`}
              </div>
            </div>
          </div>
          <p style="font-size:12px;color:var(--muted);margin-top:10px">
            ⚠️ Code PIN ou phrase secrète oubliés : le PIN se réinitialise, mais sans la phrase secrète de chiffrement
            les données de cet appareil sont définitivement irrécupérables. Notez-la et conservez-la en lieu sûr.</p>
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
                <td>${u.photo ? `<img src="${u.photo}" alt="" class="avatar" style="margin-right:6px">` : ''}<b>${U.esc(u.name)}</b></td>
                <td>@${U.esc(u.username)} ${u.googleEmail ? '<span class="badge ok" title="Connexion Google">G</span>' : '<span class="badge warn" title="Aucun email Google : connexion impossible">sans Google</span>'}${u.googleEmail ? `<br><small style="color:var(--muted)">${U.esc(u.googleEmail)}</small>` : ''}</td>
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
          </div>
          <input type="file" id="file-import" accept="application/json" style="display:none">
        </div>

        <div class="card">
          <h3>☁️ Sauvegarde Cloud (Cloudflare D1)</h3>
          ${(() => {
            const cfg = U.Cloud.config();
            if (!cfg.key) return `
              <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
                Copie de secours de toutes vos données sur Cloudflare, récupérable sur n'importe quel appareil
                avec la clé de sauvegarde. Nécessite la configuration D1 côté Cloudflare (voir README, ~5 min, gratuit).
              </p>
              <div class="form-actions"><button class="btn" id="btn-cloud-key">🔑 Générer la clé de sauvegarde cloud</button></div>`;
            return `
              <p style="font-size:13px;color:var(--muted);margin-bottom:10px">
                Dernière sauvegarde : <b>${cfg.lastBackup ? U.esc(U.fmtDate(cfg.lastBackup.slice(0, 10))) + ' ' + cfg.lastBackup.slice(11, 16) : 'jamais'}</b>
                ${cfg.lastRestore ? ' · dernière restauration : ' + U.esc(U.fmtDate(cfg.lastRestore.slice(0, 10))) : ''}
                ${cfg.auto ? ' · sauvegarde automatique activée' : ''}
              </p>
              <div class="form-actions" style="align-items:center">
                <code style="background:var(--bg);padding:8px 12px;border-radius:8px;letter-spacing:1px">${U.esc(cfg.key)}</code>
                <button class="btn small secondary" id="btn-cloud-copy">📋 Copier la clé</button>
              </div>
              <div class="form-actions">
                <button class="btn" id="btn-cloud-up">⬆️ Sauvegarder maintenant</button>
                <button class="btn secondary" id="btn-cloud-down">⬇️ Restaurer depuis le cloud</button>
                <label style="display:flex;gap:6px;align-items:center;font-size:13px;cursor:pointer">
                  <input type="checkbox" id="cloud-auto" ${cfg.auto ? 'checked' : ''}> Sauvegarde automatique
                </label>
              </div>
              <p style="font-size:12.5px;color:var(--muted)">
                ⚠️ Conservez cette clé en lieu sûr : c'est la seule façon de retrouver les données depuis un autre appareil.
              </p>`;
          })()}
        </div>

        ${(function () {
          const me = App.currentUser();
          if (me.role !== 'promoteur' && me.role !== 'directeur') return '';
          const sub = DB.subscription();
          if (!sub) return '';
          const dateFr = new Date(sub.until).toLocaleDateString('fr-FR');
          const badges = {
            'essai': '<span class="badge info">Période d\'essai</span>',
            'essai-fin': `<span class="badge warn">Essai — ${sub.daysLeft} j restants</span>`,
            'actif': '<span class="badge ok">Abonnement actif</span>',
            'actif-fin': `<span class="badge warn">Expire dans ${sub.daysLeft} j</span>`,
            'expire': '<span class="badge danger">Expiré — saisie bloquée</span>'
          };
          const hist = (sub.payments || []).slice(0, 5).map((p) =>
            `<tr><td>${U.esc(U.fmtDate(new Date(p.at).toISOString().slice(0, 10)))}</td><td>${U.fcfa(p.amount || 0)}</td><td>${U.esc(p.method || '—')}</td><td>${U.esc(p.by || '—')}</td><td>${p.until ? U.esc(new Date(p.until).toLocaleDateString('fr-FR')) : '—'}</td></tr>`
          ).join('');
          return `<div class="card">
          <h3>📜 Abonnement &amp; contrat ${badges[sub.state] || ''}</h3>
          <p style="font-size:13px;color:var(--muted)">
            ${sub.state === 'expire'
              ? `Abonnement expiré. Vos données restent consultables, mais la saisie de nouveaux enregistrements est bloquée. Signez le contrat d'un an et procédez au paiement pour réactiver.`
              : sub.trial
                ? `Période d'essai gratuite de 2 mois, jusqu'au <b>${dateFr}</b>. Au-delà, signez le contrat annuel pour continuer la saisie.`
                : `Abonnement actif jusqu'au <b>${dateFr}</b>. Un rappel s'affichera 30 jours avant l'échéance.`}
          </p>
          <div class="form-actions">
            <button class="btn" id="btn-sub-contract">📜 ${sub.contract && sub.state !== 'expire' ? 'Voir / renouveler le contrat' : 'Signer le contrat & payer'}</button>
            <button class="btn secondary" id="btn-new-year">🎓 Nouvelle année scolaire (montée de classe)</button>
          </div>
          ${hist ? `<div class="table-wrap" style="box-shadow:none;margin-top:8px"><table>
            <thead><tr><th>Date</th><th>Montant</th><th>Mode</th><th>Signataire</th><th>Valable jusqu'au</th></tr></thead>
            <tbody>${hist}</tbody></table></div>` : ''}
        </div>`;
        })()}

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
        U.audit('Modification', 'Paramètres de l\'établissement mis à jour');
        App.renderApp();
        App.navigate('parametres');
      });

      view.querySelectorAll('[data-tplvar]').forEach((b) => {
        b.onclick = () => {
          const ta = view.querySelector('#tpl-reminder');
          const pos = ta.selectionStart || ta.value.length;
          ta.value = ta.value.slice(0, pos) + b.dataset.tplvar + ta.value.slice(ta.selectionEnd || pos);
          ta.focus();
          ta.selectionStart = ta.selectionEnd = pos + b.dataset.tplvar.length;
        };
      });
      view.querySelector('#btn-tpl-save').onclick = () => {
        const val = view.querySelector('#tpl-reminder').value.trim();
        db.settings.reminderTemplate = val;
        DB.save();
        U.toast(val ? 'Message de relance personnalisé enregistré' : 'Message par défaut de Kalanko restauré', 'success');
        U.audit('Modification', 'Message de relance WhatsApp mis à jour');
      };
      view.querySelector('#btn-tpl-reset').onclick = () => {
        view.querySelector('#tpl-reminder').value = '';
        db.settings.reminderTemplate = '';
        DB.save();
        U.toast('Message par défaut de Kalanko restauré', 'success');
      };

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

      const subBtn = view.querySelector('#btn-sub-contract');
      const logoBtn = view.querySelector('#btn-logo');
      if (logoBtn) logoBtn.onclick = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async () => {
          const file = input.files[0];
          if (!file) return;
          try {
            db.settings.logo = await U.imageDataUrl(file, 256);
            DB.save();
            U.toast('Logo enregistré — il apparaît sur l\'interface et les documents', 'success');
            U.audit('Modification', 'Logo de l\'école mis à jour');
            render();
          } catch (err) { U.toast(err.message, 'error'); }
        };
        input.click();
      };
      const logoDel = view.querySelector('#btn-logo-del');
      if (logoDel) logoDel.onclick = () => {
        U.confirmDialog('Retirer le logo de l\'école (documents et interface sans logo) ?', () => {
          delete db.settings.logo;
          DB.save();
          U.toast('Logo retiré', 'success');
          render();
        });
      };
      if (subBtn) subBtn.onclick = () => App.contractModal(DB.activeSchoolId());
      const newYearBtn = view.querySelector('#btn-new-year');
      if (newYearBtn) newYearBtn.onclick = () => { location.hash = '#/annee'; };

      /* ---- Sécurité ---- */
      const lockInput = view.querySelector('#sec-lock');
      if (lockInput) lockInput.addEventListener('change', () => {
        const m = Math.max(0, Math.min(240, parseInt(lockInput.value, 10) || 0));
        Sec.setLockMinutes(m);
        lockInput.value = m;
        U.toast(m > 0 ? `Session fermée automatiquement après ${m} min d'inactivité` : 'Fermeture automatique désactivée', 'success');
      });
      const pinSet = view.querySelector('#btn-pin-set');
      if (pinSet) pinSet.onclick = () => {
        const box = U.el(`<form>
          <div class="field"><label>Nouveau code PIN (4 chiffres minimum)</label><input name="p1" type="password" inputmode="numeric" required style="width:100%"></div>
          <div class="field"><label>Confirmer le code PIN</label><input name="p2" type="password" inputmode="numeric" required style="width:100%"></div>
          <div class="form-actions"><button class="btn" type="submit">Valider</button><button class="btn secondary" type="button" data-cancel>Annuler</button></div>
        </form>`);
        box.querySelector('[data-cancel]').onclick = U.closeModal;
        box.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(box);
          const p1 = String(fd.get('p1')), p2 = String(fd.get('p2'));
          if (p1.length < 4) { U.toast('Le PIN doit faire au moins 4 caractères', 'error'); return; }
          if (p1 !== p2) { U.toast('Les deux PIN ne correspondent pas', 'error'); return; }
          Sec.setPin(p1);
          U.closeModal();
          U.toast('Code PIN activé : il sera demandé pour les suppressions', 'success');
          render();
        });
        U.openModal('Définir un code PIN', box);
      };
      const pinChange = view.querySelector('#btn-pin-change');
      if (pinChange) pinChange.onclick = () => {
        const box = U.el(`<form>
          <div class="field"><label>Code PIN actuel</label><input name="old" type="password" required style="width:100%"></div>
          <div class="field"><label>Nouveau code PIN (vide = retirer le PIN)</label><input name="p1" type="password" inputmode="numeric" style="width:100%"></div>
          <div class="field"><label>Confirmer le nouveau PIN</label><input name="p2" type="password" inputmode="numeric" style="width:100%"></div>
          <div class="form-actions"><button class="btn" type="submit">Valider</button><button class="btn secondary" type="button" data-cancel>Annuler</button></div>
        </form>`);
        box.querySelector('[data-cancel]').onclick = U.closeModal;
        box.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(box);
          if (!Sec.verifyPin(String(fd.get('old')))) { U.toast('PIN actuel incorrect', 'error'); return; }
          const p1 = String(fd.get('p1')), p2 = String(fd.get('p2'));
          if (!p1) {
            Sec.clearPin();
            U.closeModal();
            U.toast('Code PIN retiré', 'success');
            render();
            return;
          }
          if (p1.length < 4) { U.toast('Le PIN doit faire au moins 4 caractères', 'error'); return; }
          if (p1 !== p2) { U.toast('Les deux PIN ne correspondent pas', 'error'); return; }
          Sec.setPin(p1);
          U.closeModal();
          U.toast('Code PIN mis à jour', 'success');
          render();
        });
        U.openModal('Changer le code PIN', box);
      };
      const encOn = view.querySelector('#btn-enc-on');
      if (encOn) encOn.onclick = () => {
        U.confirmDialog('🔐 Activer le chiffrement des données de cet appareil ?\n\nVous devrez créer une phrase secrète : notez-la précieusement, sans elle les données seront irrécupérables.', async () => {
          const box = U.el(`<form>
            <div class="field"><label>Phrase secrète (8 caractères minimum)</label><input name="p1" type="password" required style="width:100%"></div>
            <div class="field"><label>Confirmer la phrase secrète</label><input name="p2" type="password" required style="width:100%"></div>
            <div class="form-actions"><button class="btn" type="submit">🔐 Chiffrer</button><button class="btn secondary" type="button" data-cancel>Annuler</button></div>
          </form>`);
          box.querySelector('[data-cancel]').onclick = U.closeModal;
          box.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData(box);
            const p1 = String(fd.get('p1')), p2 = String(fd.get('p2'));
            if (p1.length < 8) { U.toast('La phrase doit faire au moins 8 caractères', 'error'); return; }
            if (p1 !== p2) { U.toast('Les deux phrases ne correspondent pas', 'error'); return; }
            try {
              await DB.security.enableStoreEncryption(p1);
              U.closeModal();
              U.toast('Données chiffrées ! La phrase secrète sera demandée à chaque nouvel onglet.', 'success');
              render();
            } catch (err) { U.toast(err.message, 'error'); }
          });
          U.openModal('Phrase secrète de chiffrement', box);
        });
      };
      const encOff = view.querySelector('#btn-enc-off');
      if (encOff) encOff.onclick = () => {
        U.confirmDialog('Désactiver le chiffrement ? Les données redeviendront lisibles sur cet appareil.', async () => {
          const box = U.el(`<form>
            <div class="field"><label>Phrase secrète actuelle</label><input name="p" type="password" required style="width:100%"></div>
            <div class="form-actions"><button class="btn danger" type="submit">Désactiver</button><button class="btn secondary" type="button" data-cancel>Annuler</button></div>
          </form>`);
          box.querySelector('[data-cancel]').onclick = U.closeModal;
          box.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await DB.security.disableStoreEncryption(String(new FormData(box).get('p')));
              U.closeModal();
              U.toast('Chiffrement désactivé', 'success');
              render();
            } catch (err) { U.toast(err.message, 'error'); }
          });
          U.openModal('Désactiver le chiffrement', box);
        });
      };

      function userForm(u) {
        const me = App.currentUser();
        const mySchools = DB.allowedSchools(me);
        const roleOptions = me.role === 'promoteur'
          ? [['directeur', 'Directeur (peut créer des comptes et gérer plusieurs écoles)'], ['comptable', 'Comptable / Secrétaire'], ['enseignant', 'Enseignant'], ['surveillant', 'Surveillant']]
          : [['directeur', 'Directeur (peut créer des comptes et gérer son école)'], ['comptable', 'Comptable / Secrétaire'], ['enseignant', 'Enseignant'], ['surveillant', 'Surveillant']];
        const teachers = DB.load().teachers;
        let photoData = u ? (u.photo || '') : '';
        const box = U.el(`<div>
          <form>
            <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
              <img id="user-photo-preview" src="${u && u.photo ? u.photo : ''}" alt="" style="height:52px;width:52px;border-radius:50%;object-fit:cover;border:1px solid var(--border);${u && u.photo ? '' : 'display:none'}">
              <span id="user-photo-empty" style="font-size:26px;${u && u.photo ? 'display:none' : ''}">👤</span>
              <button class="btn small secondary" type="button" id="btn-user-photo">${u && u.photo ? '🔄 Changer la photo' : '📷 Ajouter une photo (facultatif)'}</button>
              ${u && u.photo ? '<button class="btn small danger" type="button" id="btn-user-photo-del">✕</button>' : ''}
            </div>
            <div class="form-grid">
              ${U.fieldHTML('Nom complet *', `<input name="name" required value="${U.esc(u && u.name)}">`)}
              ${U.fieldHTML('Email Google (connexion) *', `<input name="googleEmail" type="email" required placeholder="nom@gmail.com" value="${U.esc(u && u.googleEmail || '')}">`)}
              ${U.fieldHTML('Numéro WhatsApp', `<input name="phone" type="tel" placeholder="ex. 76 00 00 00 ou 223 76 00 00 00" value="${U.esc(u && u.phone || '')}">`)}
              ${U.fieldHTML('Salaire mensuel (FCFA) — pour le rôle Directeur', `<input name="salary" type="number" min="0" step="5000" placeholder="ex. 250000" value="${u && u.salary ? u.salary : ''}">`)}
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
              <p style="font-size:12px;color:var(--muted);margin:4px 0 6px">
                💡 <b>Une seule école cochée</b> = interface dédiée à cette école (compte professionnel).
                <b>Plusieurs écoles cochées</b> = toutes gérées sur la même interface, avec un sélecteur d'établissement en haut.
              </p>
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
          if (!u && !U.guardWrite()) return;
          const fd = new FormData(e.target);
          const data = Object.fromEntries(fd.entries());
          const schoolIds = fd.getAll('school');
          if (!schoolIds.length) { U.toast('Sélectionnez au moins un établissement', 'error'); return; }
          const gEmail = String(data.googleEmail || '').trim().toLowerCase();
          if (!gEmail) { U.toast("L'email Google est obligatoire : la connexion se fait uniquement avec Google", 'error'); return; }
          let username = gEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'user';
          if (DB.users().some((x) => x.username === username && (!u || x.id !== u.id))) {
            username = username + Math.floor(Math.random() * 90 + 10);
          }
          if (DB.users().some((x) => String(x.googleEmail || '').toLowerCase() === gEmail && (!u || x.id !== u.id))) {
            U.toast('Cet email Google est déjà rattaché à un autre compte', 'error');
            return;
          }
          const record = {
            name: data.name, username,
            pass: u ? u.pass : '',
            googleEmail: gEmail,
            phone: (data.phone || '').trim(),
            salary: Number(data.salary) || 0,
            role: data.role, schoolIds, linkId: data.linkId || null,
            photo: photoData || undefined
          };
          if (!photoData) record.photo = null;
          if (u) { Object.assign(u, record); if (u.pass) delete u.setupCode; U.toast('Utilisateur mis à jour', 'success'); U.audit('Modification', `Utilisateur @${record.username} (${record.name}) mis à jour`); }
          else {
            DB.createUser(record);
            U.toast('Utilisateur ajouté — il se connecte avec son compte Google', 'success');
            U.audit('Création', `Utilisateur @${record.username} (${record.name}) créé — connexion Google (${gEmail})`);
          }
          DB.savePlatform();
          U.closeModal();
          render();
          if (!u) whatsappInvite(record);
        });
        const photoBtn = box.querySelector('#btn-user-photo');
        photoBtn.onclick = () => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = 'image/*';
          input.onchange = async () => {
            const file = input.files[0];
            if (!file) return;
            try {
              photoData = await U.imageDataUrl(file, 200);
              const prev = box.querySelector('#user-photo-preview');
              prev.src = photoData; prev.style.display = '';
              const empty = box.querySelector('#user-photo-empty');
              if (empty) empty.style.display = 'none';
              photoBtn.textContent = '🔄 Changer la photo';
              U.toast('Photo prête — enregistrée avec l\'utilisateur', 'success');
            } catch (err) { U.toast(err.message, 'error'); }
          };
          input.click();
        };
        const photoDel = box.querySelector('#btn-user-photo-del');
        if (photoDel) photoDel.onclick = () => {
          photoData = '';
          box.querySelector('#user-photo-preview').style.display = 'none';
          box.querySelector('#user-photo-empty').style.display = '';
          photoBtn.textContent = '📷 Ajouter une photo (facultatif)';
        };
        U.openModal(u ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur', box);
      }

      /* Invitation WhatsApp : l'utilisateur se connecte avec son compte Google autorisé */
      function whatsappInvite(record) {
        const roleLabels = { directeur: 'Directeur', comptable: 'Comptable', enseignant: 'Enseignant', surveillant: 'Surveillant', promoteur: 'Promoteur' };
        const appUrl = location.origin + location.pathname;
        const schoolName = record.schoolIds && record.schoolIds.length ? App.schoolName(record.schoolIds[0]) : '';
        const msg = `🎓 *Kalanko Écoles${schoolName ? ' — ' + schoolName : ''}*\n\n` +
          `Bonjour ${record.name}, votre compte *${roleLabels[record.role] || record.role}* a été créé.\n\n` +
          `📲 Ouvrez l'application : ${appUrl}\n` +
          `📧 Connectez-vous avec votre compte Google : *${record.googleEmail}*\n\n` +
          `Sur l'écran de connexion, cliquez sur « Se connecter avec Google » et choisissez ce compte.`;
        const digits = (record.phone || '').replace(/\D/g, '');
        const wa = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(msg);
        const box = U.el(`<div>
          <p style="font-size:13.5px;margin-bottom:10px">
            Compte créé <b>sans mot de passe</b> : la connexion se fait avec le compte Google indiqué.
            Envoyez l'invitation sur WhatsApp :
          </p>
          <div class="field"><label>Message d'invitation</label>
            <textarea readonly rows="9" id="wa-msg" style="width:100%;padding:10px;border:1px solid var(--border);border-radius:10px;font-size:13px;font-family:inherit">${U.esc(msg)}</textarea>
          </div>
          <div class="form-actions">
            ${digits ? `<a class="btn" href="${wa}" target="_blank" rel="noopener">📤 Envoyer sur WhatsApp</a>` : ''}
            <button class="btn secondary" type="button" data-copy>📋 Copier le message</button>
            <button class="btn secondary" type="button" data-cancel>Fermer</button>
          </div>
        </div>`);
        box.querySelector('[data-cancel]').onclick = U.closeModal;
        box.querySelector('[data-copy]').onclick = () => {
          const txt = box.querySelector('#wa-msg').value;
          if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => U.toast('Message copié', 'success'));
          else { box.querySelector('#wa-msg').select(); document.execCommand('copy'); U.toast('Message copié', 'success'); }
        };
        U.openModal('Invitation WhatsApp', box);
      }

      view.querySelector('#btn-add-user').onclick = () => userForm(null);
      view.querySelectorAll('[data-uedit]').forEach((b) => {
        b.onclick = () => userForm(DB.users().find((u) => u.id === b.dataset.uedit));
      });
      view.querySelectorAll('[data-udel]').forEach((b) => {
        b.onclick = () => {
          const u = DB.users().find((x) => x.id === b.dataset.udel);
          U.guardDanger(`Supprimer l'utilisateur ${u.name} (@${u.username}) ?`, () => {
            DB.users().splice(DB.users().indexOf(u), 1);
            DB.savePlatform();
            U.toast('Utilisateur supprimé', 'success');
            U.audit('Suppression', `Utilisateur @${u.username} (${u.name}) supprimé`);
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

      /* ---------- ☁️ Sauvegarde Cloud ---------- */
      view.querySelector('#btn-cloud-key') && (view.querySelector('#btn-cloud-key').onclick = () => {
        const cfg = U.Cloud.config();
        U.confirmDialog('Générer la clé de sauvegarde cloud ? Conservez-la précieusement : elle seule permet de retrouver vos données depuis un autre appareil.', () => {
          cfg.key = U.Cloud.generateKey();
          DB.savePlatform();
          U.audit('Modification', 'Clé de sauvegarde cloud générée');
          U.toast('Clé générée — copiez-la et conservez-la en lieu sûr', 'success');
          render();
        });
      });

      const cloudCopy = view.querySelector('#btn-cloud-copy');
      if (cloudCopy) cloudCopy.onclick = () => {
        const key = U.Cloud.config().key;
        if (navigator.clipboard) navigator.clipboard.writeText(key).then(() => U.toast('Clé copiée', 'success'));
        else U.toast('Copie impossible — notez la clé manuellement', 'error');
      };

      const cloudUp = view.querySelector('#btn-cloud-up');
      if (cloudUp) cloudUp.onclick = () => {
        cloudUp.disabled = true;
        cloudUp.textContent = '⏳ Envoi…';
        U.Cloud.backupAll().then((n) => {
          U.toast(`Sauvegarde cloud envoyée (${n} blocs : comptes + écoles)`, 'success');
          U.audit('Modification', 'Sauvegarde cloud envoyée');
          render();
        }).catch((e) => {
          U.toast('Cloud : ' + e.message, 'error');
          cloudUp.disabled = false;
          cloudUp.textContent = '⬆️ Sauvegarder maintenant';
        });
      };

      const cloudDown = view.querySelector('#btn-cloud-down');
      if (cloudDown) cloudDown.onclick = () => {
        const cfg = U.Cloud.config();
        const box = U.el(`<div>
          <p style="margin-bottom:12px;font-size:13.5px">
            ⚠️ La restauration <b>remplace toutes les données locales</b> (toutes les écoles, comptes et historiques)
            par la sauvegarde cloud correspondant à la clé. Action irréversible.
          </p>
          <div class="field"><label>Clé de sauvegarde</label>
            <input id="cloud-key-input" value="${U.esc(cfg.key)}" style="width:100%" placeholder="XXXXX-XXXXX-XXXXX-XXXXX">
          </div>
          <div class="form-actions">
            <button class="btn danger" data-go>⬇️ Restaurer</button>
            <button class="btn secondary" data-cancel>Annuler</button>
          </div></div>`);
        box.querySelector('[data-cancel]').onclick = U.closeModal;
        box.querySelector('[data-go]').onclick = () => {
          const key = box.querySelector('#cloud-key-input').value.trim();
          const btn = box.querySelector('[data-go]');
          btn.disabled = true;
          btn.textContent = '⏳ Récupération…';
          U.Cloud.restoreAll(key).then(() => {
            U.toast(`Restauration réussie (${key === cfg.key ? 'clé actuelle' : 'clé externe'}) — rechargement…`, 'success');
            setTimeout(() => location.reload(), 900);
          }).catch((e) => {
            btn.disabled = false;
            btn.textContent = '⬇️ Restaurer';
            U.toast('Cloud : ' + e.message, 'error');
          });
        };
        U.openModal('Restaurer depuis le cloud', box);
      };

      const cloudAuto = view.querySelector('#cloud-auto');
      if (cloudAuto) cloudAuto.onchange = () => {
        U.Cloud.config().auto = cloudAuto.checked;
        DB.savePlatform();
        U.toast(cloudAuto.checked ? 'Sauvegarde automatique activée' : 'Sauvegarde automatique désactivée', 'success');
      };
    }

    render();
  };
})();

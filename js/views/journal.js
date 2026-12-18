/* Vue : Historique — journal des sessions et modifications (directeur & promoteur) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const ACTION_ICONS = {
    'Connexion': '🔑',
    'Déconnexion': '🚪',
    'Session fermée': '🔒',
    'Création': '➕',
    'Modification': '✏️',
    'Suppression': '🗑️',
    'Import': '⬆️',
    'Export': '⬇️',
    'Paiement': '💰',
    'Salaire': '💵',
    'Sécurité': '🛡️'
  };

  Views.journal = function (view) {
    const me = App.currentUser();

    function render() {
      const logs = DB.auditLogs();
      const schoolFilter = (view.querySelector('[name=jschool]') || {}).value || '';
      const actionFilter = (view.querySelector('[name=jaction]') || {}).value || '';
      const q = ((view.querySelector('[name=jq]') || {}).value || '').toLowerCase();

      let rows = logs;
      if (me.role !== 'promoteur') {
        /* Cloisonnement strict : chaque école ne voit que l'historique de
           ses propres actions, jamais celui des autres écoles. */
        const myIds = (App.allowedSchools() || []).map((s) => s.id);
        rows = rows.filter((l) => l.schoolId && myIds.includes(l.schoolId));
      }
      if (schoolFilter) rows = rows.filter((l) => l.schoolId === schoolFilter);
      if (actionFilter) rows = rows.filter((l) => l.action === actionFilter);
      if (q) rows = rows.filter((l) =>
        (l.name + ' ' + l.username + ' ' + l.action + ' ' + l.details).toLowerCase().includes(q));

      const actions = [...new Set(logs.map((l) => l.action))];
      const schools = DB.schools();

      view.innerHTML = `
        <div class="page-head">
          <h2>Historique</h2>
          <span class="badge info">${logs.length} entrée(s) enregistrée(s)</span>
        </div>
        <p style="font-size:13px;color:var(--muted);margin-bottom:14px">
          Journal des connexions et des modifications — sessions, élèves, paiements, comptes,
          établissements. Visible par le directeur et le promoteur uniquement.
        </p>
        <div class="filters">
          <input type="search" name="jq" placeholder="🔍 Rechercher (nom, action, détail)…" value="${U.esc(q)}">
          <select name="jaction">
            <option value="">Toutes les actions</option>
            ${actions.map((a) => `<option value="${U.esc(a)}" ${a === actionFilter ? 'selected' : ''}>${ACTION_ICONS[a] || '•'} ${U.esc(a)}</option>`).join('')}
          </select>
          ${me.role === 'promoteur' ? `<select name="jschool">
            <option value="">Tous les établissements</option>
            ${U.selectOptions(schools, 'id', (s) => App.schoolName(s.id), schoolFilter)}
          </select>` : ''}
        </div>
        ${rows.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Date & heure</th><th>Utilisateur</th><th>Établissement</th><th>Action</th><th>Détails</th></tr></thead>
          <tbody>
            ${rows.slice(0, 200).map((l) => `<tr>
              <td style="white-space:nowrap">${new Date(l.at).toLocaleDateString('fr-FR')} ${new Date(l.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</td>
              <td><b>${U.esc(l.name)}</b> <span class="badge muted">@${U.esc(l.username)}</span></td>
              <td>${l.schoolId ? U.esc(App.schoolName(l.schoolId)) : '—'}</td>
              <td><span class="badge ${l.action === 'Suppression' || l.action === 'Session fermée' ? 'danger' : 'info'}">${ACTION_ICONS[l.action] || '•'} ${U.esc(l.action)}</span></td>
              <td style="font-size:13px">${U.esc(l.details)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
        ${rows.length > 200 ? `<p style="font-size:12.5px;color:var(--muted)">200 entrées affichées sur ${rows.length} — affinez la recherche.</p>` : ''}`
        : `<div class="card empty"><div class="ico">📜</div><p>Aucune entrée pour ce filtre.</p></div>`}`;

      view.querySelectorAll('.filters select, .filters input').forEach((f) => {
        f.addEventListener('input', render);
      });
    }

    render();
  };
})();

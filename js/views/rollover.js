/* Page #/annee : passage à la nouvelle année scolaire.
   Archivage cloud + résumé par élève, montée de classe, diplômés de fin de
   cycle, réinitialisation des données annuelles (notes, présences, paiements,
   conduite, évaluations). Réservé au promoteur et au directeur. */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const addYear = (iso) => {
    const y = Number(String(iso || '').slice(0, 4));
    return y ? String(y + 1) + String(iso).slice(4) : iso;
  };
  const nextYearLabel = (year) => {
    const y = Number(String(year || '').slice(0, 4));
    return y ? (y + 1) + '-' + String(y + 2) : '';
  };

  function buildMapping(d) {
    return d.classes.map((c, i) => ({
      from: c,
      to: d.classes[i + 1] ? d.classes[i + 1].id : '__diplome'
    }));
  }

  function counts(d, mapping) {
    return mapping.map((m) => ({
      name: m.from.name,
      students: d.students.filter((s) => s.classId === m.from.id && s.status !== 'radié' && s.status !== 'diplômé').length,
      toName: m.to === '__diplome' ? 'Diplômés (fin de cycle)' : (d.classes.find((c) => c.id === m.to) || {}).name || '—'
    }));
  }

  function execute(mapping, newYear) {
    const d = DB.load();
    const oldYear = d.settings.year;

    /* 1. Archivage cloud (silencieux : le bouton de sauvegarde manuelle existe) */
    try {
      const key = (DB.platform().cloud || {}).key;
      if (key && U.Cloud) U.Cloud.backupAll(key);
    } catch (e) { /* l'école sauvegardera manuellement */ }

    /* 2. Résumé financier par élève, puis montée de classe / diplômés */
    d.students.forEach((st) => {
      st.history = st.history || [];
      st.history.push({
        year: oldYear,
        class: (d.classes.find((c) => c.id === st.classId) || {}).name || '',
        paid: U.paidForStudent(st.id)
      });
      const m = mapping.find((x) => x.from.id === st.classId);
      if (!m) return;
      if (m.to === '__diplome') {
        if (st.status !== 'radié') st.status = 'diplômé';
      } else {
        st.classId = m.to;
      }
    });

    /* 3. Réinitialisation des données annuelles */
    d.payments = []; d.attendance = []; d.grades = []; d.conduct = []; d.evals = [];
    d.counters.student = 0;

    /* 4. Nouvelle année scolaire : libellé, périodes et échéanciers décalés d'un an */
    d.settings.year = newYear;
    d.settings.termPeriods = (d.settings.termPeriods || []).map((p) => ({
      start: addYear(p.start), end: addYear(p.end)
    }));
    d.classes.forEach((c) => {
      (c.schedule || []).forEach((t) => {
        t.dueDate = addYear(t.dueDate);
        if (t.fromDate) t.fromDate = addYear(t.fromDate);
      });
    });

    DB.save();
    U.audit('Modification', `Passage à la nouvelle année scolaire ${newYear} : montée de classe effectuée, données annuelles réinitialisées (archivage ${oldYear} conservé par élève et dans le cloud)`);
    return { oldYear, newYear, students: d.students.length };
  }

  Views.rollover = function (view) {
    const sess = DB.getSession();
    if (!sess || !['promoteur', 'directeur'].includes(sess.role)) {
      view.innerHTML = `<div class="card empty"><div class="ico">🔒</div><p>Page réservée au promoteur et au directeur.</p></div>`;
      return;
    }
    const d = DB.load();
    const newYearDefault = nextYearLabel(d.settings.year);
    let mapping = buildMapping(d);

    function render() {
      const rows = counts(DB.load(), mapping);
      view.innerHTML = `
        <div class="page-head"><h2>🎓 Nouvelle année scolaire</h2></div>
        <div class="card" style="margin-bottom:12px">
          <p><b>Année actuelle :</b> ${U.esc(d.settings.year)} &nbsp;→&nbsp; <b>Nouvelle année :</b> ${U.esc(newYearDefault)}</p>
          <p style="font-size:13.5px;color:var(--muted)">Cette opération fait monter chaque classe vers la suivante, diplôme les fin de cycle, archive les totaux payés de chaque élève dans sa fiche, puis réinitialise les données de l'année (notes, présences, paiements, conduite). Les classes, matières, enseignants, emplois du temps, salaires et décaissements sont conservés.</p>
          <div class="card" style="background:var(--danger-light);border:none;padding:12px;margin:8px 0">
            <b style="color:var(--danger)">⚠️ Avant de continuer :</b> téléchargez l'archive de l'année et vérifiez que la sauvegarde cloud est à jour. L'opération est irréversible.
          </div>
          <div class="form-actions">
            <button class="btn secondary" id="btn-export-year">⬇️ Télécharger l'archive de l'année (JSON)</button>
            <button class="btn secondary" id="btn-cloud-now">☁️ Sauvegarder dans le cloud maintenant</button>
          </div>
        </div>
        <div class="card">
          <h3>Montée des classes</h3>
          <div class="table-wrap"><table>
            <thead><tr><th>Classe actuelle</th><th>Élèves actifs</th><th>Destination</th></tr></thead>
            <tbody>
              ${mapping.map((m, i) => `
              <tr>
                <td><b>${U.esc(m.from.name)}</b></td>
                <td>${rows[i].students}</td>
                <td><select data-map="${m.from.id}" style="padding:4px 6px">
                  ${d.classes.map((c) => `<option value="${c.id}" ${m.to === c.id ? 'selected' : ''}>Vers ${U.esc(c.name)}</option>`).join('')}
                  <option value="__diplome" ${m.to === '__diplome' ? 'selected' : ''}>Diplômés (fin de cycle)</option>
                  <option value="__garder" ${m.to === '__garder' ? 'selected' : ''}>Rester dans la même classe (redoublement général)</option>
                </select></td>
              </tr>`).join('')}
            </tbody>
          </table></div>
          <div class="form-actions" style="margin-top:12px">
            <button class="btn danger" id="btn-rollover">🎓 Effectuer le passage à l'année ${U.esc(newYearDefault)}</button>
          </div>
        </div>`;

      view.querySelectorAll('[data-map]').forEach((sel) => {
        sel.onchange = () => {
          const m = mapping.find((x) => x.from.id === sel.dataset.map);
          if (m) m.to = sel.value;
        };
      });

      view.querySelector('#btn-export-year').onclick = () => {
        const data = DB.loadSchool(DB.activeSchoolId());
        U.downloadFile('archive-' + d.settings.year + '.json', JSON.stringify(data, null, 1), 'application/json');
        U.toast('Archive de l\'année téléchargée', 'success');
      };

      view.querySelector('#btn-cloud-now').onclick = () => {
        const key = (DB.platform().cloud || {}).key;
        if (!key) { U.toast('Générez d\'abord une clé de sauvegarde dans Paramètres', 'error'); return; }
        U.Cloud.backupAll(key).then(() => U.toast('Sauvegarde cloud effectuée', 'success'))
          .catch(() => U.toast('Échec de la sauvegarde cloud (connexion ?)', 'error'));
      };

      view.querySelector('#btn-rollover').onclick = () => {
        U.confirmDialog(`Passer à l'année ${newYearDefault} ? Les notes, présences et paiements de ${d.settings.year} seront réinitialisés (totaux archivés dans chaque fiche élève + cloud). Opération irréversible.`, () => {
          const r = execute(mapping, newYearDefault);
          U.toast(`Année ${r.newYear} activée : ${r.students} élèves transférés`, 'success');
          setTimeout(() => { location.hash = '#/dashboard'; if (window.App) App.refresh(); }, 1200);
        });
      };
    }

    render();
  };

  /* Crochet pour les tests automatisés */
  Views.rolloverRun = execute;
  Views.rolloverMapping = buildMapping;
})();

/* Vue : Tableau de bord */
(function () {
  'use strict';

  window.Views = window.Views || {};

  Views.dashboard = function (view) {
    const d = DB.load();
    const month = U.todayISO().slice(0, 7);
    const activeStudents = d.students.filter((s) => s.status !== 'radié');
    const monthRevenue = d.payments
      .filter((p) => U.monthKey(p.date) === month)
      .reduce((a, p) => a + (Number(p.amount) || 0), 0);

    let expected = 0, paid = 0;
    activeStudents.forEach((st) => {
      expected += U.expectedForStudent(st);
      paid += U.paidForStudent(st.id);
    });
    const unpaid = Math.max(0, expected - paid);
    const recovery = expected ? Math.round((paid / expected) * 100) : 0;

    const todayISO = U.todayISO();
    const todayAtt = d.attendance.filter((a) => a.date === todayISO);
    const absents = todayAtt.filter((a) => a.status === 'absent').length;

    const lastPayments = [...d.payments]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 6);

    view.innerHTML = `
      <div class="page-head">
        <h2>Tableau de bord</h2>
        <span class="badge info">Année ${U.esc(d.settings.year)}</span>
      </div>

      <div class="grid-stats">
        <div class="stat"><div class="ico green">🧑‍🎓</div><div><div class="val">${activeStudents.length}</div><div class="lbl">Élèves inscrits</div></div></div>
        <div class="stat"><div class="ico blue">👨‍🏫</div><div><div class="val">${d.teachers.length}</div><div class="lbl">Enseignants</div></div></div>
        <div class="stat"><div class="ico blue">🧑‍💼</div><div><div class="val">${(d.staff || []).length}</div><div class="lbl">Personnel</div></div></div>
        <div class="stat"><div class="ico gold">🏫</div><div><div class="val">${d.classes.length}</div><div class="lbl">Classes</div></div></div>
        <div class="stat"><div class="ico green">💰</div><div><div class="val" style="font-size:15px">${U.fcfa(monthRevenue)}</div><div class="lbl">Recettes du mois</div></div></div>
        <div class="stat"><div class="ico red">⚠️</div><div><div class="val" style="font-size:15px">${U.fcfa(unpaid)}</div><div class="lbl">Scolarité impayée</div></div></div>
        <div class="stat"><div class="ico blue">✅</div><div><div class="val">${absents}</div><div class="lbl">Absents aujourd'hui</div></div></div>
      </div>

      <div class="card">
        <h3>Progression du recouvrement (${recovery}%)</h3>
        <div style="background:var(--bg);border-radius:999px;height:14px;overflow:hidden">
          <div style="width:${Math.min(100, recovery)}%;height:100%;background:linear-gradient(90deg,var(--green),var(--gold));transition:width .4s"></div>
        </div>
        <p style="margin-top:8px;font-size:12.5px;color:var(--muted)">
          Encaissé ${U.fcfa(paid)} sur un attendu de ${U.fcfa(expected)} (9 mensualités × frais de classe + inscription non inclus).
        </p>
      </div>

      <div class="card">
        <h3>🏦 Trésorerie</h3>
        <div class="moyenne-box">
          <div class="m-item"><div class="v" style="font-size:16px">${U.fcfa(U.receiptsTotal())}</div><div class="l">Recettes totales (scolarité)</div></div>
          <div class="m-item"><div class="v" style="font-size:16px;color:var(--danger)">${U.fcfa(U.salariesTotal())}</div><div class="l">Salaires versés</div></div>
          <div class="m-item"><div class="v" style="font-size:16px;color:${U.treasuryBalance() >= 0 ? 'var(--ok)' : 'var(--danger)'}">${U.fcfa(U.treasuryBalance())}</div><div class="l">Solde disponible</div></div>
        </div>
        <p style="font-size:12.5px;color:var(--muted)">
          Le solde est calculé automatiquement : chaque salaire payé dans « Salaires » est déduit des recettes.
        </p>
      </div>

      <div class="card">
        <h3>Derniers paiements</h3>
        ${lastPayments.length ? `
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Élève</th><th>Date</th><th>Type</th><th>Montant</th></tr></thead>
            <tbody>
              ${lastPayments.map((p) => {
                const st = U.studentById(p.studentId);
                return `<tr>
                  <td>${U.esc(U.studentName(st))}</td>
                  <td>${U.fmtDate(p.date)}</td>
                  <td><span class="badge muted">${U.esc(p.type)}</span></td>
                  <td style="font-weight:600">${U.fcfa(p.amount)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>` : `<div class="empty"><div class="ico">💳</div>Aucun paiement enregistré.</div>`}
      </div>

      <div class="card">
        <h3>Effectifs par classe</h3>
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Classe</th><th>Niveau</th><th>Effectif</th><th>Frais mensuels</th></tr></thead>
          <tbody>
            ${d.classes.map((c) => `<tr>
              <td><b>${U.esc(c.name)}</b></td>
              <td>${U.esc(c.level)}</td>
              <td>${U.studentsOfClass(c.id).length}</td>
              <td>${U.fcfa(c.fee)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>`;
  };
})();

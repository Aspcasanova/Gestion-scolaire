/* Vue : Tableau de bord — KPI animés, graphiques, trésorerie */
(function () {
  'use strict';

  window.Views = window.Views || {};

  Views.dashboard = function (view) {
    const d = DB.load();
    const user = App.currentUser();
    const isFinance = App.FINANCE.includes(user.role);
    const month = U.todayISO().slice(0, 7);
    const activeStudents = d.students.filter((s) => s.status !== 'radié');
    const monthRevenue = d.payments
      .filter((p) => U.monthKey(p.date) === month)
      .reduce((a, p) => a + (Number(p.amount) || 0), 0);

    let expected = 0, paid = 0, lateCount = 0, lateAmount = 0;
    activeStudents.forEach((st) => {
      expected += U.dueForStudent(st);
      paid += U.paidForStudent(st.id);
      const ov = U.overdueForStudent(st);
      if (ov > 0) { lateCount += 1; lateAmount += ov; }
    });
    const unpaid = Math.max(0, expected - paid);
    const recovery = expected ? Math.round((paid / expected) * 100) : 0;

    const todayISO = U.todayISO();
    const todayAtt = d.attendance.filter((a) => a.date === todayISO);
    const attCounts = {
      present: todayAtt.filter((a) => a.status === 'present').length,
      retard: todayAtt.filter((a) => a.status === 'retard').length,
      absent: todayAtt.filter((a) => a.status === 'absent').length
    };

    /* Recettes des 6 derniers mois */
    const monthLabels = [];
    const monthValues = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(1);
      dt.setMonth(dt.getMonth() - i);
      const key = dt.toISOString().slice(0, 7);
      monthLabels.push(dt.toLocaleDateString('fr-FR', { month: 'short' }));
      monthValues.push(d.payments.filter((p) => U.monthKey(p.date) === key).reduce((a, p) => a + (Number(p.amount) || 0), 0));
    }

    const lastPayments = [...d.payments]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 6);

    const isTeacher = user.role === 'enseignant';
    const myClasses = isTeacher ? U.allowedClasses() : [];
    const quickNav = (view2) => {
      view2.querySelectorAll('[data-nav]').forEach((b) => {
        b.addEventListener('click', () => { location.hash = '#/' + b.dataset.nav; });
      });
    };

    view.innerHTML = `
      <div class="page-head">
        <h2>Tableau de bord</h2>
        <span class="badge info">Année ${U.esc(d.settings.year)}</span>
      </div>

      <div class="grid-stats">
        <div class="stat"><div class="ico green">🧑‍🎓</div><div><div class="val" data-count="${activeStudents.length}">0</div><div class="lbl">Élèves inscrits</div></div></div>
        ${isFinance ? `<div class="stat"><div class="ico gold">💰</div><div><div class="val" data-count="${monthRevenue}" data-suffix=" F">0</div><div class="lbl">Recettes du mois</div></div></div>
        <div class="stat"><div class="ico blue">🏦</div><div><div class="val" data-count="${U.treasuryBalance()}" data-suffix=" F">0</div><div class="lbl">Solde trésorerie</div></div></div>` : `
        <div class="stat"><div class="ico blue">👨‍🏫</div><div><div class="val" data-count="${d.teachers.length + d.staff.length}">0</div><div class="lbl">Personnel</div></div></div>`}
        <div class="stat"><div class="ico red">⚠️</div><div><div class="val" data-count="${attCounts.absent}">0</div><div class="lbl">Absents aujourd'hui</div></div></div>
      </div>

      ${isTeacher ? `
      <div class="card">
        <h3>⚡ Accès rapides</h3>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button class="btn" data-nav="notes">📝 Créer & gérer les notes</button>
          <button class="btn secondary" data-nav="presences">✅ Faire l'appel</button>
          <button class="btn secondary" data-nav="emploi">🕐 Emploi du temps</button>
        </div>
      </div>

      <div class="card">
        <h3>🏫 Mes classes</h3>
        ${myClasses.length ? `
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Classe</th><th>Élèves</th><th style="white-space:nowrap">Actions</th></tr></thead>
          <tbody>
            ${myClasses.map((c) => `<tr>
              <td><b>${U.esc(c.name)}</b></td>
              <td>${U.studentsOfClass(c.id).length}</td>
              <td style="white-space:nowrap">
                <button class="btn small" data-nav="notes">📝 Notes</button>
                <button class="btn secondary small" data-nav="presences">✅ Appel</button>
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="empty"><div class="ico">🏫</div>Aucune classe ne vous est encore attribuée via l'emploi du temps.</div>`}
      </div>` : ''}

      ${isFinance ? `
      <div class="card chart-card">
        <h3>📈 Recettes des 6 derniers mois</h3>
        ${Charts.area({ labels: monthLabels, values: monthValues, color: '#0b7a3e', format: Charts.fcfaShort })}
      </div>` : ''}

      <div class="chart-duo">
        <div class="card chart-card">
          <h3>✅ Présences du jour</h3>
          ${Charts.donut({
            slices: [
              { label: 'Présents', value: attCounts.present, color: '#1e8449' },
              { label: 'Retards', value: attCounts.retard, color: '#d4af37' },
              { label: 'Absents', value: attCounts.absent, color: '#c0392b' }
            ],
            centerValue: String(todayAtt.length),
            centerLabel: 'pointages'
          })}
        </div>
        <div class="card chart-card">
          <h3>🏫 Effectifs par classe</h3>
          ${Charts.bars({
            labels: d.classes.map((c) => c.name),
            values: d.classes.map((c) => U.studentsOfClass(c.id).length),
            color: '#0b7a3e'
          })}
        </div>
      </div>

      ${isFinance ? `
      <div class="card">
        <h3>🏦 Trésorerie & recouvrement (${recovery}%)</h3>
        <div class="moyenne-box">
          <div class="m-item"><div class="v" style="font-size:16px">${U.fcfa(U.receiptsTotal())}</div><div class="l">Recettes totales</div></div>
          <div class="m-item"><div class="v" style="font-size:16px;color:var(--danger)">${U.fcfa(U.salariesTotal())}</div><div class="l">Salaires versés</div></div>
          <div class="m-item"><div class="v" style="font-size:16px;color:${U.treasuryBalance() >= 0 ? 'var(--ok)' : 'var(--danger)'}">${U.fcfa(U.treasuryBalance())}</div><div class="l">Solde disponible</div></div>
          <div class="m-item"><div class="v" style="font-size:16px">${U.fcfa(unpaid)}</div><div class="l">Scolarité impayée</div></div>
        </div>
        <div style="background:var(--bg);border-radius:999px;height:14px;overflow:hidden">
          <div style="width:${Math.min(100, recovery)}%;height:100%;background:linear-gradient(90deg,var(--green),var(--gold));border-radius:999px;transition:width .6s"></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:12px">
          <span style="font-size:13px;color:var(--muted)">📅 ${lateCount} élève(s) en retard sur une échéance, soit ${U.fcfa(lateAmount)}</span>
          <button class="btn small" data-nav="paiements">💰 Voir les impayés & relancer</button>
        </div>
      </div>

      <div class="card">
        <h3>🧾 Derniers paiements</h3>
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
                  <td style="font-weight:700">${U.fcfa(p.amount)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>` : `<div class="empty"><div class="ico">💳</div>Aucun paiement enregistré.</div>`}
      </div>` : ''}`;

    Charts.animateCounters(view);
    quickNav(view);
  };
})();

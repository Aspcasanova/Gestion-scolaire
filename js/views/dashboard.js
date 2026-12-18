/* Vue : Tableau de bord — monitoring SaaS : KPI, tendances, santé, graphiques, activité */
(function () {
  'use strict';

  window.Views = window.Views || {};

  function trendChip(pct) {
    if (!isFinite(pct) || pct === null) return '<span class="trend flat">—</span>';
    if (pct > 0.5) return `<span class="trend up">▲ ${Math.round(pct)}%</span>`;
    if (pct < -0.5) return `<span class="trend down">▼ ${Math.abs(Math.round(pct))}%</span>`;
    return '<span class="trend flat">= stable</span>';
  }

  function timeAgo(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return 'à l\'instant';
    if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
    if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
    return U.fmtDate(new Date(ts).toISOString().slice(0, 10));
  }

  Views.dashboard = function (view) {
    const d = DB.load();
    const user = App.currentUser();
    const isFinance = App.FINANCE.includes(user.role);
    const isDirection = App.DIRECTION.includes(user.role);
    const month = U.todayISO().slice(0, 7);
    const prevMonth = (() => { const dt = new Date(); dt.setDate(1); dt.setMonth(dt.getMonth() - 1); return dt.toISOString().slice(0, 7); })();
    const activeStudents = d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé');
    const monthRevenue = d.payments
      .filter((p) => U.monthKey(p.date) === month)
      .reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const prevRevenue = d.payments
      .filter((p) => U.monthKey(p.date) === prevMonth)
      .reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const revTrend = prevRevenue > 0 ? ((monthRevenue - prevRevenue) / prevRevenue) * 100 : (monthRevenue > 0 ? 100 : null);
    const newThisMonth = activeStudents.filter((s) => (s.enrolledAt || '').slice(0, 7) === month).length;

    /* Santé financière & scolaire */
    let expected = 0, paid = 0, lateCount = 0, lateAmount = 0;
    activeStudents.forEach((st) => {
      expected += U.dueForStudent(st);
      paid += U.paidForStudent(st.id);
      const ov = U.overdueForStudent(st);
      if (ov > 0) { lateCount += 1; lateAmount += ov; }
    });
    const unpaid = Math.max(0, expected - paid);
    const recovery = expected ? Math.round((paid / expected) * 100) : 100;

    const todayISO = U.todayISO();
    const todayAtt = d.attendance.filter((a) => a.date === todayISO);
    const attCounts = {
      present: todayAtt.filter((a) => a.status === 'present').length,
      retard: todayAtt.filter((a) => a.status === 'retard').length,
      absent: todayAtt.filter((a) => a.status === 'absent').length
    };
    const weekAgo = (() => { const dt = new Date(); dt.setDate(dt.getDate() - 6); return dt.toISOString().slice(0, 10); })();
    const weekAtt = d.attendance.filter((a) => a.date >= weekAgo);
    const weekPresent = weekAtt.filter((a) => a.status !== 'absent').length;
    const presenceRate = weekAtt.length ? Math.round((weekPresent / weekAtt.length) * 100) : null;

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

    /* Encaissements par mode de paiement (mois en cours) */
    const MODE_COLORS = { 'espèces': '#0b7a3e', 'Orange Money': '#ff7900', 'Wave': '#1dc8f2', 'Moov Money': '#0066b3', 'chèque': '#7d5ba6', 'virement': '#5d6d7e' };
    const byMode = {};
    d.payments.filter((p) => U.monthKey(p.date) === month).forEach((p) => {
      const m = p.method || 'autre';
      byMode[m] = (byMode[m] || 0) + (Number(p.amount) || 0);
    });
    const modeSlices = Object.entries(byMode)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([m, v]) => ({ label: m, value: v, color: MODE_COLORS[m] || '#95a5a6' }));

    const lastPayments = [...d.payments]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 6);

    /* Activité récente (journal cloisonné comme la vue Historique) */
    let activity = [];
    if (isDirection) {
      const logs = DB.auditLogs();
      activity = (user.role === 'promoteur' ? logs : logs.filter((l) => !l.schoolId || l.schoolId === DB.activeSchoolId()))
        .slice(0, 6);
    }

    const isTeacher = user.role === 'enseignant';
    const myClasses = isTeacher ? U.allowedClasses() : [];
    const quickNav = (view2) => {
      view2.querySelectorAll('[data-nav]').forEach((b) => {
        b.addEventListener('click', () => { location.hash = '#/' + b.dataset.nav; });
      });
    };

    const classLabels = d.classes.map((c) => c.name);
    const classValues = d.classes.map((c) => U.studentsOfClass(c.id).length);
    const maxClass = Math.max(1, ...classValues);

    view.innerHTML = `
      <div class="page-head">
        <h2>Tableau de bord</h2>
        <span class="badge info">Année ${U.esc(d.settings.year)}</span>
      </div>

      <div class="grid-stats">
        <div class="stat"><div class="ico green">🧑‍🎓</div><div>
          <div class="val" data-count="${activeStudents.length}">0</div><div class="lbl">Élèves inscrits</div>
          ${newThisMonth ? `<span class="trend up">＋ ${newThisMonth} ce mois</span>` : '<span class="trend flat">stable</span>'}
        </div></div>
        ${isFinance ? `
        <div class="stat"><div class="ico gold">💰</div><div>
          <div class="val" data-count="${monthRevenue}" data-suffix=" F">0</div><div class="lbl">Recettes du mois</div>
          ${trendChip(revTrend)}
        </div></div>
        <div class="stat"><div class="ico blue">🏦</div><div>
          <div class="val" data-count="${U.treasuryBalance()}" data-suffix=" F">0</div><div class="lbl">Solde trésorerie</div>
        </div></div>` : `
        <div class="stat"><div class="ico blue">👨‍🏫</div><div>
          <div class="val" data-count="${d.teachers.length + d.staff.length}">0</div><div class="lbl">Personnel</div>
        </div></div>`}
        <div class="stat"><div class="ico red">⚠️</div><div>
          <div class="val" data-count="${attCounts.absent}">0</div><div class="lbl">Absents aujourd'hui</div>
          ${presenceRate !== null ? `<span class="trend ${presenceRate >= 90 ? 'up' : 'down'}">présence ${presenceRate}% (7j)</span>` : ''}
        </div></div>
        ${isFinance && lateCount ? `
        <div class="stat"><div class="ico red">📅</div><div>
          <div class="val" data-count="${lateCount}">0</div><div class="lbl">Élèves en retard d'échéance</div>
          <span class="trend down">${U.fcfa(lateAmount)}</span>
        </div></div>` : ''}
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
      <div class="card">
        <h3>🩺 Santé de l'établissement</h3>
        <div class="health-row"><span class="h-lbl">💰 Recouvrement scolarité</span>
          <div class="progress"><div class="progress-bar ${recovery < 60 ? 'danger' : recovery < 85 ? 'warn' : ''}" style="width:${Math.min(100, recovery)}%"></div></div>
          <span class="h-val">${recovery}%</span></div>
        ${presenceRate !== null ? `
        <div class="health-row"><span class="h-lbl">✅ Présence (7 jours)</span>
          <div class="progress"><div class="progress-bar ${presenceRate < 80 ? 'danger' : presenceRate < 92 ? 'warn' : ''}" style="width:${presenceRate}%"></div></div>
          <span class="h-val">${presenceRate}%</span></div>` : ''}
        <div class="health-row"><span class="h-lbl">⚠️ Impayés (${lateCount} élève(s))</span>
          <div class="progress"><div class="progress-bar ${lateAmount > 0 ? 'warn' : ''}" style="width:${expected ? Math.min(100, Math.round((lateAmount / Math.max(1, unpaid + paid)) * 100)) : 0}%"></div></div>
          <span class="h-val" style="color:${lateAmount > 0 ? 'var(--danger)' : 'var(--ok)'}">${U.fcfa(lateAmount)}</span></div>
      </div>

      <div class="card chart-card">
        <h3>📈 Recettes — 6 derniers mois</h3>
        ${Charts.area({ labels: monthLabels, values: monthValues, color: '#0b7a3e', format: Charts.fcfaShort })}
      </div>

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
          <h3>💳 Encaissements par mode (mois)</h3>
          ${modeSlices.length ? Charts.donut({ slices: modeSlices, centerValue: Charts.fcfaShort(monthRevenue), centerLabel: 'ce mois' })
            : `<div class="empty"><div class="ico">💳</div>Aucun encaissement ce mois-ci.</div>`}
        </div>
      </div>

      <div class="chart-duo">
        <div class="card chart-card">
          <h3>🏫 Effectifs par classe</h3>
          ${Charts.bars({ labels: classLabels, values: classValues, color: '#0b7a3e' })}
        </div>
        <div class="card">
          <h3>🧾 Derniers paiements</h3>
          ${lastPayments.length ? `
            <div class="table-wrap" style="box-shadow:none"><table>
              <thead><tr><th>Élève</th><th>Date</th><th>Mode</th><th>Montant</th></tr></thead>
              <tbody>
                ${lastPayments.map((p) => {
                  const st = U.studentById(p.studentId);
                  return `<tr>
                    <td>${U.esc(U.studentName(st))}</td>
                    <td>${U.fmtDate(p.date)}</td>
                    <td><span class="badge muted">${U.esc(p.method || '—')}</span></td>
                    <td style="font-weight:700">${U.fcfa(p.amount)}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>` : `<div class="empty"><div class="ico">💳</div>Aucun paiement enregistré.</div>`}
        </div>
      </div>

      <div class="card">
        <h3>🏦 Trésorerie & recouvrement <span class="sub-count">${recovery}%</span></h3>
        <div class="moyenne-box">
          <div class="m-item"><div class="v" style="font-size:16px">${U.fcfa(U.receiptsTotal())}</div><div class="l">Recettes totales</div></div>
          <div class="m-item"><div class="v" style="font-size:16px;color:var(--danger)">${U.fcfa(U.salariesTotal())}</div><div class="l">Salaires versés</div></div>
          <div class="m-item"><div class="v" style="font-size:16px;color:${U.treasuryBalance() >= 0 ? 'var(--ok)' : 'var(--danger)'}">${U.fcfa(U.treasuryBalance())}</div><div class="l">Solde disponible</div></div>
          <div class="m-item"><div class="v" style="font-size:16px">${U.fcfa(unpaid)}</div><div class="l">Scolarité impayée</div></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:12px">
          <span style="font-size:13px;color:var(--muted)">📅 ${lateCount} élève(s) en retard sur une échéance, soit ${U.fcfa(lateAmount)}</span>
          <button class="btn small" data-nav="paiements">💰 Voir les impayés & relancer</button>
        </div>
      </div>` : ''}

      ${activity.length ? `
      <div class="card">
        <h3>🛰️ Activité récente</h3>
        <div class="table-wrap" style="box-shadow:none"><table>
          <tbody>
            ${activity.map((l) => `<tr>
              <td style="white-space:nowrap;color:var(--muted);font-size:12px">${timeAgo(l.at)}</td>
              <td><b>${U.esc(l.name)}</b> <span class="badge muted">${U.esc((App.ROLE_LABELS || {})[l.role] || l.role)}</span></td>
              <td><span class="badge info">${U.esc(l.action)}</span></td>
              <td style="white-space:normal;min-width:200px;color:var(--muted)">${U.esc(l.details)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
        <div style="margin-top:10px"><button class="btn ghost small" data-nav="journal">📜 Voir tout l'historique →</button></div>
      </div>` : ''}`;

    Charts.animateCounters(view);
    quickNav(view);
  };
})();

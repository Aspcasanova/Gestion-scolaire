/* Vue : Salaires — paiement avec déduction automatique et reçu signé par l'agent */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const METHODS = ['espèces', 'Orange Money', 'Moov Money', 'Wave', 'chèque', 'virement'];

  function payForm(view, person, month, onDone) {
    const user = App.currentUser();
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Bénéficiaire', `<input value="${U.esc(person.name)} — ${U.esc(person.position)}" readonly>`)}
          ${U.fieldHTML('Mois concerné', `<input name="month" type="month" required value="${U.esc(month)}">`)}
          ${U.fieldHTML('Montant (FCFA) *', `<input name="amount" type="number" min="0" step="500" required value="${person.salary}">`)}
          ${U.fieldHTML('Date du paiement *', `<input name="date" type="date" required value="${U.todayISO()}">`)}
          ${U.fieldHTML('Mode de paiement', `<select name="method">${METHODS.map((m) => `<option>${m}</option>`).join('')}</select>`)}
          ${U.fieldHTML('Payé par', `<input value="${U.esc(user.name)} (@${U.esc(user.username)})" readonly>`)}
        </div>
        ${U.fieldHTML('Note', `<textarea name="note" rows="2" placeholder="Prime, avance, précisions…"></textarea>`)}
        <div class="form-actions">
          <button class="btn" type="submit">💵 Payer & générer le reçu</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.amount = Number(data.amount);
      const record = {
        id: DB.uid('sal'),
        receiptNo: DB.nextSalaryReceiptNo(),
        personType: person.type,
        personId: person.id,
        personName: person.name,
        position: person.position,
        month: data.month,
        amount: data.amount,
        date: data.date,
        method: data.method,
        note: data.note || '',
        paidBy: user.username,
        paidByName: user.name
      };
      DB.load().salaries.push(record);
      DB.save();
      U.toast(`Salaire de ${U.fcfa(data.amount)} payé à ${person.name} — déduit de la trésorerie`, 'success');
      U.audit('Salaire', `Versement ${U.fcfa(data.amount)} à ${person.name} (reçu ${data.receiptNo || '—'}) par ${DB.getSession() ? DB.getSession().name : '—'}`);
      U.closeModal();
      onDone();
      printSalaryReceipt(record.id, onDone);
    });
    U.openModal('Payer un salaire', box);
  }

  function printSalaryReceipt(salaryId, backFn) {
    const s = DB.load().salaries.find((x) => x.id === salaryId);
    if (!s) return;
    const d = DB.load();

    const view = document.getElementById('view');
    view.innerHTML = `
      <div class="page-head no-print">
        <h2>Reçu de salaire ${U.esc(s.receiptNo)}</h2>
        <div class="actions">
          <button class="btn secondary" data-back>← Retour</button>
          <button class="btn" data-print>🖨️ Imprimer</button>
        </div>
      </div>
      <div class="card bulletin" style="max-width:480px">
        <div class="bulletin-head">
          <div class="school" style="font-size:15px">${U.esc(d.settings.schoolName)}</div>
          <div class="meta">${U.esc(d.settings.address)} — Tél : ${U.esc(d.settings.phone)}</div>
        </div>
        <h4 style="text-align:center">REÇU DE PAIEMENT DE SALAIRE N° ${U.esc(s.receiptNo)}</h4>
        <div class="table-wrap" style="box-shadow:none"><table>
          <tbody>
            <tr><td>Bénéficiaire</td><td><b>${U.esc(s.personName)}</b></td></tr>
            <tr><td>Fonction</td><td>${U.esc(s.position || '—')}</td></tr>
            <tr><td>Type</td><td>${s.personType === 'enseignant' ? 'Enseignant' : s.personType === 'directeur' ? 'Directeur' : 'Personnel'}</td></tr>
            <tr><td>Mois concerné</td><td>${U.esc(s.month)}</td></tr>
            <tr><td>Date de paiement</td><td>${U.fmtDate(s.date)}</td></tr>
            <tr><td>Mode</td><td>${U.esc(s.method || '—')}</td></tr>
            <tr><td><b>Montant payé</b></td><td><b style="font-size:16px">${U.fcfa(s.amount)}</b></td></tr>
            <tr><td>Payé par</td><td><b>${U.esc(s.paidByName || '—')}</b><br><small>Identifiant : @${U.esc(s.paidBy || '—')}</small></td></tr>
          </tbody>
        </table></div>
        ${s.note ? `<p style="margin-top:10px;font-size:12.5px;color:var(--muted)">${U.esc(s.note)}</p>` : ''}
        <p style="margin-top:14px;font-size:12px;color:var(--muted);display:flex;justify-content:space-between">
          <span>Signature du bénéficiaire</span>
          <span>Le payeur — ${U.esc(s.paidByName || '')}</span>
        </p>
      </div>`;
    view.querySelector('[data-back]').onclick = backFn;
    view.querySelector('[data-print]').onclick = () => window.print();
  }

  Views.salaries = function (view) {
    function render() {
      const db = DB.load();
      const month = (view.querySelector('[name=fmonth]') || {}).value || U.todayISO().slice(0, 7);
      const people = U.allStaff();
      const monthSalaries = db.salaries.filter((s) => s.month === month)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const paidFor = (p) => monthSalaries
        .filter((s) => s.personType === p.type && s.personId === p.id)
        .reduce((a, s) => a + s.amount, 0);
      const totalMass = people.reduce((a, p) => a + p.salary, 0);
      const totalPaid = monthSalaries.reduce((a, s) => a + s.amount, 0);
      const user = App.currentUser();

      const history = [...db.salaries].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .slice(0, 20);

      view.innerHTML = `
        <div class="page-head">
          <h2>Salaires</h2>
          <div class="actions">
            <span class="badge info">Mois : ${U.esc(month)}</span>
          </div>
        </div>

        <div class="filters">
          <input type="month" name="fmonth" value="${U.esc(month)}">
        </div>

        <div class="grid-stats">
          <div class="stat"><div class="ico gold">📋</div><div><div class="val" style="font-size:15px">${U.fcfa(totalMass)}</div><div class="lbl">Masse salariale du mois</div></div></div>
          <div class="stat"><div class="ico green">✅</div><div><div class="val" style="font-size:15px">${U.fcfa(totalPaid)}</div><div class="lbl">Salaires payés ce mois</div></div></div>
          <div class="stat"><div class="ico ${totalMass - totalPaid > 0 ? 'red' : 'green'}">⏳</div><div><div class="val" style="font-size:15px">${U.fcfa(Math.max(0, totalMass - totalPaid))}</div><div class="lbl">Reste à payer</div></div></div>
          <div class="stat"><div class="ico blue">🏦</div><div><div class="val" style="font-size:15px">${U.fcfa(U.treasuryBalance())}</div><div class="lbl">Solde trésorerie (global)</div></div></div>
        </div>

        <div class="card">
          <h3>Paiement du mois — ${people.length} membres</h3>
          ${people.length ? `
          <div class="table-wrap" style="box-shadow:none"><table>
            <thead><tr><th>Membre</th><th>Type</th><th>Fonction</th><th>Salaire mensuel</th><th>Payé ce mois</th><th></th></tr></thead>
            <tbody>
              ${people.map((p) => {
                const paid = paidFor(p);
                const settled = p.salary > 0 && paid >= p.salary;
                return `<tr>
                  <td><b>${U.esc(p.name)}</b></td>
                  <td><span class="badge ${p.type === 'enseignant' ? 'info' : p.type === 'directeur' ? 'gold' : 'muted'}">${p.type === 'enseignant' ? 'Enseignant' : p.type === 'directeur' ? 'Directeur' : 'Personnel'}</span></td>
                  <td>${U.esc(p.position)}</td>
                  <td>${U.fcfa(p.salary)}</td>
                  <td>${settled
                    ? `<span class="badge ok">Payé (${U.fcfa(paid)})</span>`
                    : paid > 0
                      ? `<span class="badge warn">Partiel (${U.fcfa(paid)})</span>`
                      : `<span class="badge danger">À payer</span>`}</td>
                  <td>${user ? `<button class="btn small" data-pay="${p.type}:${p.id}">💵 Payer</button>` : ''}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>` : `<div class="empty">Ajoutez des enseignants et du personnel pour gérer les salaires.</div>`}
        </div>

        <div class="page-head" style="margin-top:24px"><h2>Historique des salaires versés</h2></div>
        ${history.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Reçu</th><th>Date</th><th>Bénéficiaire</th><th>Mois</th><th>Payé par</th><th>Montant</th><th></th></tr></thead>
          <tbody>
            ${history.map((s) => `<tr>
              <td>${U.esc(s.receiptNo || '—')}</td>
              <td>${U.fmtDate(s.date)}</td>
              <td><b>${U.esc(s.personName)}</b> <small style="color:var(--muted)">${U.esc(s.position || '')}</small></td>
              <td>${U.esc(s.month)}</td>
              <td>${U.esc(s.paidByName || '—')} <small style="color:var(--muted)">@${U.esc(s.paidBy || '')}</small></td>
              <td style="font-weight:600">${U.fcfa(s.amount)}</td>
              <td><div class="actions-cell">
                <button class="btn small secondary" data-receipt="${s.id}">🧾 Reçu</button>
                <button class="btn small danger" data-del="${s.id}">🗑️</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="card empty"><div class="ico">💵</div><p>Aucun salaire versé pour l'instant.</p></div>`}`;

      view.querySelector('[name=fmonth]').addEventListener('change', render);

      view.querySelectorAll('[data-pay]').forEach((b) => {
        b.onclick = () => {
          const [type, id] = b.dataset.pay.split(':');
          const person = people.find((p) => p.type === type && p.id === id);
          payForm(view, person, month, render);
        };
      });
      view.querySelectorAll('[data-receipt]').forEach((b) => {
        b.onclick = () => printSalaryReceipt(b.dataset.receipt, render);
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const s = db.salaries.find((x) => x.id === b.dataset.del);
          U.confirmDialog(`Supprimer le versement de ${U.fcfa(s.amount)} à ${s.personName} (reçu ${s.receiptNo || '—'}) ? Le montant sera recrédité sur la trésorerie.`, () => {
            db.salaries = db.salaries.filter((x) => x.id !== s.id);
            DB.save();
            U.toast('Versement supprimé — trésorerie recalculée', 'success');
            U.audit('Suppression', `Versement de salaire supprimé (${U.fcfa(p.amount)})`);
            render();
          });
        };
      });
    }

    render();
  };
})();

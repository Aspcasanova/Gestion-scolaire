/* Vue : Salaires — paiement avec déduction automatique et reçu signé par l'agent */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const METHODS = ['espèces', 'Orange Money', 'Moov Money', 'Wave', 'chèque', 'virement'];

  const NATURES = { salaire: 'Salaire mensuel', avance: 'Avance sur salaire' };

  function payForm(view, person, month, onDone) {
    const user = App.currentUser();
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Bénéficiaire', `<input value="${U.esc(person.name)} — ${U.esc(person.position)}" readonly>`)}
          ${U.fieldHTML('Mois concerné', `<input name="month" type="month" required value="${U.esc(month)}">`)}
          ${U.fieldHTML('Nature du versement *', `<select name="payType">
              <option value="salaire">Salaire mensuel</option>
              <option value="avance">Avance sur salaire</option>
            </select>`)}
          ${U.fieldHTML('Montant (FCFA) *', `<input name="amount" type="number" min="0" step="500" required value="${person.salary}">`)}
          ${U.fieldHTML('Date du paiement *', `<input name="date" type="date" required value="${U.todayISO()}">`)}
          ${U.fieldHTML('Mode de paiement', `<select name="method">${METHODS.map((m) => `<option>${m}</option>`).join('')}</select>`)}
          ${U.fieldHTML('Payé par', `<input value="${U.esc(user.name)} (@${U.esc(user.username)})" readonly>`)}
        </div>
        ${U.fieldHTML('Note au bénéficiaire (envoyée avec la confirmation)', `<textarea name="note" rows="2" placeholder="Merci de votre engagement. Ce message vaut notification de paiement…"></textarea>`)}
        ${U.fieldHTML('Signature numérique du payeur *', `<input name="signature" required autocomplete="off" placeholder="Tapez vos nom et prénoms pour signer">`)}
        <p style="font-size:12px;color:var(--muted);margin-top:-6px">
          La signature tapée vaut <b>signature numérique</b> de confirmation du versement (salaire ou avance).
          Elle est horodatée et enregistrée dans les traces et le bulletin de paie.</p>
        <div class="form-actions">
          <button class="btn" type="submit">✅ Confirmer le paiement</button>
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
      const signedBy = String(data.signature || '').trim();
      if (signedBy.length < 3) { U.toast('Signature numérique : tapez vos nom et prénoms (3 caractères minimum)', 'error'); return; }
      const record = {
        id: DB.uid('sal'),
        receiptNo: DB.nextSalaryReceiptNo(),
        personType: person.type,
        personId: person.id,
        personName: person.name,
        position: person.position,
        phone: person.phone || '',
        month: data.month,
        payType: data.payType === 'avance' ? 'avance' : 'salaire',
        amount: data.amount,
        date: data.date,
        method: data.method,
        note: data.note || '',
        paidBy: user.username,
        paidByName: user.name,
        signedBy,
        signedAt: new Date().toISOString()
      };
      DB.load().salaries.push(record);
      DB.save();
      U.toast(`${NATURES[record.payType]} de ${U.fcfa(data.amount)} payé à ${person.name} — signature enregistrée, déduit de la trésorerie`, 'success');
      U.audit('Salaire', `${NATURES[record.payType]} ${U.fcfa(data.amount)} versé à ${person.name} (reçu ${record.receiptNo}) — signature numérique de ${signedBy}, payé par ${user.name}`);
      U.closeModal();

      /* Compte utilisateur lié au bénéficiaire : notification interne avec
         bouton de confirmation — le reçu n'est généré qu'après confirmation. */
      const linkedUser = DB.users().find((u) => u.linkId === person.id);
      if (linkedUser) {
        DB.createNotification({
          kind: 'salaire',
          toUserId: linkedUser.id,
          toName: linkedUser.name,
          salaryId: record.id,
          receiptNo: record.receiptNo,
          month: record.month,
          payType: record.payType,
          amount: record.amount,
          method: record.method,
          date: record.date,
          paidByName: record.paidByName,
          signedBy,
          note: record.note || ''
        });
        U.audit('Salaire', `Notification de ${NATURES[record.payType].toLowerCase()} envoyée dans le compte de ${linkedUser.name} (reçu ${record.receiptNo}) — en attente de sa confirmation de réception`);
        onDone();
        return;
      }

      if (record.phone) {
        const msg = `🏫 *${DB.load().settings.schoolName}*\n\n` +
          `Bonjour ${record.personName},\n\n` +
          `💵 *${NATURES[record.payType]}* : ${U.fcfa(record.amount)}\n` +
          `📅 Mois : ${record.month}\n` +
          `🗓️ Payé le ${U.fmtDate(record.date)} par ${record.method}\n` +
          `🧾 Reçu N° ${record.receiptNo}\n` +
          `✍️ Confirmé (signature numérique) par : ${signedBy}\n` +
          (record.note ? `\n📝 Note : ${record.note}\n` : '') +
          `\nCe message vaut notification de réception de ${record.payType === 'avance' ? 'votre avance sur salaire' : 'votre salaire'}.`;
        const box2 = U.el(`<div>
          <p style="margin-bottom:12px">Note de paiement prête. Envoyez-la au bénéficiaire sur WhatsApp :</p>
          <div class="field"><textarea readonly rows="8" style="width:100%;font-size:13px;font-family:inherit">${U.esc(msg)}</textarea></div>
          <div class="form-actions">
            <a class="btn" href="https://wa.me/${String(record.phone).replace(/\D/g, '')}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">📲 Envoyer sur WhatsApp</a>
            <button class="btn secondary" type="button" data-copy>📋 Copier</button>
            <button class="btn secondary" type="button" data-later>Plus tard</button>
          </div>
        </div>`);
        box2.querySelector('[data-copy]').onclick = () => {
          const ta = box2.querySelector('textarea');
          ta.select();
          if (navigator.clipboard) navigator.clipboard.writeText(msg).then(() => U.toast('Note copiée', 'success'));
          else { document.execCommand('copy'); U.toast('Note copiée', 'success'); }
        };
        box2.querySelector('[data-later]').onclick = () => { U.closeModal(); onDone(); printSalaryReceipt(record.id, onDone); };
        box2.querySelector('a.btn').addEventListener('click', () => setTimeout(() => { U.closeModal(); onDone(); printSalaryReceipt(record.id, onDone); }, 300));
        U.openModal('Note de paiement — ' + record.personName, box2);
      } else {
        onDone();
        printSalaryReceipt(record.id, onDone);
      }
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
        <div class="bulletin-head${U.logoHTML() ? ' with-logo' : ''}">${U.logoHTML()}<div>
          <div class="school" style="font-size:15px">${U.esc(d.settings.schoolName)}</div>
          <div class="meta">${U.esc(d.settings.address)} — Tél : ${U.esc(d.settings.phone)}</div>
        </div></div>
        <h4 style="text-align:center">${s.payType === 'avance' ? 'REÇU D\'AVANCE SUR SALAIRE' : 'REÇU DE PAIEMENT DE SALAIRE'} N° ${U.esc(s.receiptNo)}</h4>
        <div class="table-wrap" style="box-shadow:none"><table>
          <tbody>
            <tr><td>Bénéficiaire</td><td><b>${U.esc(s.personName)}</b></td></tr>
            <tr><td>Fonction</td><td>${U.esc(s.position || '—')}</td></tr>
            <tr><td>Type</td><td>${s.personType === 'enseignant' ? 'Enseignant' : s.personType === 'directeur' ? 'Directeur' : 'Personnel'}</td></tr>
            <tr><td>Nature</td><td>${U.esc(NATURES[s.payType] || 'Salaire mensuel')}</td></tr>
            <tr><td>Mois concerné</td><td>${U.esc(s.month)}</td></tr>
            <tr><td>Date de paiement</td><td>${U.fmtDate(s.date)}</td></tr>
            <tr><td>Mode</td><td>${U.esc(s.method || '—')}</td></tr>
            <tr><td><b>Montant payé</b></td><td><b style="font-size:16px">${U.fcfa(s.amount)}</b></td></tr>
            <tr><td>Payé par</td><td><b>${U.esc(s.paidByName || '—')}</b><br><small>Identifiant : @${U.esc(s.paidBy || '—')}</small></td></tr>
          </tbody>
        </table></div>
        ${s.note ? `<p style="margin-top:10px;font-size:12.5px;color:var(--muted)"><b>Note :</b> ${U.esc(s.note)}</p>` : ''}
        ${(() => {
          const n = (DB.notifications ? DB.notifications() : []).find((x) => x.salaryId === s.id);
          if (!n || n.status !== 'confirmed') return '';
          return `<div style="margin-top:12px;padding:10px;border:1px solid #177245;background:#e7f5ee;border-radius:10px;font-size:12.5px">
            ✅ <b>Réception confirmée par le bénéficiaire</b> : ${U.esc(n.confirmedByName || s.personName)}<br>
            <small style="color:var(--muted)">Confirmée dans l'application le ${new Date(n.confirmedAt || Date.now()).toLocaleString('fr-FR')} — le bénéficiaire reconnaît avoir reçu ${U.fcfa(s.amount)} des mains de ${U.esc(s.paidByName || '—')}</small>
          </div>`;
        })()}
        ${s.signedBy ? `<div style="margin-top:12px;padding:10px;border:1px dashed var(--border);border-radius:10px;font-size:12.5px">
          ✍️ <b>Signature numérique de confirmation :</b> ${U.esc(s.signedBy)}<br>
          <small style="color:var(--muted)">Horodatée le ${new Date(s.signedAt || s.date).toLocaleString('fr-FR')} — ${s.payType === 'avance' ? 'avance sur salaire reçue' : 'salaire reçu'}</small>
        </div>` : ''}
        <p style="margin-top:14px;font-size:12px;color:var(--muted);display:flex;justify-content:space-between">
          <span>Reçu par — ${U.esc(s.personName)}</span>
          <span>Le payeur — ${U.esc(s.paidByName || '')}</span>
        </p>
      </div>`;
    view.querySelector('[data-back]').onclick = backFn;
    view.querySelector('[data-print]').onclick = () => window.print();
  }

  /* Bulletins de paie d'un mois : un bulletin par membre, imprimable, avec
     salaire de base, nature des versements, avances, total et signature numérique. */
  function printPaySlips(month, backFn) {
    const d = DB.load();
    const people = U.allStaff();
    const rows = people
      .map((p) => {
        const pays = d.salaries.filter((s) => s.month === month && s.personType === p.type && s.personId === p.id);
        if (!pays.length) return null;
        const signed = pays.find((s) => s.signedBy) || pays[pays.length - 1];
        return { person: p, pays, base: p.salary, total: pays.reduce((a, s) => a + s.amount, 0), signed };
      })
      .filter(Boolean);
    if (!rows.length) { U.toast('Aucun versement ce mois : bulletins indisponibles', 'error'); return; }

    const view = document.getElementById('view');
    view.innerHTML = `
      <div class="page-head no-print">
        <h2>Bulletins de paie — ${U.esc(month)}</h2>
        <div class="actions">
          <button class="btn secondary" data-back>← Retour</button>
          <button class="btn" data-print>🖨️ Imprimer</button>
        </div>
      </div>
      ${rows.map((r) => {
        const salaries = r.pays.filter((s) => s.payType !== 'avance');
        const advances = r.pays.filter((s) => s.payType === 'avance');
        const salTotal = salaries.reduce((a, s) => a + s.amount, 0);
        const advTotal = advances.reduce((a, s) => a + s.amount, 0);
        return `<div class="card bulletin" style="max-width:640px;margin-bottom:18px;page-break-inside:avoid">
          <div class="bulletin-head${U.logoHTML() ? ' with-logo' : ''}">${U.logoHTML()}<div>
            <div class="school" style="font-size:15px">${U.esc(d.settings.schoolName)}</div>
            <div class="meta">${U.esc(d.settings.address)} — Tél : ${U.esc(d.settings.phone)}</div>
          </div></div>
          <h4 style="text-align:center">BULLETIN DE PAIE — ${U.esc(month)}</h4>
          <p style="text-align:center;margin:-4px 0 10px;font-size:13px"><b>${U.esc(r.person.name)}</b> — ${U.esc(r.person.position)}</p>
          <div class="table-wrap" style="box-shadow:none"><table>
            <tbody>
              <tr><td>Salaire mensuel de base</td><td style="text-align:right">${U.fcfa(r.base)}</td></tr>
              ${salaries.length ? `<tr><td>Salaire versé (${salaries.length} versement${salaries.length > 1 ? 's' : ''})</td><td style="text-align:right">${U.fcfa(salTotal)}</td></tr>` : ''}
              ${advances.length ? advances.map((s) => `<tr><td>Avance sur salaire — ${U.fmtDate(s.date)} <small style="color:var(--muted)">(reçu ${U.esc(s.receiptNo || '—')})</small></td><td style="text-align:right">${U.fcfa(s.amount)}</td></tr>`).join('') : ''}
              <tr><td><b>Total versé ce mois</b></td><td style="text-align:right"><b>${U.fcfa(r.total)}</b></td></tr>
              <tr><td>Reste à payer</td><td style="text-align:right">${U.fcfa(Math.max(0, r.base - r.total))}</td></tr>
            </tbody>
          </table></div>
          ${r.signed.signedBy ? `<p style="margin-top:10px;font-size:12px;border-top:1px dashed var(--border);padding-top:8px">
            ✍️ <b>Signature numérique de confirmation :</b> ${U.esc(r.signed.signedBy)}<br>
            <small style="color:var(--muted)">Payé par ${U.esc(r.signed.paidByName || '—')} · mode ${U.esc(r.signed.method || '—')} · horodatage ${new Date(r.signed.signedAt || r.signed.date).toLocaleString('fr-FR')}</small>
          </p>` : ''}
          <p style="margin-top:8px;font-size:11.5px;color:var(--muted);display:flex;justify-content:space-between">
            <span>Signature du bénéficiaire : ______________________</span>
            <span>Cachet de l'établissement</span>
          </p>
        </div>`;
      }).join('')}`;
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
            <button class="btn secondary" data-payslips>📄 Bulletins de paie</button>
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
          <thead><tr><th>Reçu</th><th>Date</th><th>Bénéficiaire</th><th>Nature</th><th>Mois</th><th>Payé par</th><th>Signature</th><th>Confirmation</th><th>Montant</th><th></th></tr></thead>
          <tbody>
            ${history.map((s) => `<tr>
              <td>${U.esc(s.receiptNo || '—')}</td>
              <td>${U.fmtDate(s.date)}</td>
              <td><b>${U.esc(s.personName)}</b> <small style="color:var(--muted)">${U.esc(s.position || '')}</small></td>
              <td><span class="badge ${s.payType === 'avance' ? 'warn' : 'ok'}">${U.esc(NATURES[s.payType] || 'Salaire mensuel')}</span></td>
              <td>${U.esc(s.month)}</td>
              <td>${U.esc(s.paidByName || '—')} <small style="color:var(--muted)">@${U.esc(s.paidBy || '')}</small></td>
              <td><small>✍️ ${U.esc(s.signedBy || '—')}</small></td>
              <td>${(() => {
                const n = (DB.notifications ? DB.notifications() : []).find((x) => x.salaryId === s.id);
                if (n && n.status === 'confirmed') return `<span class="badge ok">✅ ${U.esc(n.confirmedByName || '')}</span>`;
                if (n) return '<span class="badge warn">⏳ À confirmer</span>';
                return '<span class="badge muted">—</span>';
              })()}</td>
              <td style="font-weight:600">${U.fcfa(s.amount)}</td>
              <td><div class="actions-cell">
                <button class="btn small secondary" data-receipt="${s.id}">🧾 Reçu</button>
                <button class="btn small danger" data-del="${s.id}">🗑️</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="card empty"><div class="ico">💵</div><p>Aucun salaire versé pour l'instant.</p></div>`}`;

      view.querySelector('[name=fmonth]').addEventListener('change', render);
      view.querySelector('[data-payslips]').onclick = () => printPaySlips(month, render);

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
          U.guardDanger(`Supprimer le versement de ${U.fcfa(s.amount)} à ${s.personName} (reçu ${s.receiptNo || '—'}) ? Le montant sera recrédité sur la trésorerie.`, () => {
            db.salaries = db.salaries.filter((x) => x.id !== s.id);
            DB.save();
            U.toast('Versement supprimé — trésorerie recalculée', 'success');
            U.audit('Suppression', `Versement de salaire supprimé (${U.fcfa(s.amount)} à ${s.personName}, reçu ${s.receiptNo || '—'})`);
            render();
          });
        };
      });
    }

    render();
  };
  Views.salaries.printReceipt = printSalaryReceipt;
})();

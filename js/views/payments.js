/* Vue : Paiements (scolarité en FCFA, reçus, suivi des impayés) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const PAY_TYPES = [
    ['scolarite', 'Scolarité'],
    ['inscription', 'Inscription'],
    ['cantine', 'Cantine'],
    ['transport', 'Transport'],
    ['uniforme', 'Uniforme'],
    ['autre', 'Autre']
  ];

  function paymentForm(onDone) {
    const d = DB.load();
    const activeStudents = () => d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé');
    const byName = (a, b) => U.studentName(a).localeCompare(U.studentName(b), 'fr');
    const firstClass = d.classes.length ? d.classes[0].id : '';
    const studentsOf = (classId) => activeStudents().filter((s) => s.classId === classId).sort(byName);

    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Classe *', `<select name="classId" required>
              ${d.classes.map((c) => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('')}
            </select>`)}
          ${U.fieldHTML('Élève *', `<select name="studentId" required>
              ${studentsOf(firstClass).map((s) => `<option value="${s.id}">${U.esc(U.studentName(s))}</option>`).join('')}
            </select>`)}
          ${U.fieldHTML('Type *', `<select name="type">${PAY_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`)}
          ${U.fieldHTML('Trimestre', `<select name="term">${d.settings.terms.map((t, i) => `<option value="${i + 1}">${U.esc(t)}</option>`).join('')}</select>`)}
          ${U.fieldHTML('Montant (FCFA) *', `<input name="amount" type="number" min="0" step="100" required placeholder="45000">`)}
          ${U.fieldHTML('Date *', `<input name="date" type="date" required value="${U.todayISO()}">`)}
          ${U.fieldHTML('Mode de paiement', `<select name="method">
              ${['espèces', 'Orange Money', 'Moov Money', 'Wave', 'chèque', 'virement'].map((m) => `<option>${m}</option>`).join('')}
            </select>`)}
        </div>
        ${U.fieldHTML('Note', `<textarea name="note" rows="2" placeholder="Mensualité de décembre, reste 20 000 FCFA…"></textarea>`)}
        <div class="form-actions">
          <button class="btn" type="submit">💵 Encaisser & imprimer le reçu</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);

    const classSel = box.querySelector('[name=classId]');
    const studSel = box.querySelector('[name=studentId]');
    const refreshStudents = () => {
      const list = studentsOf(classSel.value);
      studSel.innerHTML = list.length
        ? list.map((s) => `<option value="${s.id}">${U.esc(U.studentName(s))}</option>`).join('')
        : '<option value="">Aucun élève dans cette classe</option>';
      if (!list.length) studSel.value = '';
    };
    classSel.addEventListener('change', refreshStudents);

    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.amount = Number(data.amount);
      data.term = Number(data.term);
      const db = DB.load();
      /* Verrou anti-doublon : même élève, même date, même montant déjà encaissé */
      const dup = db.payments.find((p) => p.studentId === data.studentId && p.date === data.date && Number(p.amount) === data.amount);
      const doSave = () => {
        data.receiptNo = DB.nextReceiptNo();
        const db2 = DB.load();
        db2.payments.push({ id: DB.uid('p'), ...data });
        DB.save();
        U.toast(`Paiement de ${U.fcfa(data.amount)} encaissé (reçu ${data.receiptNo})`, 'success');
        U.audit('Paiement', `Encaissement ${U.fcfa(data.amount)} (reçu ${data.receiptNo}) — ${U.studentName(U.studentById(data.studentId)) || 'élève inconnu'}`);
        U.closeModal();
        onDone();
        printReceipt(db2.payments[db2.payments.length - 1].id, onDone);
      };
      if (dup) {
        U.confirmDialog(`⚠️ Un paiement identique (${U.fcfa(data.amount)} le ${U.fmtDate(data.date)}) existe déjà pour cet élève. S'agit-il d'un versement supplémentaire ? Confirmez pour encaisser quand même.`, doSave);
        return;
      }
      doSave();
    });
    U.openModal('Encaisser un paiement', box);
  }

  function printReceipt(paymentId, backFn) {
    const p = DB.load().payments.find((x) => x.id === paymentId);
    if (!p) return;
    const st = U.studentById(p.studentId);
    const d = DB.load();
    const typeLabel = (PAY_TYPES.find(([v]) => v === p.type) || [null, p.type])[1];

    const view = document.getElementById('view');
    const paidAll = U.paidForStudent(p.studentId);
    const dueAll = st ? U.dueForStudent(st) : 0;
    const restAll = Math.max(0, dueAll - paidAll);
    const nt = st ? U.nextTranche(st) : null;
    view.innerHTML = `
      <div class="page-head no-print">
        <h2>Reçu ${U.esc(p.receiptNo)}</h2>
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
        <h4 style="text-align:center">REÇU DE PAIEMENT N° ${U.esc(p.receiptNo)}</h4>
        <div class="table-wrap" style="box-shadow:none"><table>
          <tbody>
            <tr><td>Élève</td><td><b>${U.esc(U.studentName(st))}</b></td></tr>
            <tr><td>Matricule</td><td>${U.esc(st ? st.matricule : '—')}</td></tr>
            <tr><td>Classe</td><td>${U.esc((U.classById(st ? st.classId : null) || {}).name || '—')}</td></tr>
            <tr><td>Objet</td><td>${U.esc(typeLabel)}</td></tr>
            <tr><td>Période</td><td>${U.esc(d.settings.terms[p.term - 1] || '—')}</td></tr>
            <tr><td>Date</td><td>${U.fmtDate(p.date)}</td></tr>
            <tr><td>Mode</td><td>${U.esc(p.method || '—')}</td></tr>
            <tr><td><b>Montant payé</b></td><td><b style="font-size:16px">${U.fcfa(p.amount)}</b></td></tr>
            <tr><td>Scolarité (cumul)</td><td>Payé : ${U.fcfa(paidAll)} — Reste : <b>${U.fcfa(restAll)}</b></td></tr>
            ${nt ? `<tr><td>Prochaine échéance</td><td>${U.esc(nt.name)} : ${U.fcfa(nt.amount)} avant le ${U.fmtDate(nt.dueDate)}</td></tr>` : ''}
          </tbody>
        </table></div>
        ${p.note ? `<p style="margin-top:10px;font-size:12.5px;color:var(--muted)">${U.esc(p.note)}</p>` : ''}
        <p style="margin-top:14px;font-size:12px;color:var(--muted);text-align:right">Le comptable — ${U.fmtDate(U.todayISO())}</p>
      </div>`;
    view.querySelector('[data-back]').onclick = backFn;
    view.querySelector('[data-print]').onclick = () => window.print();
  }

  Views.payments = function (view) {
    const d = DB.load();

    function render() {
      const classFilter = (view.querySelector('[name=fclass]') || {}).value || '';
      const onlyUnpaid = (view.querySelector('[name=funpaid]') || {}).checked || false;
      const monthFilter = (view.querySelector('[name=fmonth]') || {}).value || '';

      const rows = [...d.payments]
        .filter((p) => !monthFilter || U.monthKey(p.date) === monthFilter)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const shown = rows.filter((p) => {
        if (classFilter) {
          const st = U.studentById(p.studentId);
          if (!st || st.classId !== classFilter) return false;
        }
        return true;
      });
      const total = shown.reduce((a, p) => a + (Number(p.amount) || 0), 0);

      let debtors = d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé')
        .map((s) => ({ s, due: U.dueForStudent(s), balance: U.dueForStudent(s) - U.paidForStudent(s.id), stt: U.paymentStatus(s), nt: U.nextTranche(s) }))
        .filter((r) => r.balance > 0)
        .sort((a, b) => b.balance - a.balance);
      if (classFilter) debtors = debtors.filter((r) => r.s.classId === classFilter);

      view.innerHTML = `
        <div class="page-head">
          <h2>Paiements</h2>
          <div class="actions">
            <button class="btn" id="btn-add">＋ Encaisser un paiement</button>
            <button class="btn danger" id="btn-expense">💸 Enregistrer un décaissement</button>
          </div>
        </div>

        <div class="grid-stats">
          <div class="stat"><div class="ico ${U.treasuryBalance() >= 0 ? 'green' : 'red'}">🏦</div><div><div class="val" style="font-size:15px">${U.fcfa(U.treasuryBalance())}</div><div class="lbl">Solde trésorerie (mis à jour automatiquement)</div></div></div>
          <div class="stat"><div class="ico green">💰</div><div><div class="val" style="font-size:15px">${U.fcfa(total)}</div><div class="lbl">${shown.length} paiement(s) affiché(s)</div></div></div>
          <div class="stat"><div class="ico red">⚠️</div><div><div class="val">${debtors.length}</div><div class="lbl">Élèves avec solde impayé</div></div></div>
          <div class="stat"><div class="ico red">💸</div><div><div class="val" style="font-size:15px">${U.fcfa(debtors.reduce((a, r) => a + r.balance, 0))}</div><div class="lbl">Total impayé</div></div></div>
        </div>

        <div class="filters">
          <select name="fclass"><option value="">Toutes les classes</option>${U.selectOptions(d.classes, 'id', (c) => c.name, classFilter)}</select>
          <input type="month" name="fmonth" value="${U.esc(monthFilter)}">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" name="funpaid" ${onlyUnpaid ? 'checked' : ''}> Impayés uniquement</label>
        </div>

        ${shown.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Reçu</th><th>Date</th><th>Élève</th><th>Type</th><th>Mode</th><th>Montant</th><th></th></tr></thead>
          <tbody>
            ${shown.map((p) => {
              const st = U.studentById(p.studentId);
              const typeLabel = (PAY_TYPES.find(([v]) => v === p.type) || [null, p.type])[1];
              return `<tr>
                <td>${U.esc(p.receiptNo || '—')}</td>
                <td>${U.fmtDate(p.date)}</td>
                <td><b>${U.esc(U.studentName(st))}</b></td>
                <td><span class="badge info">${U.esc(typeLabel)}</span></td>
                <td>${U.esc(p.method || '—')}</td>
                <td style="font-weight:600">${U.fcfa(p.amount)}</td>
                <td><div class="actions-cell">
                  <button class="btn small secondary" data-receipt="${p.id}">🧾 Reçu</button>
                  <button class="btn small danger" data-del="${p.id}">🗑️</button>
                </div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>` : `<div class="card empty"><div class="ico">💳</div><p>Aucun paiement pour ce filtre.</p></div>`}

        <div class="page-head" style="margin-top:26px">
          <h2>Suivi des impayés</h2>
          <div class="actions">
            ${debtors.length ? `<button class="btn secondary" id="btn-export-unpaid">⬇️ CSV</button>
            <button class="btn" id="btn-remind-all">📤 Relance groupée WhatsApp</button>` : ''}
            ${(d.reminders || []).length ? `<button class="btn secondary" id="btn-remind-history">🕘 Historique des relances (${d.reminders.length})</button>` : ''}
          </div>
        </div>
        ${debtors.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Élève</th><th>Classe</th><th>Téléphone tuteur</th><th>Dû à ce jour</th><th>Reste</th><th>Prochaine échéance</th><th>Statut</th><th>Relance</th></tr></thead>
          <tbody>
            ${debtors.map((r) => `<tr>
              <td><b>${U.esc(U.studentName(r.s))}</b>${U.aidLabel(r.s) ? ` <span class="badge warn" title="Prise en charge">🎓</span>` : ''}</td>
              <td>${U.esc((U.classById(r.s.classId) || {}).name || '—')}</td>
              <td>${U.esc(r.s.phone || '—')}</td>
              <td>${U.fcfa(r.due)}</td>
              <td><span class="badge danger">${U.fcfa(r.balance)}</span></td>
              <td>${r.nt ? `<b>${U.esc(r.nt.name)}</b> ${U.fcfa(r.nt.amount)}<br><span style="font-size:12px;color:var(--muted)">avant le ${U.fmtDate(r.nt.dueDate)}</span>` : '—'}</td>
              <td><span class="badge ${r.stt.cls}">${U.esc(r.stt.label)}</span></td>
              <td><button class="btn small" data-remind="${r.s.id}" ${r.s.phone ? '' : 'disabled title="Aucun téléphone tuteur"'}>📤 Relance</button></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="card empty"><div class="ico">🎉</div><p>Tous les élèves sont à jour de paiement.</p></div>`}

        <div class="page-head" style="margin-top:26px">
          <h2>💸 Décaissements (dépenses)</h2>
        </div>
        ${(d.expenses || []).length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th>Montant</th><th></th></tr></thead>
          <tbody>
            ${d.expenses.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((x) => `<tr>
              <td>${U.fmtDate(x.date)}</td>
              <td><b>${U.esc(x.label)}</b></td>
              <td><span class="badge muted">${U.esc(x.category || '—')}</span></td>
              <td style="font-weight:600;color:var(--danger)">${U.fcfa(x.amount)}</td>
              <td><button class="btn small danger" data-xdel="${x.id}">🗑️</button></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="card empty"><div class="ico">💸</div><p>Aucun décaissement enregistré. Chaque décaissement est déduit automatiquement du solde.</p></div>`}`;

      view.querySelector('#btn-add').onclick = () => paymentForm(render);
      view.querySelector('#btn-expense').onclick = () => expenseForm(render);
      view.querySelectorAll('[data-xdel]').forEach((b) => {
        b.onclick = () => {
          const x = d.expenses.find((e) => e.id === b.dataset.xdel);
          U.guardDanger(`Supprimer le décaissement « ${x.label} » (${U.fcfa(x.amount)}) ? Le solde sera recalculé.`, () => {
            const db = DB.load();
            db.expenses = db.expenses.filter((e) => e.id !== x.id);
            DB.save();
            U.audit('Suppression', `Décaissement supprimé : ${x.label} (${U.fcfa(x.amount)})`);
            U.toast('Décaissement supprimé — solde recalculé', 'success');
            render();
          });
        };
      });

      view.querySelectorAll('[data-receipt]').forEach((b) => {
        b.onclick = () => printReceipt(b.dataset.receipt, render);
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const p = d.payments.find((x) => x.id === b.dataset.del);
          U.guardDanger(`Supprimer le paiement de ${U.fcfa(p.amount)} (reçu ${p.receiptNo || '—'}) ?`, () => {
            const db = DB.load();
            db.payments = db.payments.filter((x) => x.id !== p.id);
            DB.save();
            U.toast('Paiement supprimé', 'success');
            U.audit('Suppression', `Paiement supprimé (reçu ${p.receiptNo || '—'}, ${U.fcfa(p.amount)})`);
            render();
          });
        };
      });
      view.querySelectorAll('[data-remind]').forEach((b) => {
        b.onclick = () => {
          const rem = U.paymentReminder(b.dataset.remind);
          if (!rem) return;
          if (!U.openWhatsApp(rem.phone, rem.msg)) {
            U.toast('Aucun numéro de téléphone tuteur pour cet élève', 'error');
            return;
          }
          U.logReminder(b.dataset.remind, rem.balance);
          U.toast('Relance WhatsApp préparée — appuyez sur Envoyer', 'success');
        };
      });

      const remindAll = view.querySelector('#btn-remind-all');
      if (remindAll) remindAll.onclick = () => remindAllModal();

      const remindHist = view.querySelector('#btn-remind-history');
      if (remindHist) remindHist.onclick = () => remindHistoryModal();

      const expUnpaid = view.querySelector('#btn-export-unpaid');
      if (expUnpaid) expUnpaid.onclick = () => {
        const d2 = DB.load();
        const rows = [['Élève', 'Matricule', 'Classe', 'Tuteur', 'Téléphone', 'Dû à ce jour', 'Payé', 'Reste', 'Prochaine échéance', 'Statut']];
        d2.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé')
          .map((s) => ({ s, due: U.dueForStudent(s), paid: U.paidForStudent(s.id), nt: U.nextTranche(s), stt: U.paymentStatus(s) }))
          .map((r) => ({ ...r, balance: r.due - r.paid }))
          .filter((r) => r.balance > 0)
          .sort((a, b) => b.balance - a.balance)
          .forEach((r) => rows.push([
            U.studentName(r.s), r.s.matricule || '', (U.classById(r.s.classId) || {}).name || '',
            r.s.guardianName || '', r.s.phone || '', r.due, r.paid, r.balance,
            r.nt ? `${r.nt.name} — ${r.nt.amount} F avant le ${r.nt.dueDate}` : '', r.stt.label
          ]));
        const csv = '\uFEFF' + rows.map((r) => r.map(U.csvEscape).join(';')).join('\r\n');
        U.downloadFile(`impayes-${U.todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
        U.audit('Export', 'Export CSV des impayés');
        U.toast('Export des impayés téléchargé', 'success');
      };

      view.querySelectorAll('.filters select, .filters input').forEach((f) => {
        f.addEventListener('change', render);
      });
    }

    /* Décaissement : toute sortie déduit automatiquement le solde de trésorerie */
    const EXPENSE_CATS = ['Fonctionnement', 'Électricité / Eau', 'Réparation', 'Fournitures', 'Transport', 'Cantine', 'Événement', 'Autre'];
    function expenseForm(render) {
      const box = U.el(`<div>
        <form>
          <div class="form-grid">
            ${U.fieldHTML('Libellé *', `<input name="label" required placeholder="Achat de craies, facture EDM…">`)}
            ${U.fieldHTML('Catégorie', `<select name="category">${EXPENSE_CATS.map((c) => `<option>${c}</option>`).join('')}</select>`)}
            ${U.fieldHTML('Montant (FCFA) *', `<input name="amount" type="number" min="0" step="500" required>`)}
            ${U.fieldHTML('Date *', `<input name="date" type="date" required value="${U.todayISO()}">`)}
          </div>
          <p style="font-size:12.5px;color:var(--muted)">Ce décaissement sera déduit automatiquement du solde de trésorerie.</p>
          <div class="form-actions">
            <button class="btn danger" type="submit">💸 Enregistrer le décaissement</button>
            <button class="btn secondary" type="button" data-cancel>Annuler</button>
          </div>
        </form>
      </div>`);
      box.querySelector('[data-cancel]').onclick = U.closeModal;
      box.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        if (!U.guardWrite()) return;
        const data = Object.fromEntries(new FormData(e.target).entries());
        const db = DB.load();
        if (!db.expenses) db.expenses = [];
        const rec = {
          id: DB.uid('e'),
          label: data.label.trim(),
          category: data.category,
          amount: Number(data.amount) || 0,
          date: data.date
        };
        db.expenses.push(rec);
        DB.save();
        U.audit('Paiement', `Décaissement : ${rec.label} (${U.fcfa(rec.amount)})`);
        U.closeModal();
        U.toast(`Décaissement enregistré — solde mis à jour : ${U.fcfa(U.treasuryBalance())}`, 'success');
        render();
      });
      U.openModal('Enregistrer un décaissement', box);
    }

    /* Relance groupée : une fenêtre WhatsApp par famille, à envoyer une par une */
    function remindAllModal() {
      const d = DB.load();
      const allDebtors = d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé')
        .map((s) => ({ s, balance: U.dueForStudent(s) - U.paidForStudent(s.id) }))
        .filter((r) => r.balance > 0)
        .sort((a, b) => b.balance - a.balance);
      const box = U.el(`<div>
        <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
          ${allDebtors.length} famille(s) à relancer. Ouvrez et envoyez chaque message,
          puis passez au suivant — WhatsApp n'autorise pas l'envoi automatique en masse.
        </p>
        <div class="field" style="margin-bottom:10px">
          <label style="font-size:12.5px;font-weight:600">Filtrer par classe</label>
          <select id="remind-class"><option value="">Toutes les classes</option>${U.selectOptions(d.classes, 'id', (c) => c.name, '')}</select>
        </div>
        <div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Élève</th><th>Classe</th><th>Solde</th><th></th></tr></thead>
          <tbody>
            ${allDebtors.map((r) => `<tr data-row="${r.s.id}" data-class="${r.s.classId || ''}">
              <td><b>${U.esc(U.studentName(r.s))}</b></td>
              <td>${U.esc((U.classById(r.s.classId) || {}).name || '—')}</td>
              <td><span class="badge danger">${U.fcfa(r.balance)}</span></td>
              <td>${r.s.phone
                ? `<button class="btn small" data-send="${r.s.id}">📤 Envoyer</button>`
                : '<span class="badge muted">Pas de téléphone</span>'}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
        <div class="form-actions">
          <button class="btn secondary" id="btn-remind-copy">📋 Copier tous les messages</button>
          <button class="btn secondary" data-close>Fermer</button>
        </div>
      </div>`);
      box.querySelector('[data-close]').onclick = U.closeModal;
      box.querySelector('#remind-class').onchange = (e) => {
        const v = e.target.value;
        box.querySelectorAll('tr[data-row]').forEach((tr) => {
          tr.style.display = (!v || tr.dataset.class === v) ? '' : 'none';
        });
      };
      const copyAll = box.querySelector('#btn-remind-copy');
      if (copyAll) copyAll.onclick = () => {
        const visible = allDebtors.filter((r) => r.s.phone);
        if (!visible.length) { U.toast('Aucun message à copier', 'error'); return; }
        const txt = visible.map((r) => U.paymentReminder(r.s.id).msg).join('\n\n──────────\n\n');
        const done = () => U.toast(`${visible.length} message(s) copié(s) — collez-les dans WhatsApp`, 'success');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopy(txt, done));
        } else fallbackCopy(txt, done);
      };
      function fallbackCopy(txt, done) {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { U.toast('Copie impossible sur cet appareil', 'error'); }
        document.body.removeChild(ta);
      }
      box.querySelectorAll('[data-send]').forEach((b) => {
        b.onclick = () => {
          const rem = U.paymentReminder(b.dataset.send);
          if (!rem || !U.openWhatsApp(rem.phone, rem.msg)) return;
          U.logReminder(b.dataset.send, rem.balance);
          b.textContent = '✅ Préparé';
          b.disabled = true;
          const row = box.querySelector(`tr[data-row="${b.dataset.send}"]`);
          if (row) row.style.opacity = '.55';
        };
      });
      U.openModal('Relance groupée WhatsApp', box);
    }

    function remindHistoryModal() {
      const hist = U.reminderHistory();
      const weekAgo = Date.now() - 7 * 86400000;
      const weekCount = hist.filter((r) => new Date(r.at).getTime() >= weekAgo).length;
      const box = U.el(`<div>
        <p style="font-size:13px;color:var(--muted);margin-bottom:12px">
          ${hist.length} relance(s) enregistrée(s) sur cet appareil — dont <b>${weekCount} cette semaine</b>.
          Une relance est comptée quand vous cliquez sur « Envoyer » ou « Relance » (les 200 dernières sont conservées).
        </p>
        ${hist.length ? `<div class="table-wrap" style="box-shadow:none"><table>
          <thead><tr><th>Date</th><th>Élève</th><th>Reste à payer</th><th>Envoyé par</th></tr></thead>
          <tbody>
            ${hist.slice(0, 50).map((r) => `<tr>
              <td style="white-space:nowrap">${new Date(r.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
              <td><b>${U.esc(r.name)}</b></td>
              <td><span class="badge danger">${U.fcfa(r.balance)}</span></td>
              <td>${U.esc(r.by || '—')}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : '<div class="card empty"><div class="ico">📭</div><p>Aucune relance envoyée pour le moment.</p></div>'}
        <div class="form-actions"><button class="btn secondary" data-close>Fermer</button></div>
      </div>`);
      box.querySelector('[data-close]').onclick = U.closeModal;
      U.openModal('Historique des relances WhatsApp', box);
    }

    render();
  };
})();

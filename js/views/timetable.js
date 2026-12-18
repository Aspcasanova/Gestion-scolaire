/* Vue : Emploi du temps */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];

  function slotForm(classId, onDone) {
    const d = DB.load();
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Jour', `<select name="day">${DAYS.map((x) => `<option>${x}</option>`).join('')}</select>`)}
          ${U.fieldHTML('Heure début', `<input name="start" type="time" required value="08:00">`)}
          ${U.fieldHTML('Heure fin', `<input name="end" type="time" required value="10:00">`)}
          ${U.fieldHTML('Matière *', `<select name="subjectId" required>${U.selectOptions(d.subjects, 'id', (s) => s.name)}</select>`)}
          ${U.fieldHTML('Enseignant', `<select name="teacherId"><option value="">— Aucun —</option>${U.selectOptions(d.teachers, 'id', (t) => `${t.lastName} ${t.firstName}`)}</select>`)}
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">Ajouter le créneau</button>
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
      db.timetable.push({ id: DB.uid('tt'), classId, ...data });
      DB.save();
      U.toast('Créneau ajouté', 'success');
      U.audit('Modification', `Emploi du temps : créneau ajouté`);
      U.closeModal();
      onDone();
    });
    U.openModal('Nouveau créneau', box);
  }

  Views.timetable = function (view) {
    const d = DB.load();

    function render() {
      const classId = (view.querySelector('[name=fclass]') || {}).value || (d.classes[0] || {}).id || '';
      const slots = d.timetable.filter((s) => s.classId === classId);

      const cells = {};
      slots.forEach((s) => {
        const key = s.day + '|' + s.start;
        const sub = U.subjectById(s.subjectId);
        const t = U.teacherById(s.teacherId);
        cells[key] = { sub, t, id: s.id, end: s.end };
      });
      const times = [...new Set(slots.map((s) => s.start))].sort();

      view.innerHTML = `
        <div class="page-head">
          <h2>Emploi du temps</h2>
          <div class="actions">
            <button class="btn secondary no-print" data-print>🖨️ Imprimer</button>
            <button class="btn no-print" id="btn-add-slot" ${classId ? '' : 'disabled'}>＋ Ajouter un créneau</button>
          </div>
        </div>
        <div class="filters">
          <select name="fclass">${U.selectOptions(U.allowedClasses(), 'id', (c) => c.name, classId)}</select>
        </div>
        ${classId && slots.length ? `
        <div class="card timetable">
          <table>
            <thead><tr><th>Heure</th>${DAYS.map((x) => `<th>${x}</th>`).join('')}</tr></thead>
            <tbody>
              ${times.map((tm) => {
                const c0 = cells[DAYS[0] + '|' + tm];
                return `<tr>
                  <td><b>${U.esc(tm)}${c0 ? '–' + U.esc(c0.end) : ''}</b></td>
                  ${DAYS.map((day) => {
                    const c = cells[day + '|' + tm];
                    return c
                      ? `<td class="slot"><b>${U.esc(c.sub ? c.sub.name : '?')}</b><br><small>${U.esc(c.t ? c.t.lastName : '')}</small> <button class="btn small danger no-print" data-slot="${c.id}" title="Supprimer">✕</button></td>`
                      : '<td></td>';
                  }).join('')}
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : `<div class="card empty"><div class="ico">🕐</div><p>Aucun créneau défini pour cette classe.</p></div>`}`;

      view.querySelector('[name=fclass]').addEventListener('change', render);
      const addBtn = view.querySelector('#btn-add-slot');
      if (classId) addBtn.onclick = () => slotForm(classId, render);
      view.querySelectorAll('[data-slot]').forEach((b) => {
        b.onclick = () => {
          const db = DB.load();
          db.timetable = db.timetable.filter((s) => s.id !== b.dataset.slot);
          DB.save();
          U.toast('Créneau supprimé', 'success');
          U.audit('Modification', `Emploi du temps : créneau supprimé`);
          render();
        };
      });
      const printBtn = view.querySelector('[data-print]');
      if (printBtn) printBtn.onclick = () => window.print();
    }

    render();
  };
})();

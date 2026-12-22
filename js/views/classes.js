/* Vue : Classes & Matières */
(function () {
  'use strict';

  window.Views = window.Views || {};

  /* Structure pédagogique malienne : cycles officiels.
     Les anciens niveaux (Primaire, Collège, Lycée) restent acceptés et
     conservés pour les classes déjà créées (migration douce). */
  const LEVELS = ['Préscolaire', 'Fondamental 1 (1ᵉʳ–6ᵉ an)', 'Fondamental 2 (7ᵉ–9ᵉ an)', 'Secondaire (10ᵉ–12ᵉ an)'];
  const LEGACY_LEVELS = ['Préscolaire', 'Primaire', 'Collège', 'Lycée'];
  const EXAMS = ['', 'DEF', 'BAC'];
  const levelExam = (lv) => (String(lv || '').includes('Fondamental 2') ? 'DEF' : (String(lv || '').includes('Secondaire') ? 'BAC' : ''));

  function levelOptions(current) {
    const legacy = current && LEVELS.includes(current) === false && LEGACY_LEVELS.includes(current);
    const list = legacy ? LEVELS.concat([current]) : LEVELS;
    return list.map((l) => `<option ${current === l ? 'selected' : ''}>${l}</option>`).join('');
  }

  function classForm(c, onDone) {
    const d = DB.load();
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Nom de la classe *', `<input name="name" required placeholder="6e A" value="${U.esc(c && c.name)}">`)}
          ${U.fieldHTML('Niveau', `<select name="level" id="sel-level">
              ${levelOptions(c && c.level)}
            </select>`)}
          ${U.fieldHTML('Examen final', `<select name="exam">
              ${EXAMS.map((x) => `<option value="${x}" ${(c && c.exam) === x ? 'selected' : ''}>${x || '— Aucun —'}</option>`).join('')}
            </select>`)}
          ${U.fieldHTML('Frais mensuels (FCFA)', `<input name="fee" type="number" min="0" step="500" required value="${c ? c.fee : ''}">`)}
          ${U.fieldHTML('Enseignant principal', `<select name="mainTeacherId">
              <option value="">— Aucun —</option>
              ${U.selectOptions(d.teachers, 'id', (t) => `${t.lastName} ${t.firstName}`, c && c.mainTeacherId)}
            </select>`)}
        </div>
        <p style="font-size:12.5px;color:var(--muted)">L'examen final (DEF pour le Fondamental 2, BAC pour le Secondaire) est pré-rempli selon le niveau.</p>
        <div class="form-actions">
          <button class="btn" type="submit">${c ? 'Enregistrer' : 'Créer la classe'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('#sel-level').addEventListener('change', (e) => {
      const exam = box.querySelector('[name=exam]');
      if (levelExam(e.target.value)) exam.value = levelExam(e.target.value);
    });
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!c && !U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.fee = Number(data.fee) || 0;
      const db = DB.load();
      if (c) { Object.assign(c, data); U.toast('Classe mise à jour', 'success'); U.audit('Modification', `Classe ${data.name} mise à jour`); }
      else { db.classes.push({ id: DB.uid('c'), schedule: [], ...data }); U.toast('Classe créée', 'success'); U.audit('Création', `Classe ${data.name} créée`); }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(c ? 'Modifier la classe' : 'Nouvelle classe', box);
  }

  /* Échéancier de frais : tranches nommées avec montants et dates limites.
     Sans échéancier, le dû reste calculé sur les frais mensuels (compatibilité). */
  function scheduleForm(cls, onDone) {
    const d = DB.load();
    function rowsHTML() {
      const sched = Array.isArray(cls.schedule) ? cls.schedule : [];
      if (!sched.length) return `<p style="font-size:13px;color:var(--muted)">Aucune tranche. Ajoutez des tranches pour suivre les échéances ; sinon le dû reste « frais mensuels × 9 ».</p>`;
      return `<div class="table-wrap" style="box-shadow:none"><table>
        <thead><tr><th>Tranche</th><th>Montant (FCFA)</th><th>Date limite</th><th>Ouverte aux inscrits avant le</th><th></th></tr></thead>
        <tbody>${sched.map((t, i) => `<tr>
          <td><input data-tf="name" data-i="${i}" value="${U.esc(t.name || '')}" placeholder="1ʳᵉ tranche" style="width:130px"></td>
          <td><input data-tf="amount" data-i="${i}" type="number" min="0" step="500" value="${Number(t.amount) || 0}" style="width:110px"></td>
          <td><input data-tf="dueDate" data-i="${i}" type="date" value="${U.esc(t.dueDate || '')}"></td>
          <td><input data-tf="fromDate" data-i="${i}" type="date" value="${U.esc(t.fromDate || '')}" title="Laisser vide = s'applique à tous les élèves"></td>
          <td><button class="btn small danger" data-trm="${i}">🗑️</button></td>
        </tr>`).join('')}</tbody>
      </table></div>`;
    }
    const box = U.el(`<div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:10px">
        Découpez la scolarité de la classe <b>${U.esc(cls.name)}</b> (${U.fcfa(cls.fee || 0)}/mois) en tranches.
        La colonne « inscrits avant le » est facultative : un élève arrivé après cette date ne paie pas la tranche.
      </p>
      <div id="sched-rows">${rowsHTML()}</div>
      <div class="form-actions" style="justify-content:flex-start;margin:10px 0">
        <button class="btn secondary small" id="btn-add-tranche">＋ Ajouter une tranche</button>
      </div>
      <div class="form-actions">
        <button class="btn" id="btn-sched-save">💾 Enregistrer l'échéancier</button>
        <button class="btn secondary" type="button" data-cancel>Fermer</button>
      </div>
    </div>`);

    function readRows() {
      const inputs = box.querySelectorAll('[data-tf]');
      const list = [];
      inputs.forEach((inp) => {
        const i = Number(inp.dataset.i);
        list[i] = list[i] || { name: '', amount: 0, dueDate: '', fromDate: '' };
        list[i][inp.dataset.tf === 'amount' ? 'amount' : inp.dataset.tf] = inp.value;
      });
      return list.filter(Boolean).filter((t) => t.name || Number(t.amount) > 0)
        .map((t) => ({ id: t.id || DB.uid('tr'), name: t.name || 'Tranche', amount: Number(t.amount) || 0, dueDate: t.dueDate || '', fromDate: t.fromDate || '' }));
    }
    function refresh() {
      box.querySelector('#sched-rows').innerHTML = rowsHTML();
      bindRows();
    }
    function bindRows() {
      box.querySelectorAll('[data-trm]').forEach((b) => {
        b.onclick = () => {
          const list = readRows();
          list.splice(Number(b.dataset.trm), 1);
          cls.schedule = list;
          refresh();
        };
      });
    }
    box.querySelector('#btn-add-tranche').onclick = () => {
      const list = readRows();
      list.push({ id: DB.uid('tr'), name: `Tranche ${list.length + 1}`, amount: cls.fee ? Math.round((cls.fee * 9) / 3 / 500) * 500 : 0, dueDate: '', fromDate: '' });
      cls.schedule = list;
      refresh();
    };
    bindRows();
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('#btn-sched-save').onclick = () => {
      if (!U.guardWrite()) return;
      const db = DB.load();
      const target = db.classes.find((x) => x.id === cls.id);
      if (target) target.schedule = readRows();
      DB.save();
      U.audit('Modification', `Échéancier de la classe ${target.name} : ${target.schedule.length} tranche(s)`);
      U.toast('Échéancier enregistré', 'success');
      U.closeModal();
      onDone();
    };
    U.openModal(`📅 Échéancier — ${cls.name}`, box);
  }

  function subjectForm(s, onDone) {
    const box = U.el(`<div>
      <form>
        <div class="form-grid">
          ${U.fieldHTML('Matière *', `<input name="name" required placeholder="Mathématiques" value="${U.esc(s && s.name)}">`)}
          ${U.fieldHTML('Coefficient', `<input name="coefficient" type="number" min="1" max="10" required value="${s ? s.coefficient : 1}">`)}
        </div>
        <div class="form-actions">
          <button class="btn" type="submit">${s ? 'Enregistrer' : 'Ajouter'}</button>
          <button class="btn secondary" type="button" data-cancel>Annuler</button>
        </div>
      </form>
    </div>`);
    box.querySelector('[data-cancel]').onclick = U.closeModal;
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!s && !U.guardWrite()) return;
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.coefficient = Number(data.coefficient) || 1;
      const db = DB.load();
      if (s) { Object.assign(s, data); U.toast('Matière mise à jour', 'success'); U.audit('Modification', `Matière ${data.name} mise à jour`); }
      else { db.subjects.push({ id: DB.uid('s'), ...data }); U.toast('Matière ajoutée', 'success'); U.audit('Création', `Matière ${data.name} ajoutée`); }
      DB.save();
      U.closeModal();
      onDone();
    });
    U.openModal(s ? 'Modifier la matière' : 'Nouvelle matière', box);
  }

  Views.classes = function (view) {
    const d = DB.load();

    function render() {
      view.innerHTML = `
        <div class="page-head">
          <h2>Classes (${d.classes.length})</h2>
          <div class="actions"><button class="btn" id="btn-add-class">＋ Créer une classe</button></div>
        </div>
        ${d.classes.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Classe</th><th>Niveau</th><th>Effectif</th><th>Frais mensuels</th><th>Échéancier</th><th>Prof. principal</th><th></th></tr></thead>
          <tbody>
            ${d.classes.map((c) => {
              const t = U.teacherById(c.mainTeacherId);
              const nb = Array.isArray(c.schedule) ? c.schedule.length : 0;
              return `<tr>
                <td><b>${U.esc(c.name)}</b>${c.exam ? ` <span class="badge warn">${U.esc(c.exam)}</span>` : ''}</td>
                <td><span class="badge info">${U.esc(c.level)}</span></td>
                <td>${U.studentsOfClass(c.id).length} élèves</td>
                <td>${U.fcfa(c.fee)}</td>
                <td>${nb ? `<span class="badge ok">📅 ${nb} tranche(s)</span>` : '<span class="badge muted">—</span>'}</td>
                <td>${t ? U.esc(t.lastName + ' ' + t.firstName) : '—'}</td>
                <td><div class="actions-cell">
                  <button class="btn small secondary" data-sched="${c.id}" title="Échéancier des frais">📅</button>
                  <button class="btn small secondary" data-edit="${c.id}">✏️</button>
                  <button class="btn small danger" data-del="${c.id}">🗑️</button>
                </div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">🏫</div><p>Aucune classe créée.</p></div>`}

        <div class="page-head" style="margin-top:26px">
          <h2>Matières (${d.subjects.length})</h2>
          <div class="actions"><button class="btn" id="btn-add-sub">＋ Ajouter une matière</button></div>
        </div>
        ${d.subjects.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Matière</th><th>Coefficient</th><th></th></tr></thead>
          <tbody>
            ${d.subjects.map((s) => `<tr>
              <td><b>${U.esc(s.name)}</b></td>
              <td><span class="badge muted">coef. ${s.coefficient || 1}</span></td>
              <td><div class="actions-cell">
                <button class="btn small secondary" data-sedit="${s.id}">✏️</button>
                <button class="btn small danger" data-sdel="${s.id}">🗑️</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `
        <div class="card empty"><div class="ico">📚</div><p>Aucune matière définie.</p></div>`}`;

      view.querySelector('#btn-add-class').onclick = () => classForm(null, render);
      view.querySelector('#btn-add-sub').onclick = () => subjectForm(null, render);
      view.querySelectorAll('[data-sched]').forEach((b) => {
        b.onclick = () => scheduleForm(d.classes.find((c) => c.id === b.dataset.sched), render);
      });
      view.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = () => classForm(d.classes.find((c) => c.id === b.dataset.edit), render);
      });
      view.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const c = d.classes.find((x) => x.id === b.dataset.del);
          const nb = U.studentsOfClass(c.id).length;
          U.confirmDialog(
            `Supprimer la classe ${c.name} ?` + (nb ? ` ${nb} élève(s) y sont inscrits et devront être réaffectés.` : ''),
            () => {
              const db = DB.load();
              db.classes = db.classes.filter((x) => x.id !== c.id);
              db.timetable = db.timetable.filter((s) => s.classId !== c.id);
              DB.save();
              U.toast('Classe supprimée', 'success');
              U.audit('Suppression', `Classe supprimée`);
              render();
            });
        };
      });
      view.querySelectorAll('[data-sedit]').forEach((b) => {
        b.onclick = () => subjectForm(d.subjects.find((s) => s.id === b.dataset.sedit), render);
      });
      view.querySelectorAll('[data-sdel]').forEach((b) => {
        b.onclick = () => {
          const s = d.subjects.find((x) => x.id === b.dataset.sdel);
          U.confirmDialog(`Supprimer la matière ${s.name} et toutes les notes associées ?`, () => {
            const db = DB.load();
            db.subjects = db.subjects.filter((x) => x.id !== s.id);
            db.grades = db.grades.filter((g) => g.subjectId !== s.id);
            db.timetable = db.timetable.filter((tt) => tt.subjectId !== s.id);
            DB.save();
            U.toast('Matière supprimée', 'success');
            U.audit('Suppression', `Matière supprimée`);
            render();
          });
        };
      });
    }

    render();
  };
})();

/* Vue : Cartes d'identité scolaires (couleurs personnalisables, photo, impression) */
(function () {
  'use strict';

  window.Views = window.Views || {};

  const PRESETS = [
    ['#0b7a3e', '#f4c430'],
    ['#1f618d', '#aed6f1'],
    ['#7d3c98', '#f5eef8'],
    ['#b9770e', '#fef5e7'],
    ['#c0392b', '#fdecea'],
    ['#212f3d', '#f4c430'],
    ['#117864', '#d1f2eb'],
    ['#884ea0', '#f4ecf7']
  ];

  function defaultColors() {
    return { primary: '#0b7a3e', secondary: '#f4c430' };
  }

  function cardColors() {
    const s = DB.load().settings;
    return {
      primary: s.idCardPrimary || defaultColors().primary,
      secondary: s.idCardSecondary || defaultColors().secondary
    };
  }

  function saveColors(primary, secondary) {
    const s = DB.load().settings;
    s.idCardPrimary = primary;
    s.idCardSecondary = secondary;
    DB.save();
  }

  function cardHTML(st, colors, showBack, backText) {
    const cls = U.classById(st.classId);
    const photo = st.photo
      ? `<img class="idcard-photo-img" src="${st.photo}" alt="Photo">`
      : `<span class="idcard-photo-init">${U.esc(U.initials(st.firstName, st.lastName))}</span>`;
    const back = showBack ? `
      <div class="idcard back" style="--card-primary:${colors.primary};--card-secondary:${colors.secondary}">
        <div class="idcard-band">
          <div class="idcard-school">${U.logoHTML(20)}${U.esc(DB.load().settings.schoolName)}</div>
          <div class="idcard-title">VERSO</div>
        </div>
        <div class="idcard-body" style="display:block;padding:10px 14px 4px">
          ${U.barcode39(st.matricule)}
          <div style="text-align:center;font-weight:800;letter-spacing:2px;font-size:11px;margin:2px 0 6px">${U.esc(st.matricule)}</div>
          <p class="idcard-rules">${U.esc(backText || '')}</p>
        </div>
        <div class="idcard-footer">
          <span>${U.esc(DB.load().settings.address)}</span>
          <span>${U.esc(DB.load().settings.phone)}</span>
        </div>
      </div>` : '';
    return `
      <div class="idcard-pair" data-student="${st.id}">
        <div class="idcard" style="--card-primary:${colors.primary};--card-secondary:${colors.secondary}">
        <div class="idcard-band">
          <div class="idcard-school">${U.logoHTML(20)}${U.esc(DB.load().settings.schoolName)}</div>
          <div class="idcard-motto">${U.esc(DB.load().settings.motto || '')}</div>
          <div class="idcard-title">CARTE D'IDENTITÉ SCOLAIRE</div>
        </div>
        <div class="idcard-body">
          <div class="idcard-photo">${photo}</div>
          <div class="idcard-info">
            <div class="idcard-name">${U.esc(U.studentName(st))}</div>
            <div class="idcard-row"><span>Matricule</span><b>${U.esc(st.matricule)}</b></div>
            <div class="idcard-row"><span>Classe</span><b>${U.esc(cls ? cls.name : '—')}</b></div>
            <div class="idcard-row"><span>Né(e) le</span><b>${U.fmtDate(st.birthDate)}</b></div>
            <div class="idcard-row"><span>Tuteur</span><b>${U.esc(st.guardianName || '—')}</b></div>
            <div class="idcard-row"><span>Tél.</span><b>${U.esc(st.phone || '—')}</b></div>
          </div>
        </div>
        <div class="idcard-footer">
          <span>Année scolaire ${U.esc(DB.load().settings.year)}</span>
          <span class="idcard-sign">Le Directeur</span>
        </div>
        </div>
        ${back}
      </div>`;
  }

  function askPhoto(studentId, rerender) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const size = 240;
          const ratio = Math.min(size / img.width, size / img.height, 1);
          canvas.width = Math.round(img.width * ratio);
          canvas.height = Math.round(img.height * ratio);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          const st = U.studentById(studentId);
          st.photo = canvas.toDataURL('image/jpeg', 0.82);
          DB.save();
          U.toast('Photo enregistrée', 'success');
          rerender();
        };
        img.onerror = () => U.toast('Image illisible', 'error');
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  Views.idcards = function (view) {
    const d = DB.load();

    function render() {
      const colors = cardColors();
      const classId = (view.querySelector('[name=fclass]') || {}).value || '';
      const studentId = (view.querySelector('[name=fstudent]') || {}).value || '';

      let students = d.students.filter((s) => s.status !== 'radié' && s.status !== 'diplômé');
      if (classId) students = students.filter((s) => s.classId === classId);
      if (studentId) students = students.filter((s) => s.id === studentId);
      students.sort((a, b) => (a.lastName + a.firstName).localeCompare(b.lastName + b.firstName, 'fr'));

      view.innerHTML = `
        <div class="page-head">
          <h2>Cartes d'identité scolaires (${students.length})</h2>
          <div class="actions no-print"><button class="btn" data-print>🖨️ Imprimer les cartes</button></div>
        </div>

        <div class="card no-print">
          <h3>🎨 Couleurs des cartes</h3>
          <div class="form-grid">
            ${U.fieldHTML('Couleur principale', `<input type="color" name="c-primary" value="${colors.primary}" style="height:42px;padding:4px">`)}
            ${U.fieldHTML('Couleur secondaire', `<input type="color" name="c-secondary" value="${colors.secondary}" style="height:42px;padding:4px">`)}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center">
            <span style="font-size:12.5px;color:var(--muted)">Palettes :</span>
            ${PRESETS.map((p, i) => `
              <button class="preset-btn" data-preset="${i}" title="Appliquer cette palette"
                style="background:linear-gradient(135deg, ${p[0]} 60%, ${p[1]} 60%)"></button>`).join('')}
          </div>
          <p style="font-size:12px;color:var(--muted);margin-top:10px">
            Les couleurs sont enregistrées et s'appliquent à toutes les cartes. Changez-les à volonté.
          </p>
          <div style="display:flex;align-items:center;gap:8px;margin-top:12px">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600">
              <input type="checkbox" name="showback" ${d.settings.showCardBack ? 'checked' : ''}> Afficher le verso (code-barres + règlement)
            </label>
          </div>
          <div class="field" style="margin-top:10px">
            <label>Texte du verso (règlement)</label>
            <textarea name="backtext" rows="3">${U.esc(d.settings.cardBackText || '')}</textarea>
          </div>
        </div>

        <div class="filters no-print">
          <select name="fclass">
            <option value="">Toutes les classes</option>
            ${U.selectOptions(d.classes, 'id', (c) => c.name, classId)}
          </select>
          <select name="fstudent">
            <option value="">Tous les élèves</option>
            ${[...d.students].filter((s) => !classId || s.classId === classId)
              .sort((a, b) => U.studentName(a).localeCompare(U.studentName(b), 'fr'))
              .map((s) => `<option value="${s.id}" ${s.id === studentId ? 'selected' : ''}>${U.esc(U.studentName(s))} — ${U.esc((U.classById(s.classId) || {}).name || '')}</option>`).join('')}
          </select>
        </div>

        ${students.length ? `
        <div class="idcards-grid" id="cards-grid">
          ${students.map((st) => cardHTML(st, colors, !!d.settings.showCardBack, d.settings.cardBackText)).join('')}
        </div>
        <div class="form-actions no-print" style="margin-top:6px">
          <button class="btn secondary" id="btn-print-cards">🖨️ Imprimer</button>
        </div>` : `
        <div class="card empty"><div class="ico">🪪</div><p>Aucun élève pour ce filtre.</p></div>`}`;

      view.querySelectorAll('[name=fclass], [name=fstudent]').forEach((sel) => {
        sel.addEventListener('change', render);
      });

      const cPrim = view.querySelector('[name=c-primary]');
      const cSec = view.querySelector('[name=c-secondary]');
      function applyColors() {
        saveColors(cPrim.value, cSec.value);
        view.querySelectorAll('.idcard').forEach((card) => {
          card.style.setProperty('--card-primary', cPrim.value);
          card.style.setProperty('--card-secondary', cSec.value);
        });
      }
      cPrim.addEventListener('input', applyColors);
      cSec.addEventListener('input', applyColors);
      cPrim.addEventListener('change', () => U.toast('Couleur enregistrée', 'success'));
      cSec.addEventListener('change', () => U.toast('Couleur enregistrée', 'success'));

      view.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [p, s] = PRESETS[Number(btn.dataset.preset)];
          cPrim.value = p;
          cSec.value = s;
          applyColors();
          U.toast('Palette appliquée', 'success');
        });
      });

      view.querySelectorAll('.idcard:not(.back)').forEach((card) => {
        card.addEventListener('click', () => askPhoto(card.closest('.idcard-pair').dataset.student, render));
      });

      const showBack = view.querySelector('[name=showback]');
      const backText = view.querySelector('[name=backtext]');
      function saveBack() {
        const s = DB.load().settings;
        s.showCardBack = showBack.checked;
        s.cardBackText = backText.value.trim();
        DB.save();
      }
      showBack.addEventListener('change', () => { saveBack(); U.toast('Verso ' + (showBack.checked ? 'activé' : 'désactivé'), 'success'); render(); });
      let backTimer = null;
      backText.addEventListener('input', () => {
        clearTimeout(backTimer);
        backTimer = setTimeout(() => { saveBack(); render(); }, 700);
      });

      const printBtn = view.querySelector('[data-print]') || view.querySelector('#btn-print-cards');
      if (printBtn) printBtn.addEventListener('click', () => window.print());
    }

    render();
  };
})();

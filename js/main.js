/* Point d'entrée : enregistrement du service worker et démarrage. */
(function () {
  'use strict';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((err) => {
        console.warn('Service worker non enregistré :', err);
      });
    });
  }

  function start() {
    const hash = location.hash.replace(/^#\/?/, '');
    if (DB.getSession()) {
      App.renderApp();
      App.navigate(hash || 'dashboard');
    } else if (hash === 'admin' || hash === 'super') {
      /* Portails accessibles sans session : #/admin, #/super */
      App.navigate(hash);
    } else {
      App.renderLogin();
    }
  }

  /* Écran de déverrouillage : chiffrement local activé et clé absente de la session. */
  function renderUnlock() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="login-screen">
        <div class="login-card" style="max-width:420px">
          <div class="logo">🔐</div>
          <h1>Application verrouillée</h1>
          <p class="sub">Les données de cet appareil sont chiffrées. Saisissez votre phrase secrète pour les déverrouiller.</p>
          <form id="unlock-form">
            <div class="field" style="margin-bottom:12px">
              <label>Phrase secrète</label>
              <input name="pass" type="password" required autocomplete="current-password">
            </div>
            <p id="unlock-err" style="color:var(--danger);font-size:12.5px;min-height:16px"></p>
            <button class="btn" style="width:100%;justify-content:center">🔓 Déverrouiller</button>
          </form>
          <p style="text-align:center;margin:12px 0 0"><a href="#" id="forgot" style="font-size:12px;color:var(--muted)">Phrase secrète oubliée ? Réinitialiser l'appareil (tout effacer)</a></p>
        </div>
      </div>`;
    const err = app.querySelector('#unlock-err');
    app.querySelector('#unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pass = String(new FormData(e.target).get('pass'));
      if (Sec.blockRemaining('unlock') > 0) {
        err.textContent = 'Trop de tentatives : réessayez dans ' + Sec.blockRemaining('unlock') + ' s.';
        return;
      }
      try {
        await DB.security.unlockStore(pass);
        Sec.clearFailures('unlock');
        start();
      } catch (ex) {
        Sec.registerFailure('unlock');
        err.textContent = ex.message + (Sec.blockRemaining('unlock') > 0 ? ' — bloqué ' + Sec.blockRemaining('unlock') + ' s.' : '');
      }
    });
    app.querySelector('#forgot').onclick = (e) => {
      e.preventDefault();
      if (confirm('⚠️ Sans la phrase secrète, les données ne peuvent pas être récupérées. Effacer TOUTES les données de cet appareil et repartir de zéro ?')) {
        DB.reset();
        location.reload();
      }
    };
  }

  window.addEventListener('DOMContentLoaded', () => {
    if (DB.security.needsUnlock()) renderUnlock();
    else start();
  });
})();

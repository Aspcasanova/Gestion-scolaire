/* Point d'entrée : enregistrement du service worker et démarrage. */
(function () {
  'use strict';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
        const showUpdate = (worker) => {
          if (!worker || document.getElementById('gs-pwa-update')) return;
          const banner = document.createElement('div');
          banner.id = 'gs-pwa-update';
          banner.setAttribute('role', 'status');
          banner.className = 'pwa-update-banner';
          banner.innerHTML = '<span>Une nouvelle version est prête.</span>';
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = 'Mettre à jour';
          button.onclick = () => worker.postMessage({ type: 'SKIP_WAITING' });
          banner.appendChild(button);
          document.body.appendChild(banner);
        };
        if (registration.waiting) showUpdate(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate(worker);
          });
        });
      }).catch((err) => {
        console.warn('Service worker non enregistré :', err);
      });
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        location.reload();
      });
    });
  }

  window.addEventListener('gs-storage-error', (event) => {
    if (window.U && U.toast) U.toast(event.detail && event.detail.message ? event.detail.message : 'Impossible d’enregistrer les données.', 'error');
  });

  const skipLink = document.querySelector('.skip-link');
  if (skipLink) {
    skipLink.addEventListener('click', (event) => {
      event.preventDefault();
      const view = document.getElementById('view');
      if (!view) return;
      view.setAttribute('tabindex', '-1');
      view.focus();
      view.scrollIntoView({ block: 'start' });
    });
  }

  window.addEventListener('error', (event) => {
    console.error('Erreur application :', event.error || event.message);
  });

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

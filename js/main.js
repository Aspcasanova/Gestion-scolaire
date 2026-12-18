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

  window.addEventListener('DOMContentLoaded', start);
})();

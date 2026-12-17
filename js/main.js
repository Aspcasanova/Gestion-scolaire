/* Point d'entrée : enregistrement du service worker et démarrage. */
(function () {
  'use strict';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => {
        console.warn('Service worker non enregistré :', err);
      });
    });
  }

  function start() {
    if (DB.getSession()) {
      App.renderApp();
      App.navigate(location.hash.replace(/^#\/?/, '') || 'dashboard');
    } else {
      App.renderLogin();
    }
  }

  window.addEventListener('DOMContentLoaded', start);
})();

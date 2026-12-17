/* Connexion Google (Google Identity Services) partagée : portail Super Admin,
   écran de connexion, comptes des postes. Nécessite un ID client configuré
   dans le Portail Super Admin (#/admin). */
(function () {
  'use strict';

  function clientId() {
    const p = DB.platform();
    return (p.adminConfig && p.adminConfig.clientId) || '';
  }

  function load() {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.id) return resolve();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Google indisponible (hors ligne ?)'));
      document.head.appendChild(s);
    });
  }

  function decodeJwt(token) {
    const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(Array.from(atob(b64)).map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
  }

  /* Affiche le bouton Google dans `mount` ; onCredential(payloadJwt). */
  function button(mount, onCredential) {
    const id = clientId();
    if (!id) return Promise.reject(new Error('Connexion Google non configurée'));
    return load().then(() => {
      if (!window.google || !window.google.accounts) throw new Error('Google indisponible');
      window.google.accounts.id.initialize({
        client_id: id,
        callback: (resp) => {
          try { onCredential(decodeJwt(resp.credential)); }
          catch (e) { U.toast('Connexion Google illisible', 'error'); }
        }
      });
      window.google.accounts.id.renderButton(mount, { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'fr', width: 300 });
    });
  }

  window.U = window.U || {};
  U.Google = { clientId, load, decodeJwt, button };
})();

/* Connexion Google (Google Identity Services) partagée : portail Super Admin,
   écran de connexion, comptes des postes. L'ID client est récupéré depuis le
   serveur (une seule configuration pour tous les appareils), avec repli sur
   la configuration locale du portail Super Admin (#/admin). */
(function () {
  'use strict';

  const API = '/api/registry';
  const CACHE_KEY = 'gs_gcid';
  const OWNER_KEY = 'gs_gowner';

  function clientId() {
    const cached = localStorage.getItem(CACHE_KEY) || '';
    if (cached) return cached;
    const p = DB.platform();
    return (p.adminConfig && p.adminConfig.clientId) || '';
  }

  function ownerEmail() {
    const cached = localStorage.getItem(OWNER_KEY) || '';
    if (cached) return cached;
    const p = DB.platform();
    return (p.adminConfig && p.adminConfig.ownerEmail) || '';
  }

  /* Récupère la configuration Google (ID client + email propriétaire) depuis
     le serveur et la met en cache local. */
  async function fetchAuthConfig() {
    try {
      const res = await fetch(API + '?gauth=1');
      const out = await res.json().catch(() => ({}));
      if (out && out.ok) {
        if (out.clientId) localStorage.setItem(CACHE_KEY, out.clientId);
        if (out.ownerEmail) localStorage.setItem(OWNER_KEY, String(out.ownerEmail).toLowerCase());
      }
    } catch (e) { /* hors ligne : on garde le cache local */ }
    return { clientId: clientId(), ownerEmail: ownerEmail() };
  }

  async function fetchClientId() {
    await fetchAuthConfig();
    return clientId();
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
  async function button(mount, onCredential) {
    let id = clientId();
    if (!id) id = await (await fetchAuthConfig()).clientId;
    if (!id) {
      throw new Error("Connexion Google pas encore activée sur la plateforme — le propriétaire la configure une seule fois sur kalanko.com/#/admin (elle marche ensuite sur tous les appareils)");
    }
    await load();
    if (!window.google || !window.google.accounts) throw new Error('Google indisponible');
    window.google.accounts.id.initialize({
      client_id: id,
      callback: (resp) => {
        try { onCredential(decodeJwt(resp.credential)); }
        catch (e) { U.toast('Connexion Google illisible', 'error'); }
      }
    });
    window.google.accounts.id.renderButton(mount, { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'fr', width: 300 });
  }

  window.U = window.U || {};
  U.Google = { clientId, ownerEmail, fetchAuthConfig, fetchClientId, load, decodeJwt, button };
})();

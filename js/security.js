/* 🔒 Sécurité locale : hachage SHA-256, PIN, anti force brute, verrouillage
   auto, chiffrement AES-GCM des données de l'appareil (facultatifs). */
(function () {
  'use strict';

  const META_KEY = 'gs_security_v1';

  function meta() {
    try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveMeta(m) { localStorage.setItem(META_KEY, JSON.stringify(m)); }

  /* ---------- SHA-256 pur JS (synchrone, testable) ---------- */
  const K = [];
  (function () {
    function frac(x) { return Math.floor((x - Math.floor(x)) * 4294967296); }
    const primes = [];
    for (let n = 2; primes.length < 64; n++) {
      if (!primes.some((p) => n % p === 0)) primes.push(n);
    }
    for (let i = 0; i < 64; i++) K.push(frac(Math.cbrt(primes[i])));
  })();
  function sha256(text) {
    const msg = new TextEncoder().encode(String(text));
    const l = msg.length;
    const withLen = new Uint8Array((((l + 8) >> 6) + 1) << 6);
    withLen.set(msg);
    withLen[l] = 0x80;
    const bitLen = l * 8;
    const dv = new DataView(withLen.buffer);
    dv.setUint32(withLen.length - 4, bitLen >>> 0);
    dv.setUint32(withLen.length - 8, Math.floor(bitLen / 4294967296));
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
      h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < withLen.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  /* ---------- Code PIN (haché avec sel, jamais stocké en clair) ---------- */
  function pinHash(pin, salt) { return sha256('kalanko-pin:' + salt + ':' + String(pin)); }
  function setPin(pin) {
    const m = meta();
    m.pinSalt = sha256('sel-' + Date.now() + '-' + Math.random()).slice(0, 16);
    m.pinHash = pinHash(pin, m.pinSalt);
    saveMeta(m);
  }
  function clearPin() { const m = meta(); delete m.pinHash; delete m.pinSalt; saveMeta(m); }
  function pinDefined() { return !!meta().pinHash; }
  function verifyPin(pin) {
    const m = meta();
    return !!m.pinHash && pinHash(pin, m.pinSalt) === m.pinHash;
  }

  /* ---------- Anti force brute : 5 échecs / 10 min → blocage 5 min ---------- */
  const MAX_FAILS = 5, WINDOW_MS = 10 * 60000, BLOCK_MS = 5 * 60000;
  function failLog(m) { m.fails = m.fails || {}; return m.fails; }
  function registerFailure(scope) {
    const m = meta();
    const log = failLog(m);
    const now = Date.now();
    log[scope] = (log[scope] || []).filter((t) => now - t < WINDOW_MS);
    log[scope].push(now);
    if (log[scope].length >= MAX_FAILS) {
      m.blocked = m.blocked || {};
      m.blocked[scope] = now + BLOCK_MS;
      log[scope] = [];
    }
    saveMeta(m);
  }
  function clearFailures(scope) {
    const m = meta();
    const log = failLog(m);
    delete log[scope];
    if (m.blocked) delete m.blocked[scope];
    saveMeta(m);
  }
  function blockRemaining(scope) {
    const m = meta();
    const until = m.blocked && m.blocked[scope];
    if (!until) return 0;
    if (Date.now() >= until) { clearFailures(scope); return 0; }
    return Math.ceil((until - Date.now()) / 1000);
  }

  /* ---------- Verrouillage automatique (minutes d'inactivité) ---------- */
  let lastActivity = Date.now();
  function touch() { lastActivity = Date.now(); }
  function lockMinutes() { const m = meta(); return typeof m.lockMinutes === 'number' ? m.lockMinutes : 15; }
  function setLockMinutes(min) { const m = meta(); m.lockMinutes = Math.max(0, Number(min) || 0); saveMeta(m); }
  function idleSeconds() { return Math.floor((Date.now() - lastActivity) / 1000); }
  function idleLimitSeconds() { return lockMinutes() * 60; }

  /* ---------- Chiffrement local AES-GCM (WebCrypto) ---------- */
  const subtle = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;
  const ENC_META_KEY = 'gs_encrypt_v1';
  const SESSION_KEY_ID = 'gs_enckey';

  function encMeta() {
    try { return JSON.parse(localStorage.getItem(ENC_META_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveEncMeta(m) { localStorage.setItem(ENC_META_KEY, JSON.stringify(m)); }
  function encryptionEnabled() { return !!(subtle && encMeta().enabled && encMeta().salt); }

  function b64(bytes) {
    let s = '';
    new Uint8Array(bytes).forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s);
  }
  function unb64(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function randomBytes(n) {
    const out = new Uint8Array(n);
    crypto.getRandomValues(out);
    return out;
  }

  async function deriveKey(pass, salt) {
    const base = await subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: unb64(salt), iterations: 150000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptText(keyObj, text) {
    const iv = randomBytes(12);
    const buf = await subtle.encrypt({ name: 'AES-GCM', iv }, keyObj, new TextEncoder().encode(text));
    return { iv: b64(iv), data: b64(buf) };
  }
  async function decryptText(keyObj, blob) {
    const buf = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, keyObj, unb64(blob.data));
    return new TextDecoder().decode(buf);
  }

  async function enableEncryption(pass) {
    if (!subtle) throw new Error('Chiffrement non disponible sur ce navigateur');
    if (!pass || pass.length < 8) throw new Error('Phrase secrète : 8 caractères minimum');
    const salt = b64(randomBytes(16));
    const key = await deriveKey(pass, salt);
    const check = await encryptText(key, 'kalanko-ok');
    saveEncMeta({ enabled: true, salt, check });
    sessionStorage.setItem(SESSION_KEY_ID, b64(await subtle.exportKey('raw', key).catch(() => randomBytes(32))));
    return true;
  }

  /* Clé de session : exportable uniquement pour cache de session — jamais persistée. */
  async function exportKeyB64(key) {
    const raw = await subtle.exportKey('raw', key);
    return b64(raw);
  }
  async function importKeyB64(b) {
    return subtle.importKey('raw', unb64(b), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }
  function sessionKeyB64() { return sessionStorage.getItem(SESSION_KEY_ID) || ''; }
  function setSessionKeyB64(b) { sessionStorage.setItem(SESSION_KEY_ID, b); }
  function clearSessionKey() { sessionStorage.removeItem(SESSION_KEY_ID); }

  async function disableEncryption(pass) {
    const m = encMeta();
    const key = await deriveKey(pass, m.salt);
    const plain = await decryptText(key, m.check).catch(() => null);
    if (plain !== 'kalanko-ok') throw new Error('Phrase secrète incorrecte');
    localStorage.removeItem(ENC_META_KEY);
    clearSessionKey();
    return true;
  }

  window.Sec = {
    sha256, setPin, clearPin, pinDefined, verifyPin,
    registerFailure, clearFailures, blockRemaining,
    touch, lockMinutes, setLockMinutes, idleSeconds, idleLimitSeconds,
    encryptionEnabled, enableEncryption, disableEncryption,
    deriveKey, encryptText, decryptText, exportKeyB64, importKeyB64,
    sessionKeyB64, setSessionKeyB64, clearSessionKey, encMeta,
    ENC_META_KEY, META_KEY
  };
})();

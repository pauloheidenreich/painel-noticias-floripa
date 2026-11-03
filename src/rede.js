'use strict';
// Download com novas tentativas e backoff para erros passageiros (HTTP 429/5xx, timeout, rede).
const TRANSITORIO = (s) => s === 429 || s >= 500;
async function baixarComTentativas(url, { tentativas = 3, esperaMs = 4000, timeoutMs = 20000, headers = {}, fetchImpl = fetch, dormir = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let ultimo;
  for (let i = 1; i <= tentativas; i++) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetchImpl(url, { headers, signal: ctrl.signal, redirect: 'follow' });
      if (r.ok) return await r.text();
      ultimo = new Error('HTTP ' + r.status);
      if (!TRANSITORIO(r.status)) throw ultimo;
    } catch (e) {
      if (e === ultimo && !/HTTP (429|5\d\d)/.test(e.message)) throw e;
      ultimo = e.name === 'AbortError' ? new Error('timeout') : e;
    } finally { clearTimeout(t); }
    if (i < tentativas) await dormir(esperaMs * 2 ** (i - 1) + Math.floor(Math.random() * 1000));
  }
  throw new Error(ultimo.message + ` (após ${tentativas} tentativas)`);
}
module.exports = { baixarComTentativas };

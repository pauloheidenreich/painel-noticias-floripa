'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { baixarComTentativas } = require('../src/rede');
const resp = (status, body = 'ok') => ({ ok: status < 400, status, text: async () => body });
const seq = (...rs) => { let i = 0; const f = async () => { const r = rs[i++]; if (r instanceof Error) throw r; return r; }; f.chamadas = () => i; return f; };
const dormir = async () => {};
test('recupera após 503 e 429', async () => {
  const f = seq(resp(503), resp(429), resp(200, 'xml'));
  assert.strictEqual(await baixarComTentativas('u', { fetchImpl: f, dormir }), 'xml'); assert.strictEqual(f.chamadas(), 3);
});
test('404 não repete', async () => {
  const f = seq(resp(404), resp(200));
  await assert.rejects(baixarComTentativas('u', { fetchImpl: f, dormir }), /HTTP 404/); assert.strictEqual(f.chamadas(), 1);
});
test('erro de rede repete e desiste', async () => {
  const f = seq(new Error('ECONNRESET'), new Error('ECONNRESET'), resp(503));
  await assert.rejects(baixarComTentativas('u', { fetchImpl: f, dormir }), /HTTP 503 \(após 3 tentativas\)/);
});

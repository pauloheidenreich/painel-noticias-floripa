'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { normalizar, termosDaBusca, correspondeBusca, filtrarNoticias } = require('../src/busca');
const { gerarHtml } = require('../src/html');

const noticia = (extra) => ({
  titulo: 'Câmara discute obra',
  lide: 'A ementa cita saneamento no norte da ilha.',
  fonte: 'ND Mais (via Google News)',
  bairros: ['Jurerê'],
  temas: ['Obras e Urbanismo'],
  ...extra,
});

test('normalizar ignora maiúsculas e acentos', () => {
  assert.strictEqual(normalizar('Câmara'), 'camara');
  assert.strictEqual(normalizar('Jurerê'), 'jurere');
  assert.strictEqual(normalizar('José'), 'jose');
  assert.strictEqual(normalizar('São José'), 'sao jose');
  assert.strictEqual(normalizar('AÇÃO'), 'acao');
  assert.strictEqual(normalizar(''), '');
  assert.strictEqual(normalizar(null), '');
});

test('termos exigem todos e aspas formam uma frase', () => {
  assert.deepStrictEqual(termosDaBusca('  Câmara   Jurerê '), ['camara', 'jurere']);
  assert.deepStrictEqual(termosDaBusca('"Plano Diretor" centro'), ['plano diretor', 'centro']);
  assert.deepStrictEqual(termosDaBusca('“Jurerê”'), ['jurere']);
  assert.deepStrictEqual(termosDaBusca('camara "jurere'), ['camara', 'jurere']);
  assert.deepStrictEqual(termosDaBusca(''), []);
  assert.deepStrictEqual(termosDaBusca(null), []);
});

test('busca no título, lide, fonte, bairro e tema', () => {
  const n = noticia();
  assert.strictEqual(correspondeBusca(n, termosDaBusca('camara')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('jurere')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('saneamento')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('nd mais')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('urbanismo')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('camara jurere')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('camara esgoto')), false);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('"saneamento no norte"')), true);
  assert.strictEqual(correspondeBusca(n, termosDaBusca('"norte saneamento"')), false);
  assert.strictEqual(correspondeBusca(n, []), true);
  assert.strictEqual(correspondeBusca(noticia({ lide: '', titulo: 'Sem acento', bairros: ['José Mendes'], temas: ['Saúde'] }), termosDaBusca('jose mendes saude')), true);
});

test('a busca é a interseção com os outros filtros', () => {
  const ns = [
    noticia({ titulo: 'Câmara no Centro', bairros: ['Centro'], lide: 'Sessão ordinária.' }),
    noticia({ titulo: 'Esgoto nos Ingleses', bairros: ['Ingleses'], lide: 'Obra da Casan.', temas: ['Saneamento e Meio Ambiente'] }),
    noticia({ titulo: 'Câmara visita os Ingleses', bairros: ['Ingleses'], lide: 'Vereadores na obra.', temas: ['Câmara e Legislação'] }),
  ];
  const ingleses = (n) => n.bairros.includes('Ingleses');
  const achados = filtrarNoticias(ns, 'Câmara', ingleses);
  assert.deepStrictEqual(achados.map((n) => n.titulo), ['Câmara visita os Ingleses']);
  assert.strictEqual(filtrarNoticias(ns, 'esgoto', ingleses).length, 1);
  assert.strictEqual(filtrarNoticias(ns, 'aposentadoria', ingleses).length, 0);
  assert.strictEqual(filtrarNoticias(ns, '', ingleses).length, 2);
});

test('o HTML do painel embute a mesma busca e o campo', () => {
  const html = gerarHtml({
    novidades: { novas: [] },
    noticias: [noticia({ data: '2026-11-30T15:00:00.000Z', link: 'https://exemplo.test/1' })],
    relatorio: [{ fonte: 'ND Mais', status: 'ok' }],
    geradoEm: new Date('2026-11-30T18:00:00.000Z'),
    total: 1,
  });
  assert.match(html, /id="busca-noticias"/);
  assert.match(html, /Buscar notícias/);
  assert.match(html, /Limpar busca/);
  assert.match(html, /Nenhuma notícia encontrada para/);
  assert.match(html, /p\.set\('q',texto\)/);
  const ini = html.indexOf('/*fn-busca*/');
  const fim = html.indexOf('/*fn-busca-fim*/');
  assert.ok(ini > 0 && fim > ini);
  const api = new Function(html.slice(ini + '/*fn-busca*/'.length, fim) + '\nreturn {normalizar, termosDaBusca, filtrarNoticias};')();
  assert.strictEqual(api.normalizar('Jurerê'), 'jurere');
  assert.deepStrictEqual(api.termosDaBusca('Câmara "José Mendes"'), ['camara', 'jose mendes']);
  assert.strictEqual(api.filtrarNoticias([noticia()], 'jurere').length, 1);
  assert.strictEqual(api.filtrarNoticias([noticia()], 'xyz').length, 0);
});

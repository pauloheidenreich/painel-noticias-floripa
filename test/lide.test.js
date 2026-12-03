'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { extrair, preencherLides, naoProsa } = require('../src/lide');
const { gerarHtml } = require('../src/html');
const { normLink } = require('../src/novidades');

// Texto que o painel gravou de fato nos cards do G1 (vídeo via Google News).
const LIDE_JS = 'Santa Catarina glb.cdnConfig = glb.cdnConfig || {}; glb.cdnConfig.headerConfig = glb.cdnConfig.headerConfig || { brand: { link: "https://g1.globo.com/" }, editoria: { label: "Santa Catarina", link: "https://g1.globo.com/sc/santa-catarina/" }, afiliada: {logo: {url:…';
const TITULO_G1 = 'Novos benefícios podem aumentar em R$ 15 mil salários de vereadores de Florianópolis';
const TITULO_TCE = 'TCE investiga licitação de R$ 4,3 milhões para decoração de Natal em Florianópolis';
const LIDE_TCE = 'O TCE apura possíveis falhas em pesquisa de preços e acervo técnico no edital do Natal em Florianópolis, que prevê gastos de R$ 4,3 milhões com decoração natalina.';
const LIDE_AUX = 'Auxílio-saúde e verba indenizatória foram aprovados em dois dias e sancionados por Topázio Neto; CDL e ACIF se manifestaram contra os benefícios';
const LIDE_PAREN = 'Benefício é de 15% do salário de R$ 26 mil, e quem integra a Mesa Diretora pode receber até 45% a mais; texto vai ao prefeito';
const AVISO_EMENTA = 'Ato da Câmara sem ementa disponível publicamente (site exige verificação).';

const SCRIPT = 'glb.cdnConfig = glb.cdnConfig || {}; glb.cdnConfig.headerConfig = glb.cdnConfig.headerConfig || { brand: { link: "https://g1.globo.com/" }, editoria: { label: "Santa Catarina", link: "https://g1.globo.com/sc/santa-catarina/" }, afiliada: {logo: {url: "https://s2.glbimg.com/logo.png" } } };';

// O <path> do logo vem antes do <script>. O regex antigo (<p[^>]*>) começava ali e ia até o </p>.
function pagina({ titulo, meta, paragrafos }) {
  const desc = meta === undefined ? titulo : meta;
  const metas = desc == null ? '' : `<meta property="og:description" content="${desc}"><meta name="description" content="${desc}">`;
  const ps = (paragrafos || []).map((p) => `<p>${p}</p>`).join('');
  return `<!doctype html><html><head>${metas}</head><body>
<header><svg><path d="M30.167 4.866L38.12.134"></path></svg><span>Santa Catarina</span>
<script>${SCRIPT}</script></header>${ps}</body></html>`;
}

function htmlResp(body, status = 200) {
  const bytes = new TextEncoder().encode(body);
  let sent = false;
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (h) => String(h).toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null },
    body: {
      getReader() {
        return {
          async read() {
            if (sent) return { done: true };
            sent = true;
            return { done: false, value: bytes };
          },
          cancel() {},
        };
      },
    },
  };
}

test('página de vídeo do G1 não usa o script do cabeçalho como lide', () => {
  assert.strictEqual(LIDE_JS.length, 266);
  assert.strictEqual(naoProsa(LIDE_JS), true);
  const html = pagina({ titulo: TITULO_G1, paragrafos: [TITULO_G1] });
  assert.strictEqual(extrair(html, TITULO_G1), null);
  assert.ok(!String(extrair(html, TITULO_G1)).includes('cdnConfig'));
});

test('lide de verdade permanece inteiro, mesmo com path e script na página', () => {
  assert.strictEqual(naoProsa(LIDE_TCE), false);
  assert.strictEqual(naoProsa(LIDE_AUX), false);
  assert.strictEqual(naoProsa(LIDE_PAREN), false);
  const comMeta = pagina({
    titulo: TITULO_TCE,
    meta: LIDE_TCE,
    paragrafos: ['Por Sofia Mayer, g1 SC e NSC TV. O parágrafo seguinte não pode substituir a descrição da página, que é o lide.'],
  });
  assert.strictEqual(extrair(comMeta, TITULO_TCE), LIDE_TCE);

  // meta igual ao título é ignorada; o <path> não pode engolir o parágrafo seguinte
  const soParagrafo = pagina({ titulo: TITULO_G1, paragrafos: [LIDE_AUX] });
  assert.strictEqual(extrair(soParagrafo, TITULO_G1), LIDE_AUX);

  const [antes, depois] = LIDE_AUX.split('; ');
  const comScriptNoMeio = pagina({
    titulo: TITULO_G1,
    meta: null,
    paragrafos: [`${antes}; <script>glb.cdnConfig = glb.cdnConfig || {};</script> ${depois}`],
  });
  assert.strictEqual(extrair(comScriptNoMeio, TITULO_G1), LIDE_AUX);
});

test('lide com código já gravado é descartado; lide de prosa continua no cache', async () => {
  const anterior = global.fetch;
  const opts = { concorrencia: 1, timeoutMs: 2000, orcamentoMs: 5000 };
  try {
    const link = 'https://news.google.com/rss/articles/CBMi-lide-js';
    const orig = 'https://g1.globo.com/sc/santa-catarina/videos-nsc-noticias/video/novos-beneficios.ghtml';
    const semPagina = { titulo: TITULO_G1, link };
    global.fetch = async (url) => {
      if (String(url).includes('news.google.com')) throw new Error('não deveria resolver o Google News');
      return { status: 500, ok: false, headers: { get: () => 'text/html' } };
    };
    await preencherLides([semPagina], new Map([[normLink(link), { lide: LIDE_JS, link_original: orig }]]), opts, normLink);
    assert.strictEqual(semPagina.lide, undefined);
    assert.strictEqual(semPagina.link_original, orig);

    const video = { titulo: TITULO_G1, link: 'https://news.google.com/rss/articles/CBMi-video' };
    global.fetch = async (url) => {
      if (String(url).includes('news.google.com')) throw new Error('não deveria resolver o Google News');
      return htmlResp(pagina({ titulo: TITULO_G1, paragrafos: [TITULO_G1] }));
    };
    await preencherLides([video], new Map([[normLink(video.link), { lide: LIDE_JS, link_original: orig }]]), opts, normLink);
    assert.strictEqual(video.lide, undefined);

    const recupera = { titulo: TITULO_TCE, link: 'https://news.google.com/rss/articles/CBMi-tce' };
    global.fetch = async () => htmlResp(pagina({ titulo: TITULO_TCE, meta: LIDE_TCE }));
    await preencherLides([recupera], new Map([[normLink(recupera.link), { lide: LIDE_JS, link_original: 'https://g1.globo.com/sc/santa-catarina/noticia/tce.ghtml' }]]), opts, normLink);
    assert.strictEqual(recupera.lide, LIDE_TCE);
    assert.strictEqual(recupera.lide_origem, 'pagina');

    const guardado = { titulo: 'Câmara aprova auxílio', link: 'https://ndmais.com.br/auxilio' };
    global.fetch = async () => { throw new Error('não deveria baixar'); };
    await preencherLides([guardado], new Map([[normLink(guardado.link), { lide: LIDE_AUX, link_original: 'https://ndmais.com.br/materia' }]]), opts, normLink);
    assert.strictEqual(guardado.lide, LIDE_AUX);
    assert.strictEqual(guardado.lide_origem, 'cache');
    assert.strictEqual(guardado.link_original, 'https://ndmais.com.br/materia');

    const doFeed = { titulo: 'Outra matéria da câmara', link: 'https://ndmais.com.br/feed-ok', resumo_feed: LIDE_AUX };
    global.fetch = async () => ({ status: 404, ok: false, headers: { get: () => '' } });
    await preencherLides([doFeed], new Map(), opts, normLink);
    assert.strictEqual(doFeed.lide, LIDE_AUX);
    assert.strictEqual(doFeed.lide_origem, 'feed');

    const feedJs = { titulo: TITULO_G1, link: 'https://g1.globo.com/feed-js', resumo_feed: LIDE_JS };
    global.fetch = async () => htmlResp(pagina({ titulo: TITULO_G1, paragrafos: [TITULO_G1] }));
    await preencherLides([feedJs], new Map(), opts, normLink);
    assert.strictEqual(feedJs.lide, undefined);
  } finally {
    global.fetch = anterior;
  }
});

test('card sem lide não ganha parágrafo e não mostra script', () => {
  const html = gerarHtml({
    novidades: { novas: [] },
    noticias: [
      { titulo: TITULO_G1, lide: LIDE_JS, fonte: 'G1 (via Google News)', bairros: ['Centro'], temas: ['Câmara e Legislação'], data: '2026-12-02T22:27:00.000Z', link: 'https://news.google.com/rss/articles/1', link_original: 'https://g1.globo.com/video-1' },
      { titulo: 'Câmara aprova auxílio', lide: LIDE_JS, resumo: LIDE_TCE, fonte: 'G1 (via Google News)', bairros: ['Centro'], temas: ['Câmara e Legislação'], data: '2026-12-02T20:16:00.000Z', link: 'https://news.google.com/rss/articles/2' },
      { titulo: 'Auxílio-saúde aprovado', lide: LIDE_AUX, fonte: 'ND Mais (via Google News)', bairros: ['Centro'], temas: ['Câmara e Legislação'], data: '2026-12-02T18:00:00.000Z', link: 'https://ndmais.com.br/auxilio' },
      { titulo: 'LEI Nº 1/2026', sem_ementa: true, fonte: 'Câmara Municipal de Florianópolis', bairros: [], temas: ['Câmara e Legislação'], data: '2026-12-01T12:00:00.000Z', link: 'https://www.cmf.sc.gov.br/lei-1' },
      { titulo: 'Só o título', lide: '', fonte: 'G1 (via Google News)', bairros: ['Centro'], temas: ['Câmara e Legislação'], data: '2026-12-01T11:00:00.000Z', link: 'https://g1.globo.com/so-titulo' },
    ],
    relatorio: [{ fonte: 'G1', status: 'ok' }],
    geradoEm: new Date('2026-12-03T00:30:00.000Z'),
    total: 5,
  });
  assert.ok(!html.includes('cdnConfig'));
  assert.ok(!html.includes('glb.'));
  assert.ok(html.includes(LIDE_TCE));
  assert.ok(html.includes(LIDE_AUX));
  assert.match(html, /n\.lide\?'<p'/);
  const dados = JSON.parse(html.match(/const D=([\s\S]*?);\n\/\*fn-busca\*\//)[1]);
  const porTitulo = Object.fromEntries(dados.noticias.map((n) => [n.titulo, n]));
  assert.strictEqual(porTitulo[TITULO_G1].lide, '');
  assert.strictEqual(porTitulo['Câmara aprova auxílio'].lide, LIDE_TCE);
  assert.strictEqual(porTitulo['Auxílio-saúde aprovado'].lide, LIDE_AUX);
  assert.strictEqual(porTitulo['LEI Nº 1/2026'].lide, AVISO_EMENTA);
  assert.strictEqual(porTitulo['LEI Nº 1/2026'].sem, true);
  assert.strictEqual(porTitulo['Só o título'].lide, '');
  const ini = html.indexOf('/*fn-busca*/');
  const fim = html.indexOf('/*fn-busca-fim*/');
  const api = new Function(html.slice(ini + '/*fn-busca*/'.length, fim) + '\nreturn {filtrarNoticias};')();
  assert.strictEqual(api.filtrarNoticias(dados.noticias, 'cdnConfig').length, 0);
  assert.strictEqual(api.filtrarNoticias(dados.noticias, 'glb').length, 0);
  assert.strictEqual(api.filtrarNoticias(dados.noticias, 'indenizatoria').length, 1);
  assert.strictEqual(api.filtrarNoticias(dados.noticias, 'beneficios podem aumentar').length, 1);
});

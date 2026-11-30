'use strict';
// Busca textual do painel (roda no navegador; aqui só para testar e embutir no HTML).
// Ignora maiúsculas e acentos. Vários termos exigem todos (E). Aspas buscam a frase.

function normalizar(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function termosDaBusca(consulta) {
  let s = String(consulta || '').trim().replace(/[“”«»]/g, '"');
  if (!s) return [];
  const aspas = (s.match(/"/g) || []).length;
  if (aspas < 2 || aspas % 2 !== 0) {
    return normalizar(s.replace(/"/g, ' ')).split(/\s+/).filter(Boolean);
  }
  const termos = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(s))) {
    const bruto = m[1] != null ? m[1] : m[2];
    const t = normalizar(bruto).replace(/\s+/g, ' ').trim();
    if (t) termos.push(t);
  }
  return termos;
}

function textoPesquisavel(n) {
  const partes = [n && n.titulo, n && n.lide, n && n.resumo, n && n.fonte];
  if (n && Array.isArray(n.bairros)) partes.push.apply(partes, n.bairros);
  if (n && Array.isArray(n.temas)) partes.push.apply(partes, n.temas);
  return normalizar(partes.filter(Boolean).join(' '));
}

function correspondeBusca(n, termos) {
  if (!termos || !termos.length) return true;
  const hay = n && n._busca != null ? n._busca : textoPesquisavel(n || {});
  return termos.every((t) => hay.includes(t));
}

// combina(n) é o predicado dos outros filtros (bairro, tema). A busca é a interseção.
function filtrarNoticias(noticias, consulta, combina) {
  const termos = termosDaBusca(consulta);
  return (noticias || []).filter((n) => (!combina || combina(n)) && correspondeBusca(n, termos));
}

module.exports = { normalizar, termosDaBusca, textoPesquisavel, correspondeBusca, filtrarNoticias };

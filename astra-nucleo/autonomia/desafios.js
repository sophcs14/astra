'use strict';
/* Desafios de jogos (Java/Minecraft, Luau/Roblox, GDScript/Godot) de dificuldade crescente, com testes de comportamento ESCONDIDOS da IA.
   listar · validar (o começo tem de FALHAR e a solução de referência tem de PASSAR de verdade) · rodar (a IA local resolve numa cópia isolada)
   · aprendizado (mesmo desafio duas vezes) · relatorio. Nenhum token externo: só o modelo local. */
const fs = require('fs'), os = require('os'), path = require('path');
const A = require('./autonomia'), T = require('./tarefas'), G = require('./funcional');

const RAIZ = path.join(__dirname, 'desafios'), LANGS = ['java', 'luau', 'godot'], EXT = /\.(java|luau|gd|py)$/i;
const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const lerJ = p => JSON.parse(fs.readFileSync(p, 'utf8'));

function arquivos(dir, base = dir, out = []) { for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) { const p = path.join(dir, e.name); if (e.isDirectory()) arquivos(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/')); } return out; }
function copiarDir(de, para) { fs.mkdirSync(para, { recursive: true }); for (const r of arquivos(de)) { const d = path.join(para, r); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(de, r), d); } }

/** Lista os desafios (filtros opcionais: lang, nivel, id, categoria). */
function listar(f = {}, raiz = RAIZ) {
  const out = [];
  for (const lang of LANGS) {
    const d = path.join(raiz, lang); if (!fs.existsSync(d)) continue;
    for (const id of fs.readdirSync(d).sort()) {
      const j = path.join(d, id, 'desafio.json'); if (!fs.existsSync(j)) continue;
      const c = { ...lerJ(j), dir: path.join(d, id) };
      if (f.lang && c.lang !== f.lang) continue; if (f.nivel && c.nivel !== +f.nivel) continue; if (f.id && !c.id.includes(f.id)) continue; if (f.categoria && !(c.categorias || []).includes(f.categoria)) continue;
      out.push(c);
    }
  }
  return out.sort((a, b) => a.nivel - b.nivel || a.id.localeCompare(b.id));
}

/** Orçamento por nível: desafios maiores ganham mais folga, mas sempre limitada. */
const orcamentoDe = c => ({ tokens: 30000 + 15000 * c.nivel, passos: Math.min(8, 3 + c.nivel), minutos: 15 + 6 * c.nivel, exigeVerde: true, reparos: 2, ...(c.orcamento || {}) });

/** Sem o luau.exe: confere a logica do desafio Luau com um Lua comum (shim de require). So prova comportamento, nao tipos. */
async function validarLuaCompat(c, raiz) {
  const cp = require('child_process'); let lua = null;
  for (const n of ['lua', 'lua5.4', 'lua5.3', 'texlua', 'luajit']) { try { if (cp.spawnSync(n, ['-v']).status !== null && cp.spawnSync(n, ['-e', 'x=1']).error === undefined) { lua = n; break; } } catch { } }
  if (!lua) return null;
  const roda = () => { const t = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-lua-')); try { copiarDir(raiz, t); copiarDir(path.join(c.dir, 'testes'), path.join(t, 'testes')); const x = cp.spawnSync(lua, [path.join(__dirname, 'lua-shim.lua'), t], { encoding: 'utf8', timeout: 60000 }); return G.lerProtocolo((x.stdout || '') + (x.stderr || '')); } finally { fs.rmSync(t, { recursive: true, force: true }); } };
  const a = roda(); copiarDir(path.join(c.dir, 'solucao'), raiz); const b = roda();
  const ok = a.falhas.length > 0 && b.falhas.length === 0 && b.ok.length > 0;
  return { ok, interprete: lua, inicio: a.falhas.length, solucao: b.ok.length + ' ok', erro: ok ? '' : `inicio falhou ${a.falhas.length}, solucao falhou ${b.falhas.length} (ok ${b.ok.length})` };
}

/** Valida o próprio desafio: o começo precisa FALHAR no teste de comportamento e a solução de referência precisa PASSAR. */
async function validar(c, ctx = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-val-')), raiz = path.join(tmp, 'p'), r = { id: c.id, lang: c.lang, nivel: c.nivel, ok: false, motivo: '' };
  try {
    copiarDir(path.join(c.dir, 'inicio'), raiz);
    const args = { raiz, original: c.dir, perfil: c.lang, ferramentas: ctx.ferramentas, javaHome: ctx.javaHome };
    const ini = await G.portao(args); r.inicio = { falhas: ini.falhas.length, exemplo: ini.falhas.slice(0, 2) };
    if ((ini.falhas || []).some(x => /^ambiente:/.test(x))) {
      r.semFerramenta = true; r.motivo = 'ferramenta ausente (' + ini.falhas[0] + '): valide no Ally';
      if (c.lang === 'luau') { const p = await validarLuaCompat(c, raiz); if (p) { r.parcial = p; r.motivo += p.ok ? ' · logica conferida em Lua (' + p.interprete + '): comeco falha ' + p.inicio + ' teste(s), solucao passa ' + p.solucao : ' · conferencia em Lua FALHOU: ' + p.erro; r.ok = !!p.ok; } }
      return r;
    }
    if (!ini.falhas.length) { r.motivo = 'o comeco ja passa nos testes (desafio sem desafio)'; return r; }
    copiarDir(path.join(c.dir, 'solucao'), raiz);
    const sol = await G.portao(args); r.solucao = { falhas: sol.falhas, testes: sol.testes, ms: sol.ms, comportamento: sol.comportamento };
    if (sol.falhas.length) { r.motivo = 'a solucao de referencia falha: ' + sol.falhas.slice(0, 2).join('; '); return r; }
    if (sol.comportamento === false || !(sol.testes && sol.testes.ok > 0)) { r.motivo = 'a solucao passou sem rodar testes de comportamento'; return r; }
    r.ok = true; return r;
  } catch (e) { r.motivo = 'erro: ' + e.message; return r; } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { } }
}

/* ---------- qualidade do código (heurística barata, sem modelo) ---------- */
const linhas = s => String(s).split(/\r?\n/);
function qualidade(raiz, inicio) {
  const q = { adicionadas: 0, removidas: 0, arquivosMudados: [], pendencias: 0, depuracao: 0, linhasLongas: 0, duplicadas: 0 };
  for (const rel of arquivos(raiz).filter(r => EXT.test(r) && !/^(out|build|\.gradle)\//.test(r))) {
    const novo = fs.readFileSync(path.join(raiz, rel), 'utf8'), pa = path.join(inicio, rel), velho = fs.existsSync(pa) ? fs.readFileSync(pa, 'utf8') : null;
    if (novo === velho) continue; q.arquivosMudados.push(rel);
    const L0 = linhas(velho || ''), L1 = linhas(novo), s0 = new Set(L0.map(x => x.trim())), s1 = new Set(L1.map(x => x.trim()));
    const add = L1.filter(x => x.trim() && !s0.has(x.trim())); q.adicionadas += add.length; q.removidas += L0.filter(x => x.trim() && !s1.has(x.trim())).length;
    q.pendencias += add.filter(x => /\b(TODO|FIXME|XXX)\b/.test(x)).length; q.depuracao += add.filter(x => /System\.out\.print|(^|\s)print\(|printerr\(|console\.log/.test(x) && !/ASTRA_/.test(x)).length;
    q.linhasLongas += add.filter(x => x.length > 140).length;
    const cont = {}; for (const x of add.map(x => x.trim()).filter(x => x.length > 25 && !/^(\/\/|\*|\}|import)/.test(x))) cont[x] = (cont[x] || 0) + 1; q.duplicadas += Object.values(cont).filter(n => n >= 3).length;
  }
  q.nota = Math.max(0, 100 - 10 * q.pendencias - 10 * q.depuracao - 5 * q.linhasLongas - 8 * q.duplicadas);
  return q;
}

/** Roda UM desafio com o modelo local numa cópia isolada. A aprovação é refeita por um portão independente no fim. */
async function rodar(dados, c, ctx = {}) {
  const id = `des-${c.id}-${stamp()}-${Math.random().toString(16).slice(2, 6)}`, raiz = path.join(dados, 'areas', id), t0 = Date.now();
  copiarDir(path.join(c.dir, 'inicio'), raiz);
  const t = T.criar(dados, { projeto: 'desafio-' + c.id, raiz, original: c.dir, perfil: c.lang, tipo: c.tipo || 'funcionalidade', objetivo: c.objetivo, modelo: ctx.modelo || 'qwen2.5-coder:7b', modo: 'codigo', orcamento: orcamentoDe(c) });
  const tctx = { dados, base: ctx.base, ferramentas: ctx.ferramentas, javaAberto: ctx.javaAberto, chat: ctx.chatDe ? ctx.chatDe(c, raiz) : ctx.chat, portao: ctx.portao };
  let fim; try { fim = await T.rodar(dados, t.id, tctx); } catch (e) { fim = { estado: 'falhou', motivo: e.message, tokens: T.ler(dados, t.id).tokens }; }
  const ver = await (ctx.portao || G.portao)({ raiz, original: c.dir, perfil: c.lang, ferramentas: ctx.ferramentas });
  const ts = T.ler(dados, t.id), m = ts.metricas || {}, resolvido = !ver.falhas.length && ver.comportamento !== false && !!(ver.testes && ver.testes.ok > 0);
  return {
    id: c.id, lang: c.lang, nivel: c.nivel, categorias: c.categorias, tarefa: t.id, estado: fim.estado, motivo: fim.motivo, resolvido,
    falhasRestantes: ver.falhas.slice(0, 4), testes: ver.testes, tokens: ts.tokens, tokensExternos: 0, tentativas: m.tentativas || 0, passos: m.passos || 0, reparos: ts.reparos || 0,
    arquivosTocados: m.arquivos || [], ms: Date.now() - t0, msTestes: ver.ms, avisos: ver.avisos, qualidade: qualidade(raiz, path.join(c.dir, 'inicio')), raiz,
  };
}

/** Pontuação de autonomia: 100% = resolveu tudo, sem reparo e sem tentativa extra; níveis altos pesam mais. */
function pontuar(rs) {
  let peso = 0, pts = 0;
  for (const r of rs) { peso += r.nivel; if (r.resolvido) pts += r.nivel * (1 - Math.min(0.5, 0.1 * (r.reparos + Math.max(0, r.tentativas - r.passos)))); }
  const res = rs.filter(r => r.resolvido);
  return {
    desafios: rs.length, resolvidos: res.length, autonomia: peso ? Math.round(100 * pts / peso) : 0,
    tokensTotal: rs.reduce((n, r) => n + r.tokens, 0), tokensPorResolvido: res.length ? Math.round(rs.reduce((n, r) => n + r.tokens, 0) / res.length) : null, tokensExternos: 0,
    notaCodigo: res.length ? Math.round(res.reduce((n, r) => n + r.qualidade.nota, 0) / res.length) : null,
    msTestesMax: rs.reduce((n, r) => Math.max(n, r.msTestes || 0), 0), minutos: +(rs.reduce((n, r) => n + r.ms, 0) / 60000).toFixed(1),
  };
}

/** Mede se a memória ajuda: roda duas vezes o mesmo desafio (a segunda com as lições da primeira) e compara. */
async function aprendizado(dados, c, ctx = {}) {
  const a = await rodar(dados, c, ctx), b = await rodar(dados, c, ctx);
  return { id: c.id, primeira: { resolvido: a.resolvido, tokens: a.tokens, tentativas: a.tentativas }, segunda: { resolvido: b.resolvido, tokens: b.tokens, tentativas: b.tentativas }, economiaTokens: a.tokens ? Math.round(100 * (a.tokens - b.tokens) / a.tokens) : 0, licoes: T.lerMemoria(dados).licoes.length };
}

function tabela(rs, p) {
  const L = ['id'.padEnd(22) + 'nv ok  tokens tent rep  ms     nota  estado'];
  for (const r of rs) L.push(r.id.padEnd(22) + String(r.nivel).padEnd(3) + (r.resolvido ? 'SIM ' : 'NAO ') + String(r.tokens).padStart(6) + String(r.tentativas).padStart(5) + String(r.reparos).padStart(4) + String(r.msTestes || 0).padStart(6) + String(r.qualidade.nota).padStart(7) + '  ' + r.estado);
  L.push(`resolvidos ${p.resolvidos}/${p.desafios} · autonomia ${p.autonomia}% · tokens ${p.tokensTotal} (${p.tokensPorResolvido ?? '-'} por resolvido) · externos 0 · codigo ${p.notaCodigo ?? '-'}/100`);
  return L.join('\n');
}
function salvarRelatorio(dados, obj) { const f = path.join(dados, 'autonomia', `desafios-${stamp()}.json`); A.mkdir(path.dirname(f)); fs.writeFileSync(f, JSON.stringify(obj, null, 1)); return f; }

/* ---------- modelo-oráculo: responde com a solução de referência, para testar o PIPELINE (não a inteligência do Qwen) ---------- */
function oraculo(c, raiz, { incompleto = false, erros = false } = {}) {
  const sol = path.join(c.dir, 'solucao'), tent = {};
  const dif = () => arquivos(sol).filter(r => EXT.test(r)).filter(r => { const p = path.join(raiz, r); return !fs.existsSync(p) || fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') !== fs.readFileSync(path.join(sol, r), 'utf8'); });
  const plano = lista => JSON.stringify({ passos: lista.map(r => ({ arquivo: r, acao: fs.existsSync(path.join(raiz, r)) ? 'editar' : 'criar', descricao: 'aplicar a mudanca de ' + r })) });
  let primeiro = true;
  const f = async ({ pedido }) => {
    f.chamadas++; let texto;
    if (/Voce planeja mudancas/.test(pedido)) { let l = dif(); if (incompleto && l.length > 1 && primeiro) l = l.slice(0, 1); primeiro = false; texto = plano(l); }
    else if (/CORRECAO de um jogo/.test(pedido)) texto = plano(dif());
    else {
      const rel = /Arquivo: (\S+) \(/.exec(pedido)?.[1], p = path.join(raiz, rel || ''), novo = fs.readFileSync(path.join(sol, rel), 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '');
      tent[rel] = (tent[rel] || 0) + 1;
      if (!fs.existsSync(p)) texto = '```\n' + novo + '\n```';
      else if (erros && tent[rel] === 1) texto = '<<<<<<< BUSCAR\ntrecho que nao existe no arquivo\n=======\nnada\n>>>>>>> TROCAR';
      else texto = `<<<<<<< BUSCAR\n${fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '')}\n=======\n${novo}\n>>>>>>> TROCAR`;
    }
    return { texto, tokens: Math.ceil(texto.length / 4) + Math.ceil(pedido.length / 8) };
  };
  f.chamadas = 0; return f;
}

/** Comandos de linha: listar | validar | rodar | aprendizado. Devolve o codigo de saida (0 = tudo certo). */
async function cli(o, { dados, repo }) {
  const sub = o._[1] || 'listar', f = { lang: o.lang, nivel: o.nivel, id: o.id, categoria: o.categoria }, ferramentas = o.ferramentas || path.join(repo, 'ferramentas');
  const lista = listar(f).filter(c => !o['nivel-max'] || c.nivel <= +o['nivel-max']), ctx = { dados, base: o.base, ferramentas, modelo: o.modelo };
  if (!lista.length) { console.log('nenhum desafio com esse filtro'); return 1; }
  if (sub === 'listar') { for (const c of lista) console.log(`${c.id.padEnd(26)} ${c.lang.padEnd(6)} nivel ${c.nivel}  ${c.categorias.join(', ')} - ${c.titulo}`); return 0; }
  if (sub === 'validar') {
    let mal = 0; const rs = [];
    for (const c of lista) { const r = await validar(c, ctx); rs.push(r); if (!r.ok) mal++; console.log(`${r.ok ? 'OK    ' : 'FALHOU'} ${c.id.padEnd(26)} ${r.motivo || `comeco falha ${r.inicio.falhas}, solucao passa ${r.solucao.testes.ok} testes em ${r.solucao.ms} ms`}`); }
    console.log('relatorio: ' + salvarRelatorio(dados, { tipo: 'validacao', rs })); return mal ? 1 : 0;
  }
  if (sub === 'rodar' || sub === 'aprendizado') {
    A.checaParadaPublica(dados);
    if ((ctx.javaAberto || A.javaAberto)()) { console.log('RECUSADO: ha um Java aberto (Minecraft); a IA local nao roda junto.'); return 7; }
    if (!(await A.ollamaLigado(o.base).catch(() => false))) { console.log('RECUSADO: o Ollama local nao esta ligado (ligar-modelo.ps1).'); return 7; }
    const rs = [], pulados = [];
    for (const c of lista) {
      A.checaParadaPublica(dados);
      const v = await validar(c, ctx); if (!v.ok || v.semFerramenta) { pulados.push(c.id); console.log(`pulado ${c.id}: ${v.semFerramenta ? 'sem a ferramenta real (' + (v.motivo || '').slice(0, 60) + ')' : v.motivo}`); continue; }          // so roda desafio cuja solucao de referencia passa de verdade
      if (sub === 'aprendizado') { const a = await aprendizado(dados, c, ctx); console.log(JSON.stringify(a)); rs.push(a); continue; }
      const r = await rodar(dados, c, ctx); rs.push(r); console.log(`${r.resolvido ? 'RESOLVIDO' : 'NAO RESOLVEU'} ${c.id} (${r.estado}): ${r.tokens} tokens, ${r.tentativas} tentativas, ${r.reparos} reparos, ${Math.round(r.ms / 1000)} s${r.resolvido ? '' : ' - ' + r.motivo}`);
    }
    if (sub === 'rodar') { const p = pontuar(rs); console.log('\n' + tabela(rs, p)); console.log('relatorio: ' + salvarRelatorio(dados, { tipo: 'rodada', pontuacao: p, pulados, rs })); return p.resolvidos === rs.length && !pulados.length ? 0 : 1; }
    console.log('relatorio: ' + salvarRelatorio(dados, { tipo: 'aprendizado', rs })); return 0;
  }
  console.log('uso: desafios listar|validar|rodar|aprendizado [--lang java|luau|godot] [--nivel N] [--nivel-max N] [--id parte-do-id] [--modelo m]'); return 1;
}

module.exports = { cli, listar, validar, rodar, pontuar, aprendizado, tabela, salvarRelatorio, qualidade, oraculo, orcamentoDe, RAIZ };

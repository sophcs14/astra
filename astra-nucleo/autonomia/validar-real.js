'use strict';
/* Validação com o modelo REAL (Qwen no Ollama do Ally). Cria bugs conhecidos em pastas temporárias, deixa o motor
   planejar/corrigir com a IA local e mede: acertos, tentativas, tokens e tempo. Não toca em nenhum projeto seu.
   Uso (no Ally, com o Ollama ligado e sem Minecraft aberto):  node validar-real.js [--modelo qwen2.5-coder:7b] [--base http://127.0.0.1:11434]
   Saída: relatório curto + dados/autonomia/validacao-real.json */
const fs = require('fs'), os = require('os'), path = require('path');
const A = require('./autonomia'), T = require('./tarefas');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const modelo = arg('modelo', 'qwen2.5-coder:7b'), base = arg('base', 'http://127.0.0.1:11434');

const CASOS = [
  { nome: 'bug: soma subtrai', tipo: 'bug', objetivo: 'a funcao soma esta subtraindo em vez de somar', arquivos: { 'calc.js': 'function soma(a, b) {\n  return a - b;\n}\nfunction dobro(x) {\n  return x * 2;\n}\nmodule.exports = { soma, dobro };\n' },
    teste: c => c.soma(2, 3) === 5 && c.soma(-1, 1) === 0 && c.dobro(4) === 8 },
  { nome: 'bug: limite fora do intervalo', tipo: 'bug', objetivo: 'limitar(v,a,b) deve devolver sempre um valor entre a e b, mas esta devolvendo o minimo no lugar do maximo', arquivos: { 'calc.js': 'function limitar(v, a, b) {\n  return Math.max(b, Math.min(a, v));\n}\nmodule.exports = { limitar };\n' },
    teste: c => c.limitar(5, 0, 3) === 3 && c.limitar(-2, 0, 3) === 0 && c.limitar(2, 0, 3) === 2 },
  { nome: 'funcionalidade: criar funcao', tipo: 'funcionalidade', objetivo: 'acrescentar em calc.js a funcao media(lista) que devolve a media aritmetica (0 se a lista for vazia) e exporta-la', arquivos: { 'calc.js': 'function soma(a, b) {\n  return a + b;\n}\nmodule.exports = { soma };\n' },
    teste: c => c.soma(1, 2) === 3 && c.media([2, 4, 6]) === 4 && c.media([]) === 0 },
  { nome: 'otimizar sem mudar comportamento', tipo: 'otimizar', objetivo: 'otimizar contem(lista, x) para parar assim que achar, sem mudar o resultado', arquivos: { 'calc.js': 'function contem(lista, x) {\n  let achou = false;\n  for (let i = 0; i < lista.length; i++) {\n    if (lista[i] === x) achou = true;\n  }\n  return achou;\n}\nmodule.exports = { contem };\n' },
    teste: c => c.contem([1, 2, 3], 2) === true && c.contem([1, 2, 3], 9) === false && c.contem([], 1) === false },
];

/* Casos no CÓDIGO REAL do Estúdio 2D: planta-se um bug conhecido numa cópia e o portão funcional real (testes2d/testes-magia do original) julga. */
const REPO = path.resolve(__dirname, '..', '..'), ORIG = path.join(REPO, 'estudio-2d');
const REAIS = [
  { nome: 'real: bug de limite em nucleo2d.js', arquivo: 'nucleo2d.js', de: 'cl=(v,a,b)=>Math.min(b,Math.max(a,v))', para: 'cl=(v,a,b)=>Math.min(a,Math.max(b,v))', objetivo: 'o limitador de valores cl(v,a,b) esta devolvendo valores fora do intervalo entre a e b; corrija a funcao cl' },
  { nome: 'real: bug de limite em magia2d.js', arquivo: 'magia2d.js', de: 'cl=(v,a,b)=>Math.min(b,Math.max(a,v))', para: 'cl=(v,a,b)=>Math.max(a,Math.max(b,v))', objetivo: 'cl(v,a,b) deveria limitar v ao intervalo entre a e b mas nunca limita o maximo; corrija a funcao cl' },
];
async function casoReal(c, tmp) {
  const G = require('./funcional'), dados = path.join(tmp, 'real_' + c.nome.replace(/\W+/g, '_'), 'dados'), raiz = path.join(dados, 'areas', 'estudio2d'); fs.mkdirSync(raiz, { recursive: true });
  for (const f of ['nucleo2d.js', 'magia2d.js', 'fla2d.js', 'fla-ext.js']) fs.copyFileSync(path.join(ORIG, f), path.join(raiz, f));
  const alvo = path.join(raiz, c.arquivo), src = fs.readFileSync(alvo, 'utf8'); if (!src.includes(c.de)) return { caso: c.nome, ok: false, estado: 'pulado', motivo: 'o trecho a quebrar nao existe mais nesta versao do estudio', tokens: 0, passos: 0, segundos: 0 };
  fs.writeFileSync(alvo, src.replace(c.de, c.para));
  const antes = await G.portao({ raiz, original: ORIG, perfil: 'estudio' }); if (antes.codigo === 0) return { caso: c.nome, ok: false, estado: 'pulado', motivo: 'o bug plantado nao quebra nenhum teste; caso inutil', tokens: 0, passos: 0, segundos: 0 };
  const t0 = Date.now(); let r;
  try { const x = T.criar(dados, { projeto: 'estudio2d', raiz, original: ORIG, perfil: 'estudio', tipo: 'bug', objetivo: c.objetivo, modelo, modo: 'astra' }); r = await T.rodar(dados, x.id, { dados, base, portao: G.portao, ferramentas: path.join(REPO, 'astra-nucleo', 'dados', 'ferramentas') }, 'tudo'); }
  catch (e) { r = { estado: 'erro', motivo: e.message, tokens: 0, plano: [] }; }
  const depois = await G.portao({ raiz, original: ORIG, perfil: 'estudio' });
  return { caso: c.nome, ok: r.estado === 'concluida' && depois.codigo === 0, estado: r.estado, motivo: r.motivo, tokens: r.tokens, passos: (r.plano || []).length, segundos: Math.round((Date.now() - t0) / 1000), falhasAntes: antes.falhas.length, falhasDepois: depois.falhas.length };
}

(async () => {
  if (!(await A.ollamaLigado(base).catch(() => false))) { console.error(`Ollama nao respondeu em ${base}. Ligue-o e tente de novo.`); process.exit(2); }
  if (A.javaAberto()) { console.error('Ha um Java aberto (Minecraft): feche-o antes, a IA local nao roda junto.'); process.exit(2); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-real-')), saida = [];
  console.log(`Validando com ${modelo} em ${base}. Pastas temporarias: ${tmp}\n`);
  for (const c of CASOS) {
    const dados = path.join(tmp, c.nome.replace(/\W+/g, '_'), 'dados'), raiz = path.join(dados, 'areas', 'p'); fs.mkdirSync(raiz, { recursive: true });
    for (const [r, txt] of Object.entries(c.arquivos)) fs.writeFileSync(path.join(raiz, r), txt);
    const portao = async ({ raiz }) => { const f = path.join(raiz, 'calc.js'); try { delete require.cache[require.resolve(f)]; return c.teste(require(f)) ? { codigo: 0, saida: '', falhas: [], ms: 0 } : { codigo: 1, saida: 'teste funcional falhou', falhas: ['teste:funcional'], ms: 0 }; } catch (e) { return { codigo: 1, saida: String(e.message).slice(0, 200), falhas: ['erro:' + String(e.message).slice(0, 80)], ms: 0 }; } };
    const antes = (() => { try { return c.teste(require(path.join(raiz, 'calc.js'))) } catch { return false } })(); delete require.cache[require.resolve(path.join(raiz, 'calc.js'))];
    const t0 = Date.now(); let r;
    try { const x = T.criar(dados, { projeto: 'p', raiz, tipo: c.tipo, objetivo: c.objetivo, modelo, modo: 'astra' }); r = await T.rodar(dados, x.id, { dados, base, portao }, 'tudo'); }
    catch (e) { r = { estado: 'erro', motivo: e.message, tokens: 0, plano: [] }; }
    delete require.cache[require.resolve(path.join(raiz, 'calc.js'))]; const depois = (() => { try { return c.teste(require(path.join(raiz, 'calc.js'))) } catch { return false } })();
    const ok = r.estado === 'concluida' && depois; const seg = Math.round((Date.now() - t0) / 1000);
    saida.push({ caso: c.nome, ok, estado: r.estado, motivo: r.motivo, tokens: r.tokens, passos: (r.plano || []).length, segundos: seg, falhavaAntes: !antes });
    console.log(`${ok ? 'OK    ' : 'FALHOU'} ${c.nome} · ${r.estado} · ${r.tokens} tokens · ${seg}s${ok ? '' : ' · ' + String(r.motivo).slice(0, 160)}`);
  }
  if (!process.argv.includes('--sem-estudio') && fs.existsSync(ORIG)) for (const c of REAIS) { const r = await casoReal(c, tmp); saida.push(r); console.log(`${r.ok ? 'OK    ' : (r.estado === 'pulado' ? 'PULOU ' : 'FALHOU')} ${r.caso} · ${r.estado} · ${r.tokens} tokens · ${r.segundos}s${r.ok ? '' : ' · ' + String(r.motivo).slice(0, 160)}`); }
  const acertos = saida.filter(s => s.ok).length, tok = saida.reduce((n, s) => n + (s.tokens || 0), 0);
  console.log(`\n${acertos} de ${saida.filter(x => x.estado !== 'pulado').length} casos resolvidos com ${modelo} · ${tok} tokens locais no total`);
  try { const d = path.join(__dirname, '..', 'dados', 'autonomia'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'validacao-real.json'), JSON.stringify({ quando: A.agora(), modelo, acertos, total: saida.filter(x => x.estado !== 'pulado').length, tokens: tok, casos: saida }, null, 2)); } catch { }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { }
  process.exit(acertos === saida.filter(x => x.estado !== 'pulado').length ? 0 : 1);
})();

'use strict';
/* Testa o runner de desafios de ponta a ponta com javac REAL e um modelo-oraculo (a solucao de referencia), incluindo
   plano incompleto (exercita o reparo), erros na 1a tentativa (autocorrecao) e o desafio rodando sem teste de comportamento.
   Uso: node teste-desafios.js */
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const D = require('./desafios'), T = require('./tarefas'), G = require('./funcional'), A = require('./autonomia');
const R = []; let falhou = 0;
const t = async (n, f) => { try { const x = await f(); R.push('ok     ' + n + (typeof x === 'string' ? ' · ' + x : '')); } catch (e) { falhou++; R.push('FALHOU ' + n + ' · ' + e.message); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-des-')); let seq = 0;
const novoDados = () => { const d = path.join(tmp, 'w' + (++seq), 'dados'); fs.mkdirSync(d, { recursive: true }); return d; };
const sem = { javaAberto: () => false };
const java = D.listar({ lang: 'java' });

(async () => {
  await t('catalogo: ao menos 8 desafios java, niveis crescentes, cada um com inicio/solucao/testes', () => {
    assert(java.length >= 8, 'achou ' + java.length); assert(D.listar({ lang: 'luau' }).length >= 4 && D.listar({ lang: 'godot' }).length >= 5, 'faltam desafios luau/godot'); assert(java[0].nivel < java[java.length - 1].nivel);
    for (const c of D.listar()) for (const p of ['inicio', 'solucao', c.lang === 'godot' ? 'tests' : 'testes']) { const ok = fs.existsSync(path.join(c.dir, p)) || fs.existsSync(path.join(c.dir, 'solucao', p)); assert(ok, c.id + ' sem ' + p); }
    const cats = new Set(D.listar().flatMap(c => c.categorias)); for (const k of ['inventário', 'NPC', 'física', 'multiplayer', 'progressão']) assert(cats.has(k), 'falta categoria ' + k);
    return `${D.listar().length} desafios, categorias: ${[...cats].join(', ')}`;
  });
  for (const c of java) await t(`validar ${c.id}: o comeco falha e a solucao passa (javac real)`, async () => { const r = await D.validar(c); assert(r.ok, r.motivo); return `${r.solucao.testes.ok} testes, ${r.solucao.ms} ms`; });
  await t('luau sem o luau.exe: a logica de cada desafio e conferida num Lua comum (comeco falha, solucao passa)', async () => {
    const lua = ['lua', 'lua5.4', 'texlua'].some(n => { try { return require('child_process').spawnSync(n, ['-e', 'x=1']).status === 0; } catch { return false; } });
    if (!lua) return 'sem Lua nesta maquina: pulado';
    for (const c of D.listar({ lang: 'luau' })) { const r = await D.validar(c, { ferramentas: path.join(tmp, 'vazio') }); assert(r.ok, c.id + ': ' + r.motivo); assert(r.parcial && r.parcial.ok); }
    return D.listar({ lang: 'luau' }).length + ' desafios';
  });
  await t('godot sem o Godot: o desafio e marcado como "sem ferramenta" (validar no Ally), nunca como aprovado', async () => {
    const r = await D.validar(D.listar({ lang: 'godot' })[0], { ferramentas: path.join(tmp, 'vazio') }); assert(!r.ok && r.semFerramenta, r.motivo);
  });
  await t('estrutura dos desafios godot/luau: cada solucao cobre os arquivos que o comeco deixa errados e os testes existem', () => {
    for (const c of D.listar().filter(c => c.lang !== 'java')) {
      const ini = fs.existsSync(path.join(c.dir, 'inicio')), sol = fs.existsSync(path.join(c.dir, 'solucao')); assert(ini && sol, c.id);
      const t = path.join(c.dir, c.lang === 'godot' ? 'tests/run_all.gd' : 'testes/rodar.luau'); assert(fs.existsSync(t), c.id + ' sem ' + t);
      const txt = fs.readFileSync(t, 'utf8'); assert(/ASTRA_RESUMO/.test(txt) && /ASTRA_FALHA/.test(txt), c.id + ': teste fora do protocolo');
      assert(!fs.existsSync(path.join(c.dir, 'inicio', c.lang === 'godot' ? 'tests' : 'testes')), c.id + ': o comeco nao pode conter os testes (a IA os veria)');
    }
  });
  const res = [];
  for (const c of java) await t(`rodar ${c.id} com oraculo: aprovado por teste de verdade`, async () => {
    const dados = novoDados(); const r = await D.rodar(dados, c, { ...sem, chatDe: (cc, raiz) => D.oraculo(cc, raiz) }); res.push(r);
    assert(r.resolvido, `${r.estado}: ${r.motivo} ${r.falhasRestantes}`); assert.strictEqual(r.estado, 'concluida'); assert(r.testes.ok >= 7); assert.strictEqual(r.tokensExternos, 0);
    return `${r.tokens} tokens, ${r.arquivosTocados.length} arquivo(s)`;
  });
  const multi = java.find(c => c.id === 'j8-integracao') || java[java.length - 1];
  await t('plano incompleto: a verificacao final falha e o REPARO completa o trabalho', async () => {
    const r = await D.rodar(novoDados(), multi, { ...sem, chatDe: (cc, raiz) => D.oraculo(cc, raiz, { incompleto: true }) });
    assert(r.resolvido, r.estado + ': ' + r.motivo); assert(r.reparos >= 1, 'devia ter usado reparo'); return `${r.reparos} reparo(s)`;
  });
  await t('erro na 1a tentativa: autocorrecao resolve e grava licao geral', async () => {
    const dados = novoDados(), c = java[1]; const r = await D.rodar(dados, c, { ...sem, chatDe: (cc, raiz) => D.oraculo(cc, raiz, { erros: true }) });
    assert(r.resolvido, r.motivo); assert(r.tentativas > r.passos); const m = T.lerMemoria(dados); assert(m.licoes.some(l => /foi resolvido assim/.test(l.resumo)), 'sem licao de erro resolvido'); assert(m.licoes.some(l => l.projeto === '*'), 'sem licao geral');
  });
  await t('modelo que nao resolve: nao aprova (falhou) e o original do desafio nao muda', async () => {
    const c = java[0], dados = novoDados(), antes = fs.readFileSync(path.join(c.dir, 'inicio/src', fs.readdirSync(path.join(c.dir, 'inicio/src'))[0]), 'utf8');
    const ruim = async ({ pedido }) => ({ texto: /Voce planeja/.test(pedido) ? '{"passos":[{"arquivo":"src/' + fs.readdirSync(path.join(c.dir, 'inicio/src'))[0] + '","acao":"editar","descricao":"x"}]}' : 'sem blocos', tokens: 50 });
    const r = await D.rodar(dados, c, { ...sem, chat: ruim }); assert(!r.resolvido); assert.strictEqual(r.estado, 'falhou');
    assert.strictEqual(antes, fs.readFileSync(path.join(c.dir, 'inicio/src', fs.readdirSync(path.join(c.dir, 'inicio/src'))[0]), 'utf8'));
  });
  await t('IA nao consegue editar os testes: plano que mira testes/ e recusado', async () => {
    const c = java[0], dados = novoDados();
    const m = async ({ pedido }) => ({ texto: '{"passos":[{"arquivo":"testes/Testes.java","acao":"criar","descricao":"facilitar o teste"}]}', tokens: 10 });
    const r = await D.rodar(dados, c, { ...sem, chat: m }); assert(!r.resolvido); assert.strictEqual(r.estado, 'falhou');
  });
  await t('pontuacao e tabela: autonomia ponderada por nivel, tokens externos = 0', () => {
    const p = D.pontuar(res); assert.strictEqual(p.resolvidos, java.length); assert(p.autonomia >= 90, 'autonomia ' + p.autonomia); assert.strictEqual(p.tokensExternos, 0);
    assert(/resolvidos \d+\/\d+/.test(D.tabela(res, p))); const f = D.salvarRelatorio(novoDados(), { p, res }); assert(fs.existsSync(f)); return `${p.autonomia}% autonomia, nota de codigo ${p.notaCodigo}`;
  });
  await t('qualidade: acha TODO, println de depuracao e linha longa no que a IA adicionou', () => {
    const d = fs.mkdtempSync(path.join(tmp, 'q')), ini = path.join(d, 'i'), cur = path.join(d, 'c'); fs.mkdirSync(ini); fs.mkdirSync(cur);
    fs.writeFileSync(path.join(ini, 'A.java'), 'class A {\n}\n'); fs.writeFileSync(path.join(cur, 'A.java'), 'class A {\n  // TODO arrumar\n  void f() { System.out.println("x"); }\n  int g = ' + '1+'.repeat(80) + '1;\n}\n');
    const q = D.qualidade(cur, ini); assert.strictEqual(q.pendencias, 1); assert.strictEqual(q.depuracao, 1); assert.strictEqual(q.linhasLongas, 1); assert(q.nota < 100);
  });
  await t('aprendizado: a 2a rodada usa as licoes da 1a (medido em tokens/tentativas)', async () => {
    const dados = novoDados(), c = java[1]; const r = await D.aprendizado(dados, c, { ...sem, chatDe: (cc, raiz) => D.oraculo(cc, raiz, { erros: true }) });
    assert(r.primeira.resolvido && r.segunda.resolvido); assert(r.licoes > 0); return `economia ${r.economiaTokens}% em tokens`;
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(R.join('\n')); console.log(`\n${R.length - falhou}/${R.length} ok`); process.exit(falhou ? 1 : 0);
})();

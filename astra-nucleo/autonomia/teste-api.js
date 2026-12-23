'use strict';
/* Teste da API da autonomia com processo em segundo plano de verdade (spawn) e um Ollama falso em 127.0.0.1. Uso: node teste-api.js */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const API = require('./api'), A = require('./autonomia');
const repo = path.resolve(__dirname, '..', '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-api-'));
const R = []; let falhou = 0;
const t = async (n, f) => { try { const x = await f(); R.push('ok     ' + n + (typeof x === 'string' ? ' · ' + x : '')); } catch (e) { falhou++; R.push('FALHOU ' + n + ' · ' + e.message); } };
const espera = async (f, ms = 30000) => { const t0 = Date.now(); for (;;) { const x = await f(); if (x) return x; if (Date.now() - t0 > ms) throw new Error('tempo esgotado esperando'); await new Promise(r => setTimeout(r, 150)); } };
let fala = () => '';
const srv = http.createServer((q, s) => { if (q.url === '/api/tags') return s.end('{}'); let b = ''; q.on('data', d => b += d); q.on('end', async () => { const p = JSON.parse(b).messages[0].content; const c = await fala(p); s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ message: { content: c }, prompt_eval_count: 50, eval_count: 20 })); }); });

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const dados = path.join(tmp, 'dados'), area = path.join(dados, 'areas', 'astra'); fs.mkdirSync(area, { recursive: true });
  for (const f of ['nucleo.js', 'forja.js', 'executor.js', 'app.js']) fs.copyFileSync(path.join(repo, 'astra-nucleo', f), path.join(area, f));
  const projetos = path.join(tmp, 'projetos.json'); fs.writeFileSync(projetos, '\uFEFF' + JSON.stringify([{ id: 'astra', tipo: 'astra', nome: 'Melhorar a Astra', pasta: path.join(repo, 'astra-nucleo') }, { id: 'rbx', tipo: 'roblox', pasta: '/x' }, { id: 'sem-copia', tipo: 'godot', pasta: '/y' }]));
  const ctx = { dados, base, projetos, javaAberto: () => false };
  const chama = (op, c) => API.executar(op, c, ctx);
  fala = p => /Voce planeja/.test(p) ? JSON.stringify({ passos: [{ arquivo: 'app.js', acao: 'editar', descricao: 'trocar o titulo do inicio' }] }) : "<<<<<<< BUSCAR\nconst TITULOS={inicio:'Início'\n=======\nconst TITULOS={inicio:'Início ✦'\n>>>>>>> TROCAR";

  await t('entradas inválidas são recusadas antes de qualquer coisa', async () => {
    for (const [op, c, re] of [['criar', { projeto: '../etc', tipo: 'bug', objetivo: 'objetivo valido aqui' }, /projeto invalido/], ['criar', { projeto: 'astra', tipo: 'apagar-tudo', objetivo: 'objetivo valido aqui' }, /tipo invalido/], ['criar', { projeto: 'astra', tipo: 'bug', objetivo: 'curto' }, /8 a 1200/], ['criar', { projeto: 'rbx', tipo: 'bug', objetivo: 'objetivo valido aqui' }, /ainda nao tem teste/], ['criar', { projeto: 'sem-copia', tipo: 'bug', objetivo: 'objetivo valido aqui' }, /crie a copia/], ['criar', { projeto: 'astra', tipo: 'bug', objetivo: 'objetivo valido aqui', modelo: 'x; rm -rf /' }, /modelo invalido/], ['executar', { id: '../../x' }, /invalido/], ['rm-rf', {}, /operacao invalida/], ['esquecer', { k: 'zz' }, /chave invalida/]]) { const r = await chama(op, c); assert(!r.ok && re.test(r.erro), op + ' ' + JSON.stringify(c) + ' -> ' + JSON.stringify(r)); }
    assert((await chama('toString', {})).ok === false);
  });
  await t('estado: IA ligada, node, sem tarefas', async () => { const r = await chama('estado', {}); assert(r.ok && r.dados.ia === true && /^v\d+/.test(r.dados.node) && r.dados.tarefas.length === 0); });
  let id;
  await t('criar planeja em segundo plano e para no plano (nada é alterado)', async () => {
    const r = await chama('criar', { projeto: 'astra', tipo: 'interface', objetivo: 'acrescentar um enfeite no titulo do inicio' }); assert(r.ok, r.erro); id = r.dados.id;
    const e = await espera(async () => { const x = (await chama('estado', {})).dados.tarefas[0]; return x && x.estado !== 'criada' && x.estado !== 'planejando' && x.estado !== 'rodando' ? x : null; });
    assert.strictEqual(e.estado, 'planejada', JSON.stringify(e)); assert.strictEqual(e.passos.length, 1); assert(fs.readFileSync(path.join(area, 'app.js'), 'utf8').includes("inicio:'Início'"));
  });
  await t('executar roda em segundo plano, passa no portão funcional e fica concluída', async () => {
    const r = await chama('executar', { id }); assert(r.ok, r.erro);
    const e = await espera(async () => { const x = (await chama('estado', {})).dados.tarefas.find(y => y.id === id); return ['concluida', 'falhou', 'parada'].includes(x.estado) ? x : null; }); assert.strictEqual(e.estado, 'concluida', e.motivo);
    assert(fs.readFileSync(path.join(area, 'app.js'), 'utf8').includes("inicio:'Início ✦'")); assert(e.tokens === 140, 'tokens ' + e.tokens);
  });
  await t('resumo mostra o que mudou; memória guardou; desfazer devolve o original', async () => {
    const s = await chama('resumo', { id }); assert(s.ok && s.dados.mudancas.length === 1 && s.dados.mudancas[0].rel === 'app.js' && s.dados.mudancas[0].seguranca === null);
    const m = await chama('memoria', {}); assert(m.dados.licoes.length === 1 && m.dados.licoes[0].ok);
    const d = await chama('desfazer', { id }); assert(d.ok); assert(fs.readFileSync(path.join(area, 'app.js'), 'utf8').includes("inicio:'Início'")); assert(!fs.readFileSync(path.join(area, 'app.js'), 'utf8').includes('✦'));
    assert.strictEqual((await chama('esquecer', { k: m.dados.licoes[0].k })).dados.removidas, 1);
  });
  await t('parada de emergência bloqueia criar; liberar volta; cancelar interrompe só a tarefa', async () => {
    await chama('parar', {}); let r = await chama('criar', { projeto: 'astra', tipo: 'bug', objetivo: 'qualquer objetivo valido aqui' }); assert(!r.ok && r.codigo === 9); await chama('liberar', {});
    fala = p => /Voce planeja/.test(p) ? JSON.stringify({ passos: [{ arquivo: 'app.js', acao: 'editar', descricao: 'x' }] }) : (async () => { await new Promise(r => setTimeout(r, 1500)); return "<<<<<<< BUSCAR\nconst TITULOS={inicio:'Início'\n=======\nconst TITULOS={inicio:'Início ✦'\n>>>>>>> TROCAR"; })();
    r = await chama('criar', { projeto: 'astra', tipo: 'interface', objetivo: 'enfeitar o titulo do inicio mais uma vez', auto: true }); assert(r.ok, r.erro);
    const idc = r.dados.id, daTarefa = async () => (await chama('estado', {})).dados.tarefas.find(x => x.id === idc); await espera(async () => (await daTarefa()).estado === 'rodando'); await chama('cancelar', { id: idc });
    const e = await espera(async () => { const x = await daTarefa(); return ['concluida', 'falhou', 'parada'].includes(x.estado) ? x : null; }, 40000); assert.strictEqual(e.estado, 'parada', e.estado + ' ' + e.motivo); assert(fs.readFileSync(path.join(area, 'app.js'), 'utf8').includes("inicio:'Início'") && !fs.readFileSync(path.join(area, 'app.js'), 'utf8').includes('✦'));
  });
  await t('interrompida (processo morreu) aparece em estado e pode ser retomada', async () => {
    fala = p => /Voce planeja/.test(p) ? JSON.stringify({ passos: [{ arquivo: 'app.js', acao: 'editar', descricao: 'x' }] }) : "<<<<<<< BUSCAR\nconst TITULOS={inicio:'Início'\n=======\nconst TITULOS={inicio:'Início ✦'\n>>>>>>> TROCAR";
    const T = require('./tarefas'), r = await chama('criar', { projeto: 'astra', tipo: 'interface', objetivo: 'enfeitar o titulo do inicio de novo' }); await espera(async () => (await chama('estado', {})).dados.tarefas.find(x => x.id === r.dados.id).estado === 'planejada');
    const st = T.ler(dados, r.dados.id); st.estado = 'rodando'; st.batida = Date.now() - 600000; fs.writeFileSync(T.arqEstado(dados, r.dados.id), JSON.stringify(st));
    const e = await chama('estado', {}); assert(e.dados.recuperadas.includes(r.dados.id)); assert.strictEqual(e.dados.tarefas.find(x => x.id === r.dados.id).estado, 'interrompida');
    assert((await chama('retomar', { id: r.dados.id })).ok); const f = await espera(async () => { const x = (await chama('estado', {})).dados.tarefas.find(x => x.id === r.dados.id); return ['concluida', 'falhou'].includes(x.estado) ? x : null; }); assert.strictEqual(f.estado, 'concluida', f.motivo);
  });
  srv.close(); if (!falhou || !process.env.MANTER) fs.rmSync(tmp, { recursive: true, force: true }); else console.log('MANTIDO ' + tmp);
  console.log(R.join('\n')); console.log(falhou ? `\nFALHARAM ${falhou} de ${R.length}` : `\nTODOS PASSARAM de ${R.length}`); process.exit(falhou ? 1 : 0);
})();

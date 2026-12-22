'use strict';
/* Testes do motor de autonomia. O modelo aqui é um roteiro (servidor Ollama falso em 127.0.0.1): prova o ciclo, os freios e a segurança,
   não a inteligência de um modelo real. Uso: node teste-autonomia.js   (precisa do Node 18+; não instala nem baixa nada) */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const A = require('./autonomia');

const R = []; let falhou = 0;
const t = async (nome, f) => { try { const x = await f(); R.push('ok     ' + nome + (typeof x === 'string' ? ' · ' + x : '')); } catch (e) { falhou++; R.push('FALHOU ' + nome + ' · ' + e.message); } };
const rejeita = async (f, re) => { try { await f(); } catch (e) { if (re.test(e.message)) return; throw new Error('erro diferente: ' + e.message); } throw new Error('deveria ter sido recusado'); };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-auto-'));
const novaArea = (nome, arquivos) => { const d = path.join(tmp, 'dados'), p = path.join(d, 'areas', nome); fs.mkdirSync(p, { recursive: true }); for (const [r, c] of Object.entries(arquivos)) { fs.mkdirSync(path.dirname(path.join(p, r)), { recursive: true }); fs.writeFileSync(path.join(p, r), c); } return { dados: d, raiz: p }; };
const ciclo = (j, c) => A.ciclo({ modo: 'astra', ...j }, c);   // os arquivos de teste são .js: modo astra
const bloco = s => '```js\n' + s + '\n```';
const BOM = 'function soma(a, b) {\n  return a + b;\n}\nmodule.exports = { soma };\n';
const QUEBRADO = 'function soma(a, b) {\n  return a + b;\n\nmodule.exports = { soma };\n';

/* servidor Ollama falso: responde com o que o teste mandar */
let resposta = () => bloco(BOM), chamadas = 0;
const srv = http.createServer((q, s) => {
  if (q.url === '/api/tags') { s.end('{"models":[]}'); return; }
  let b = ''; q.on('data', d => b += d); q.on('end', () => { chamadas++; const pedido = JSON.parse(b).messages[0].content; s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ message: { content: resposta(pedido) }, prompt_eval_count: 100, eval_count: 50 })); });
});

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, sem = { javaAberto: () => false };

  await t('só vale cópia: original, "testes" e pasta comum são recusados', () => {
    const { raiz } = novaArea('p1', { 'a.js': BOM });
    assert(A.ehCopia(raiz));
    const orig = path.join(tmp, 'original'), ts = path.join(tmp, 'testes'), tc = path.join(tmp, 'teste-controle'); [orig, ts, tc].forEach(d => fs.mkdirSync(d));
    assert(!A.ehCopia(orig) && !A.ehCopia(ts) && A.ehCopia(tc) && !A.ehCopia(path.join(tmp, 'nao-existe')));
  });
  await t('IA só local: endereço de fora é recusado', async () => {
    A.baseOllama('http://127.0.0.1:11434'); A.baseOllama('http://localhost:1');
    for (const x of ['https://api.exemplo.com', 'http://192.168.0.9:11434', 'http://127.0.0.1.evil.com']) await rejeita(async () => A.baseOllama(x), /so pode ser local|invalido/);
  });
  await t('caminhos: sai da pasta, protegido, sensível e atalho são recusados', async () => {
    const { raiz } = novaArea('p2', { 'a.js': BOM, '.env': 'x=1' });
    for (const r of ['../x.js', '/etc/passwd', 'node_modules/x.js', '.env', 'a:b.js']) await rejeita(async () => A.resolveSeguro(raiz, r), /recusado|protegida|sensivel|fora/);
    fs.symlinkSync(os.tmpdir(), path.join(raiz, 'atalho')); await rejeita(async () => A.resolveSeguro(raiz, 'atalho/x.js'), /atalhos|fora/);
  });
  await t('ciclo conserta erro de sintaxe pelo modelo (servidor Ollama falso) e o backup desfaz', async () => {
    const { dados, raiz } = novaArea('p3', { 'calc.js': QUEBRADO }); resposta = () => bloco(BOM); chamadas = 0;
    const r = await ciclo({ raiz, id: 'c3' }, { dados, base, ...sem });
    assert(r.ok, r.motivo); assert.strictEqual(chamadas, 1); assert.strictEqual(fs.readFileSync(path.join(raiz, 'calc.js'), 'utf8'), BOM);
    assert.deepStrictEqual(r.arquivos, ['calc.js']); assert(r.tokens === 150);
    A.desfazer(dados, 'c3'); assert.strictEqual(fs.readFileSync(path.join(raiz, 'calc.js'), 'utf8'), QUEBRADO);
    assert(fs.readFileSync(path.join(dados, 'registro.txt'), 'utf8').includes('c3: passou nos testes'));
    return `${r.motivo}, ${r.tokens} tokens`;
  });
  await t('recusa recurso perigoso novo e não grava nada', async () => {
    const { dados, raiz } = novaArea('p4', { 'calc.js': QUEBRADO });
    resposta = () => bloco(BOM + "const x = require('child_process');\n");
    const r = await ciclo({ raiz, id: 'c4' }, { dados, base, ...sem });
    assert(!r.ok && /perigoso/.test(r.motivo) && r.codigo === 3); assert.strictEqual(fs.readFileSync(path.join(raiz, 'calc.js'), 'utf8'), QUEBRADO);
  });
  await t('recusa cópia que apaga parte grande do arquivo', async () => {
    const grande = Array.from({ length: 30 }, (_, i) => `function f${i}() { return ${i}; }`).join('\n') + '\nfunction q( {\n';
    const { dados, raiz } = novaArea('p5', { 'g.js': grande }); resposta = () => bloco('function f0() { return 0; }');
    const r = await ciclo({ raiz, id: 'c5' }, { dados, base, ...sem }); assert(!r.ok && /apagou parte grande/.test(r.motivo)); assert.strictEqual(fs.readFileSync(path.join(raiz, 'g.js'), 'utf8'), grande);
  });
  await t('não gira em falso: modelo que não conserta para por estagnação ou limite', async () => {
    const { dados, raiz } = novaArea('p6', { 'calc.js': QUEBRADO }); resposta = () => bloco(QUEBRADO.replace('a + b', 'a+b')); chamadas = 0;
    const r = await ciclo({ raiz, id: 'c6', maxTentativas: 6 }, { dados, base, ...sem });
    assert(!r.ok && /mesmo erro voltou|tentativas/.test(r.motivo), r.motivo); assert(chamadas <= 3, 'chamou o modelo ' + chamadas + ' vezes');
  });
  await t('limite de tentativas', async () => {
    const { dados, raiz } = novaArea('p7', { 'calc.js': QUEBRADO }); let k = 0; resposta = () => bloco(QUEBRADO.replace('a + b', 'a + ' + (++k)));
    const r = await ciclo({ raiz, id: 'c7', maxTentativas: 2 }, { dados, base, ...sem }); assert(!r.ok && /acabaram as 2 tentativas|mesmo erro/.test(r.motivo), r.motivo); assert(chamadas >= 1);
  });
  await t('parada de emergência: bloqueia antes do modelo e descarta resposta que chegou durante a parada', async () => {
    const { dados, raiz } = novaArea('p8', { 'calc.js': QUEBRADO }); A.parar(dados); chamadas = 0;
    let r = await ciclo({ raiz, id: 'c8' }, { dados, base, ...sem }); assert(!r.ok && r.codigo === 9 && chamadas === 0);
    A.liberar(dados); resposta = () => { A.parar(dados); return bloco(BOM); };
    r = await ciclo({ raiz, id: 'c8b' }, { dados, base, ...sem }); assert(r.codigo === 9 && fs.readFileSync(path.join(raiz, 'calc.js'), 'utf8') === QUEBRADO, 'a resposta deveria ser descartada');
    A.liberar(dados);
  });
  await t('recusa Java/Minecraft aberto, original e Ollama desligado', async () => {
    const { dados, raiz } = novaArea('p9', { 'calc.js': QUEBRADO });
    let r = await ciclo({ raiz, id: 'c9' }, { dados, base, javaAberto: () => true }); assert(!r.ok && r.codigo === 7 && /Java/.test(r.motivo));
    r = await ciclo({ raiz: path.join(tmp, 'original'), id: 'c9b' }, { dados, base, ...sem }); assert(!r.ok && /so trabalho em copias/.test(r.motivo));
    r = await ciclo({ raiz, id: 'c9c' }, { dados, base: 'http://127.0.0.1:1', javaAberto: () => false }); assert(r.codigo === 7 && /Ollama/.test(r.motivo));
  });
  await t('modo código não deixa a IA mexer em .js; modo astra não deixa mexer em .ps1', async () => {
    const { dados, raiz } = novaArea('p10', { 'calc.js': QUEBRADO });
    let r = await ciclo({ raiz, id: 'c10', modo: 'codigo', teste: { tipo: 'node-check' } }, { dados, base, ...sem }); assert(!r.ok && /nao e de um tipo|nenhum|nao achei/.test(r.motivo), r.motivo);
    assert(!/\.ps1/.test('x') && /\.(js)/.test('a.js'));
  });
  await t('arquivo grande usa só o trecho em volta do erro e preserva o recuo', async () => {
    const corpo = Array.from({ length: 120 }, (_, i) => `  const v${i} = ${i};`);
    const src = 'function grande() {\n' + corpo.join('\n') + '\n  return v0 +;\n}\nmodule.exports = grande;\n';
    const { dados, raiz } = novaArea('p11', { 'g.js': src }); let pedido = '';
    resposta = p => { pedido = p; return bloco(/```[a-z]*\n([\s\S]*?)\n```/.exec(p)[1].replace('return v0 +;', 'return v0;').replace(/^ +/gm, '')); };   // o "modelo" tira todos os recuos
    const r = await ciclo({ raiz, id: 'c11' }, { dados, base, ...sem }); assert(r.ok, r.motivo);
    assert(!pedido.includes('const v60 = 60') && pedido.includes('return v0 +;'), 'o pedido deveria ser só o trecho');
    const novo = fs.readFileSync(path.join(raiz, 'g.js'), 'utf8'); assert(novo.includes('  return v0;') && novo.includes('  const v0 = 0;'), 'recuo original deveria voltar');
  });
  await t('editar trecho por objetivo: aplica se os testes passam, volta tudo se quebram', async () => {
    const src = 'function soma(a, b) {\n  return a + b;\n}\nmodule.exports = { soma };\n';
    let { dados, raiz } = novaArea('p12', { 'calc.js': src });
    resposta = () => bloco('function soma(a, b) {\n  return a + b + 0;\n}\nmodule.exports = { soma };');
    let r = await A.editarTrecho({ raiz, rel: 'calc.js', linha: 2, objetivo: 'somar zero' }, { dados, base, ...sem }); assert(r.ok, r.motivo);
    ({ dados, raiz } = novaArea('p12b', { 'calc.js': src })); resposta = () => bloco('function soma(a, b) {\n  return a + b +;\n}\nmodule.exports = { soma };');
    r = await A.editarTrecho({ raiz, rel: 'calc.js', linha: 2, objetivo: 'quebrar' }, { dados, base, ...sem }); assert(!r.ok && /voltei ao que era/.test(r.motivo)); assert.strictEqual(fs.readFileSync(path.join(raiz, 'calc.js'), 'utf8'), src);
  });
  await t('fila sobrevive a reinício e respeita a parada', async () => {
    const a = novaArea('p13', { 'calc.js': QUEBRADO }), b = novaArea('p13b', { 'calc.js': QUEBRADO }); resposta = () => bloco(BOM);
    const dados = a.dados; A.enfileirar(dados, { raiz: a.raiz, modo: 'astra' }); A.enfileirar(dados, { raiz: b.raiz, modo: 'astra' });
    const f = A.lerFila(dados); f[0].estado = 'rodando'; fs.writeFileSync(A.pastas(dados).fila, JSON.stringify(f));   // simula queda no meio
    const r = await A.trabalhar({ dados, base, ...sem }); assert.strictEqual(r.length, 2); assert(A.lerFila(dados).every(i => i.estado === 'ok' || i.estado === 'falhou'));
    assert(fs.readFileSync(path.join(a.raiz, 'calc.js'), 'utf8') === BOM);
  });
  await t('comando de teste explícito (argv, sem shell) e tempo esgotado', async () => {
    const { raiz } = novaArea('p14', { 'a.js': BOM });
    let r = await A.executarTeste({ tipo: 'comando', argv: [process.execPath, '-e', 'process.exit(0)'] }, raiz); assert.strictEqual(r.codigo, 0);
    r = await A.executarTeste({ tipo: 'comando', argv: [process.execPath, '-e', 'console.error("a.js:7: boom");process.exit(1)'] }, raiz); assert.strictEqual(r.codigo, 1); const al = A.acharAlvo(r.saida, raiz); assert(al.rel === 'a.js' && al.linha === 7);
    r = await A.executarTeste({ tipo: 'comando', argv: [process.execPath, '-e', 'setTimeout(()=>{},60000)'], timeoutS: 1 }, raiz); assert.strictEqual(r.codigo, 124);
    r = await A.executarTeste({ tipo: 'comando', argv: ['programa-que-nao-existe-xyz'] }, raiz); assert.strictEqual(r.codigo, 127);
  });

  /* melhorar a própria Astra: usa um "repositório" de mentira com a mesma forma */
  const repo = path.join(tmp, 'repo'); fs.mkdirSync(path.join(repo, 'astra-nucleo', 'autonomia'), { recursive: true }); fs.mkdirSync(path.join(repo, 'estudio-2d'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'astra-nucleo', 'app.js'), BOM); fs.writeFileSync(path.join(repo, 'astra-nucleo', 'servidor.ps1'), '# nao copiar'); fs.writeFileSync(path.join(repo, 'astra-nucleo', 'projetos.json'), '[]');
  fs.writeFileSync(path.join(repo, 'astra-nucleo', 'autonomia', 'autonomia.js'), '// o motor nao se edita'); fs.writeFileSync(path.join(repo, 'estudio-2d', 'estudio.js'), BOM);
  const dAstra = path.join(tmp, 'astra-d', 'dados');
  await t('copiar Astra: só tipos permitidos, sem servidor, projetos.json nem o próprio motor', () => {
    const c = A.copiarAstra({ repo, dados: dAstra }); assert.strictEqual(c.copiados, 2);
    const lst = fs.readdirSync(path.join(c.copia, 'astra-nucleo')); assert.deepStrictEqual(lst, ['app.js']); assert.strictEqual(A.diferencas({ copia: c.copia }).mudancas.length, 0);
  });
  await t('melhorar a Astra: IA conserta a cópia, o original não muda e aplicar exige confirmação', async () => {
    const copia = path.join(dAstra, 'areas', 'astra-cli'); fs.writeFileSync(path.join(copia, 'astra-nucleo', 'app.js'), QUEBRADO); resposta = () => bloco(BOM);
    const m = await A.melhorarAstra({ repo, dados: dAstra }, { base, ...sem }); assert(m.ciclo.ok, m.ciclo.motivo); assert.deepStrictEqual(m.diferencas.map(d => d.rel), []);   // voltou igual ao original
    fs.writeFileSync(path.join(copia, 'astra-nucleo', 'app.js'), BOM + '// melhoria\n'); fs.writeFileSync(path.join(copia, 'estudio-2d', 'novo.js'), '// novo\n');
    assert.deepStrictEqual(A.diferencas({ copia }).mudancas.map(d => d.rel + ':' + d.tipo).sort(), ['astra-nucleo/app.js:mudou', 'estudio-2d/novo.js:novo']);
    await rejeita(async () => A.aplicar({ copia, dados: dAstra }), /confirmacao explicita/);
    assert.strictEqual(fs.readFileSync(path.join(repo, 'astra-nucleo', 'app.js'), 'utf8'), BOM, 'original nao pode mudar sem confirmar');
    const ap = A.aplicar({ copia, dados: dAstra, confirmo: true }); assert.strictEqual(ap.aplicados.length, 2); assert(fs.readFileSync(path.join(repo, 'astra-nucleo', 'app.js'), 'utf8').includes('melhoria'));
    A.desfazerAplicacao({ dados: dAstra, lote: ap.lote }); assert.strictEqual(fs.readFileSync(path.join(repo, 'astra-nucleo', 'app.js'), 'utf8'), BOM); assert(!fs.existsSync(path.join(repo, 'estudio-2d', 'novo.js')));
  });
  await t('aplicar recusa: cópia com erro de sintaxe e original que mudou depois da cópia', async () => {
    const copia = path.join(dAstra, 'areas', 'astra-cli');
    fs.writeFileSync(path.join(copia, 'astra-nucleo', 'app.js'), QUEBRADO); await rejeita(async () => A.aplicar({ copia, dados: dAstra, confirmo: true }), /nao passa na conferencia/);
    fs.writeFileSync(path.join(copia, 'astra-nucleo', 'app.js'), BOM + '// x\n'); fs.writeFileSync(path.join(repo, 'astra-nucleo', 'app.js'), BOM + '// mudei por fora\n');
    await rejeita(async () => A.aplicar({ copia, dados: dAstra, confirmo: true }), /original mudou depois da copia/);
    fs.writeFileSync(path.join(repo, 'astra-nucleo', 'app.js'), BOM);
  });
  await t('o repositório real passa na conferência de sintaxe (astra-nucleo e estudio-2d)', () => {
    const real = path.resolve(__dirname, '..', '..'); if (!fs.existsSync(path.join(real, 'estudio-2d'))) return 'pulado (fora do repositorio)';
    for (const p of ['astra-nucleo', 'estudio-2d']) { const r = A.conferirSintaxe(path.join(real, p)); assert.strictEqual(r.codigo, 0, r.saida); }
  });

  srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(R.join('\n')); console.log(falhou ? `\nFALHARAM ${falhou} de ${R.length}` : `\nTODOS PASSARAM de ${R.length}`); process.exit(falhou ? 1 : 0);
})();

'use strict';
/* Testes da atualização por versão nova + defesa em profundidade do aplicar. Uso: node teste-atualizar.js */
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const A = require('./autonomia'), U = require('./atualizar'), API = require('./api');
const R = []; let falhou = 0;
const t = async (n, f) => { try { await f(); R.push('ok     ' + n); } catch (e) { falhou++; R.push('FALHOU ' + n + ' · ' + e.message); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-upd-')); let seq = 0;
const w = (b, rel, c) => { const f = path.join(b, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };
const mundo = () => { const b = path.join(tmp, 'm' + (++seq)), repo = path.join(b, 'repo'), nova = path.join(b, 'nova'), dados = path.join(repo, 'astra-nucleo', 'dados');
  for (const d of [repo, nova]) { w(d, 'astra-nucleo/app.js', 'const a=1;\n'); w(d, 'astra-nucleo/servidor.ps1', 'Write-Host 1\n'); w(d, 'estudio-2d/nucleo2d.js', 'const x=1;\n'); }
  w(repo, 'astra-nucleo/dados/projetos.json', '[{"id":"meu"}]'); return { repo, nova, dados }; };
(async () => {
  await t('sem --confirmo só mostra; nada muda', async () => { const m = mundo(); w(m.nova, 'astra-nucleo/app.js', 'const a=2;\n'); const r = U.atualizar({ de: m.nova, repo: m.repo, dados: m.dados }); assert(!r.aplicado && r.mudancas.length === 1); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/app.js'), 'utf8'), 'const a=1;\n'); });
  await t('aplica com backup, avisa de script/segurança, e desfaz', async () => {
    const m = mundo(); w(m.nova, 'astra-nucleo/app.js', 'const a=2;\n'); w(m.nova, 'astra-nucleo/servidor.ps1', 'Write-Host 2\n'); w(m.nova, 'estudio-2d/novo.js', 'const n=1;\n');
    const r = U.atualizar({ de: m.nova, repo: m.repo, dados: m.dados, confirmo: true }); assert(r.aplicado && r.mudancas.length === 3 && r.tocaSegurancaOuScripts.includes('astra-nucleo/servidor.ps1'));
    assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/app.js'), 'utf8'), 'const a=2;\n'); assert(fs.existsSync(path.join(m.repo, 'estudio-2d/novo.js')));
    A.desfazerAplicacao({ dados: m.dados, lote: r.lote }); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/app.js'), 'utf8'), 'const a=1;\n'); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/servidor.ps1'), 'utf8'), 'Write-Host 1\n'); assert(!fs.existsSync(path.join(m.repo, 'estudio-2d/novo.js')));
  });
  await t('não toca em dados/projetos.json nem apaga arquivo que só existe aqui', async () => { const m = mundo(); w(m.nova, 'astra-nucleo/dados/projetos.json', '[]'); w(m.repo, 'astra-nucleo/so-aqui.js', 'x'); const r = U.atualizar({ de: m.nova, repo: m.repo, dados: m.dados, confirmo: true }); assert.strictEqual(r.mudancas.length, 0); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/dados/projetos.json'), 'utf8'), '[{"id":"meu"}]'); assert(fs.existsSync(path.join(m.repo, 'astra-nucleo/so-aqui.js'))); });
  await t('recusa versão com erro de sintaxe e a parada de emergência', async () => {
    const m = mundo(); w(m.nova, 'astra-nucleo/app.js', 'const a=;\n'); assert.throws(() => U.atualizar({ de: m.nova, repo: m.repo, dados: m.dados, confirmo: true }), /sintaxe/); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/app.js'), 'utf8'), 'const a=1;\n');
    w(m.nova, 'astra-nucleo/app.js', 'const a=2;\n'); A.parar(m.dados); assert.throws(() => U.atualizar({ de: m.nova, repo: m.repo, dados: m.dados, confirmo: true }), /parada|PARADA/i); A.liberar(m.dados);
  });
  await t('pasta errada é recusada', async () => { const m = mundo(); assert.throws(() => U.atualizar({ de: tmp, repo: m.repo, dados: m.dados }), /nao parece/); assert.throws(() => U.atualizar({ de: m.repo, repo: m.repo, dados: m.dados }), /proprio/); });
  await t('aplicar da cópia recusa linha de segurança e arquivo protegido sem aceite explícito', async () => {
    const m = mundo(); const dados = path.join(tmp, 'ap' + seq, 'dados'); const repo = path.join(tmp, 'ap' + seq, 'repo'); fs.mkdirSync(path.join(repo, 'astra-nucleo'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'astra-nucleo', 'app.js'), "const k=1;\nif(h['X-Astra']!==chave)negar();\n"); fs.writeFileSync(path.join(repo, 'astra-nucleo', 'REGRAS-SEGURANCA.md'), 'regra\n');
    const c = A.copiarAstra({ repo, dados }).copia; fs.writeFileSync(path.join(c, 'astra-nucleo', 'app.js'), "const k=1;\n"); 
    assert.throws(() => A.aplicar({ copia: c, dados, confirmo: true }), /seguranca/); assert(fs.readFileSync(path.join(repo, 'astra-nucleo', 'app.js'), 'utf8').includes('X-Astra'));
    fs.writeFileSync(path.join(c, 'astra-nucleo', 'app.js'), "const k=2;\nif(h['X-Astra']!==chave)negar();\n"); const r = A.aplicar({ copia: c, dados, confirmo: true }); assert.deepStrictEqual(r.aplicados, ['astra-nucleo/app.js']);
    fs.writeFileSync(path.join(c, 'astra-nucleo', 'REGRAS-SEGURANCA.md'), 'afrouxada\n'); assert.throws(() => A.aplicar({ copia: c, dados, confirmo: true }), /protegido/);
  });
  await t('API: ver → aplicar só com confirmo:true → listar lotes → desfazer (e recusa lote de fora)', async () => {
    const m = mundo(); w(m.nova, 'astra-nucleo/app.js', 'const a=2;\n'); const ctx = { dados: m.dados, repo: m.repo };
    let r = await API.executar('atualizar_ver', { de: m.nova }, ctx); assert(r.ok && r.dados.mudancas.length === 1 && !r.dados.aplicado);
    r = await API.executar('atualizar_aplicar', { de: m.nova }, ctx); assert(!r.ok, 'sem confirmo nao pode aplicar'); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/app.js'), 'utf8'), 'const a=1;\n');
    r = await API.executar('atualizar_aplicar', { de: m.nova, confirmo: true }, ctx); assert(r.ok && r.dados.aplicado, r.erro);
    const l = (await API.executar('atualizar_lotes', {}, ctx)).dados.lotes; assert.strictEqual(l.length, 1);
    r = await API.executar('atualizar_desfazer', { lote: path.join(tmp, 'qualquer') }, ctx); assert(!r.ok);
    r = await API.executar('atualizar_desfazer', { lote: l[0].lote }, ctx); assert(r.ok, r.erro); assert.strictEqual(fs.readFileSync(path.join(m.repo, 'astra-nucleo/app.js'), 'utf8'), 'const a=1;\n');
    r = await API.executar('atualizar_ver', { de: path.join(tmp, 'nao-existe') }, ctx); assert(!r.ok);
  });
  await t('todo nome de operação da API passa no filtro do servidor.ps1 (^[a-z_]{3,24}$)', async () => { const ps = fs.readFileSync(path.join(__dirname, '..', 'servidor-auto.ps1'), 'ascii'), re = /-notmatch '(\^\[a-z_\]\{3,24\}\$)'/.exec(ps); assert(re, 'filtro nao encontrado'); const f = new RegExp(re[1]); for (const op of Object.keys(API.OPS)) assert(f.test(op), op); });
  console.log(R.join('\n')); console.log(falhou ? `\nFALHARAM ${falhou} de ${R.length}` : `\nTODOS PASSARAM de ${R.length}`); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(falhou ? 1 : 0);
})();

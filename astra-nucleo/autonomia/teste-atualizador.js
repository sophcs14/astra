'use strict';
/* Testa o atualizador com repositórios git LOCAIS (sem rede), chave Ed25519 de teste, adulteração, falha com restauração automática, voltar, preservação e componentes. */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto'), assert = require('assert');
const A = require('./autonomia'), V = require('./atualizador'), L = require('./liberar-versao'), API = require('./api');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-atu-')); let n = 0, falhou = 0;
const t = async (nome, f) => { try { await f(); n++; console.log('ok  ' + nome); } catch (e) { falhou++; console.log('FALHOU ' + nome + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } };
const rec = async (f, re) => { try { await f(); } catch (e) { assert(e.recusa || /Recusa/.test(e.name) || e.message, 'sem mensagem'); assert(re.test(e.message), 'mensagem inesperada: ' + e.message); return e; } assert.fail('deveria ter recusado ' + re); };
const sh = (cwd, ...a) => { const r = cp.spawnSync('git', a, { cwd, encoding: 'utf8' }); assert.strictEqual(r.status, 0, 'git ' + a.join(' ') + ': ' + r.stderr); return r.stdout; };
const put = (raiz, rel, txt) => { const f = path.join(raiz, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); };
const rd = (raiz, rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');

/* árvore-base: o motor real (para o teste pós-troca rodar de verdade) + arquivos de exemplo */
function base(raiz, ver, extra = {}) {
  for (const f of fs.readdirSync(__dirname)) if (/\.(js|lua)$/.test(f) && !/^teste-/.test(f)) put(raiz, 'astra-nucleo/autonomia/' + f, fs.readFileSync(path.join(__dirname, f)));
  put(raiz, 'astra-nucleo/app.js', 'var v="velho";\n'); put(raiz, 'estudio-2d/estudio.js', 'var e="velho";\n'); put(raiz, 'astra-nucleo/projetos.json', '[{"id":"meu"}]');
  put(raiz, 'astra-nucleo/versao.json', JSON.stringify({ versao: ver, testes: [] }));
  for (const [k, v] of Object.entries(extra)) put(raiz, k, v);
}
const chaveA = path.join(tmp, 'chaveA.pem'), chaveB = path.join(tmp, 'chaveB.pem'); L.gerarChave(chaveA, path.join(tmp, 'x')); L.gerarChave(chaveB, path.join(tmp, 'x'));
let nOrig = 0;
/** cria um "GitHub" local com a versão nova assinada */
function origem(ver, mod, { chave = chaveA, assinar = true, testes = [] } = {}) {
  const dir = path.join(tmp, 'origem' + (++nOrig)); fs.mkdirSync(dir); base(dir, '1.0.0'); mod && mod(dir);
  sh(dir, 'init', '-q', '-b', 'main'); sh(dir, 'config', 'user.email', 't@t'); sh(dir, 'config', 'user.name', 't');
  const vj = A.lerJson(path.join(dir, 'astra-nucleo/versao.json'), {}); put(dir, 'astra-nucleo/versao.json', JSON.stringify({ ...vj, versao: ver, testes, novidades: ['novidade ' + ver] }));
  if (assinar) L.liberar({ repo: dir, versao: ver, chave, novidades: ['novidade ' + ver], testes });
  sh(dir, 'add', '-A'); sh(dir, 'commit', '-q', '-m', 'v' + ver); return 'file://' + dir.replace(/\\/g, '/');
}
const ambiente = () => { const d = path.join(tmp, 'amb' + (++nOrig)); const repo = path.join(d, 'repo'), dados = path.join(d, 'dados'); fs.mkdirSync(dados, { recursive: true }); base(repo, '1.0.0'); put(dados, 'memoria/licoes.json', '["minha memoria"]'); put(dados, 'projetos/meu/arq.txt', 'meu projeto'); put(repo, 'puppets-baixados/p.json', '{"p":1}'); return { repo, dados }; };
const preservado = ({ repo, dados }) => { assert.strictEqual(rd(dados, 'memoria/licoes.json'), '["minha memoria"]'); assert.strictEqual(rd(dados, 'projetos/meu/arq.txt'), 'meu projeto'); assert.strictEqual(rd(repo, 'astra-nucleo/projetos.json'), '[{"id":"meu"}]'); assert.strictEqual(rd(repo, 'puppets-baixados/p.json'), '{"p":1}'); };
const noop = () => { };

(async () => {
  const modOk = d => { put(d, 'astra-nucleo/app.js', 'var v="novo";\n'); put(d, 'estudio-2d/estudio.js', 'var e="novo";\n'); put(d, 'astra-nucleo/projetos.json', '[{"id":"DO-REPO-NAO-DEVE-ENTRAR"}]'); put(d, 'astra-nucleo/teste-ok.js', 'process.exit(0)\n'); };
  const imp = V.impressao(crypto.createPublicKey(crypto.createPrivateKey(fs.readFileSync(chaveA))).export({ type: 'spki', format: 'der' }).toString('base64'));

  await t('verificar: acha versao nova, novidades, assinatura e componentes', () => {
    const E = ambiente(), o = origem('1.1.0', modOk), r = V.verificar(E.dados, E.repo, { origem: o, teste: true, forcar: true });
    assert(!r.erro, r.erro); assert.strictEqual(r.atual, '1.0.0'); assert.strictEqual(r.nova, '1.1.0'); assert(r.haNova); assert.deepStrictEqual(r.novidades, ['novidade 1.1.0']);
    assert.strictEqual(r.confianca.estado, 'chave_nova'); assert.strictEqual(r.confianca.impressao, imp); assert.strictEqual(r.componentes.estudios.arquivos, 1); assert(r.componentes.nucleo.arquivos >= 1);
    assert.strictEqual(r.componentes.ferramentas.arquivos, 0); assert(!fs.readFileSync(path.join(E.repo, 'astra-nucleo/app.js'), 'utf8').includes('novo'), 'verificar nao pode alterar nada');
  });
  await t('verificar automatico: respeita o intervalo de 24 h (usa o cache)', () => {
    const E = ambiente(), o = origem('1.1.0', modOk); assert(V.devidaAuto(E.dados));
    V.verificar(E.dados, E.repo, { origem: o, teste: true, forcar: true }); assert(!V.devidaAuto(E.dados));
    const r = V.verificar(E.dados, E.repo, { origem: 'file:///nao/existe', teste: true }); assert(r.doCache && r.nova === '1.1.0');
  });
  await t('origem: so github.com/sophcs14/astra por https', () => {
    for (const o of ['https://github.com/outro/astra.git', 'http://github.com/sophcs14/astra.git', 'https://evil.com/sophcs14/astra', 'file:///tmp/x', 'git@github.com:sophcs14/astra.git', 'https://github.com/sophcs14/astra.git.evil.com/x'])
      assert.throws(() => V.origemSegura(o), /origem recusada/);
    assert.doesNotThrow(() => V.origemSegura(V.ORIGEM)); assert(!/token|@/.test(V.ORIGEM));
    const E = ambiente(); const r = V.verificar(E.dados, E.repo, { origem: 'file:///tmp/x', forcar: true }); assert(/origem recusada/.test(r.erro));
  });
  await t('primeira vez exige autorizar a impressao digital da chave', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk); const e = await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true }), /impressao digital/); assert.strictEqual(e.extra.precisa, 'confiar_chave');
    await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: 'aaaa' }), /impressao digital/);
    assert(!fs.existsSync(V.dirs(E.dados).confianca), 'nao pode fixar sem autorizacao');
  });
  await t('preparar → aplicar: troca so o que mudou, preserva dados/projetos/puppets, backup e historico', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk, { testes: ['astra-nucleo/teste-ok.js'] }), prog = [];
    const plano = V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }, (e, p, m) => prog.push(e));
    assert.strictEqual(plano.para, '1.1.0'); assert.strictEqual(plano.testes, 1); assert(['verificar', 'baixar', 'conferir', 'testar'].every(e => prog.includes(e)));
    assert(!plano.mudancas.some(m => /projetos\.json/.test(m.rel)), 'projetos.json nunca entra');
    assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n', 'preparar nao troca nada');
    const r = V.aplicar(E.dados, E.repo, plano, { autorizo: true }, (e) => prog.push(e));
    assert(prog.includes('backup') && prog.includes('aplicar')); assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="novo";\n'); assert.strictEqual(rd(E.repo, 'estudio-2d/estudio.js'), 'var e="novo";\n');
    assert.strictEqual(V.versaoLocal(E.repo).versao, '1.1.0'); preservado(E);
    assert(fs.existsSync(path.join(V.dirs(E.dados).backups, r.backup, 'antes/astra-nucleo/app.js')));
    assert.strictEqual(V.lerHist(E.dados)[0].resultado, 'ok'); assert(fs.readFileSync(A.pastas(E.dados).registro, 'utf8').includes('ATUALIZADOR'));
    assert.strictEqual(V.estado(E.dados, E.repo).chaveFixada, imp);
  });
  await t('aplicar exige autorizacao e respeita a parada de emergencia', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk), plano = V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp });
    await rec(() => V.aplicar(E.dados, E.repo, plano, {}), /autorizacao/); A.parar(E.dados); await rec(() => V.aplicar(E.dados, E.repo, plano, { autorizo: true }), /PARADA/); A.liberar(E.dados);
    assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n');
  });
  await t('voltar à versão anterior (e guarda o estado de agora)', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk), plano = V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }); const r = V.aplicar(E.dados, E.repo, plano, { autorizo: true });
    await rec(() => V.voltar(E.dados, E.repo, { id: r.backup }), /autorizacao/); await rec(() => V.voltar(E.dados, E.repo, { autorizo: true, id: '../x' }), /invalido/);
    V.voltar(E.dados, E.repo, { autorizo: true, id: r.backup });
    assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n'); assert.strictEqual(V.versaoLocal(E.repo).versao, '1.0.0'); preservado(E);
    assert.strictEqual(V.lerHist(E.dados)[0].tipo, 'voltar'); assert(V.backups(E.dados).length >= 1);
  });
  await t('falha depois de trocar → restaura sozinho (arquivos novos ficam guardados, nao apagados)', async () => {
    const E = ambiente(), o = origem('1.1.0', d => { modOk(d); put(d, 'astra-nucleo/novo-arquivo.js', 'var n=1;\n'); }), plano = V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp });
    assert(plano.mudancas.some(m => m.tipo === 'novo'));
    await rec(() => V.aplicar(E.dados, E.repo, plano, { autorizo: true, falharDepois: true }), /RESTAURADA/);
    assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n'); assert.strictEqual(V.versaoLocal(E.repo).versao, '1.0.0'); assert(!fs.existsSync(path.join(E.repo, 'astra-nucleo/novo-arquivo.js'))); preservado(E);
    const h = V.lerHist(E.dados)[0]; assert.strictEqual(h.resultado, 'falhou_restaurado');
    assert(fs.existsSync(path.join(V.dirs(E.dados).backups, h.backup, 'novos-removidos/astra-nucleo/novo-arquivo.js')));
  });
  await t('teste pós-troca de verdade reprova (arquivo do motor quebrado) → restaura', async () => {
    const E = ambiente(), o = origem('1.1.0', d => { modOk(d); put(d, 'astra-nucleo/autonomia/autonomia.js', "'use strict'; throw new Error('quebrado');\n"); }), plano = V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp });
    await rec(() => V.aplicar(E.dados, E.repo, plano, { autorizo: true }), /RESTAURADA.*teste pos-troca/s);
    assert(rd(E.repo, 'astra-nucleo/autonomia/autonomia.js').includes('DADOS_PADRAO')); assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n');
  });
  await t('testes da versão nova falham → nada é trocado', async () => {
    const E = ambiente(), o = origem('1.1.0', d => { modOk(d); put(d, 'astra-nucleo/teste-ruim.js', 'console.log("ruim"); process.exit(3)\n'); }, { testes: ['astra-nucleo/teste-ruim.js'] });
    await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }), /testes da versao nova falharam/); assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n');
    const o2 = origem('1.1.0', modOk, { testes: ['../fora.js', 'astra-nucleo/app.js'] }); await rec(() => V.preparar(E.dados, E.repo, { origem: o2, teste: true, confiarChave: imp }), /teste invalido/);
  });
  await t('erro de sintaxe na versão nova é barrado antes de trocar', async () => {
    const E = ambiente(), o = origem('1.1.0', d => { modOk(d); put(d, 'astra-nucleo/app.js', 'var = ;\n'); }); await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }), /erro de sintaxe/);
  });
  await t('adulteração: arquivo alterado depois de assinado é recusado (SHA-256)', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk), dir = o.replace('file://', ''); put(dir, 'astra-nucleo/app.js', 'var v="MALICIOSO";\n'); sh(dir, 'commit', '-qam', 'adulterado');
    await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }), /integridade: SHA-256/); assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n');
  });
  await t('adulteração: arquivo extra fora do manifesto é recusado', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk), dir = o.replace('file://', ''); put(dir, 'astra-nucleo/backdoor.js', 'x'); sh(dir, 'add', '-A'); sh(dir, 'commit', '-qm', 'extra');
    await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }), /fora do manifesto/);
  });
  await t('assinatura inválida/ausente: recusa, e só aplica com autorização extra explícita', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk), dir = o.replace('file://', ''), mp = path.join(dir, 'MANIFESTO-VERSAO.json'), m = JSON.parse(fs.readFileSync(mp, 'utf8'));
    m.assinatura = Buffer.alloc(64, 1).toString('base64'); fs.writeFileSync(mp, JSON.stringify(m)); sh(dir, 'commit', '-qam', 'assinatura ruim');
    const e = await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }), /SEM assinatura/); assert.strictEqual(e.extra.precisa, 'aceitar_sem_assinatura');
    const p = V.preparar(E.dados, E.repo, { origem: o, teste: true, aceitoSemAssinatura: true }); assert.strictEqual(p.confianca.estado, 'sem_assinatura');
    const E2 = ambiente(), o2 = origem('1.1.0', modOk, { assinar: false }); await rec(() => V.preparar(E2.dados, E2.repo, { origem: o2, teste: true }), /SEM assinatura/);
  });
  await t('chave diferente da fixada é recusada (mesmo com assinatura valida)', async () => {
    const E = ambiente(), o1 = origem('1.1.0', modOk); V.preparar(E.dados, E.repo, { origem: o1, teste: true, confiarChave: imp });
    const o2 = origem('1.2.0', modOk, { chave: chaveB }); await rec(() => V.preparar(E.dados, E.repo, { origem: o2, teste: true, confiarChave: 'x', aceitoSemAssinatura: true }), /OUTRA CHAVE/);
  });
  await t('versão igual ou menor que a instalada é recusada', async () => {
    const E = ambiente(), o = origem('1.0.0', modOk); await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp }), /nao e mais nova/);
  });
  await t('componentes independentes: so os estudios', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk), plano = V.preparar(E.dados, E.repo, { origem: o, teste: true, confiarChave: imp, componentes: ['estudios'] });
    assert(plano.mudancas.every(m => m.comp === 'estudios') && plano.mudancas.length === 1); V.aplicar(E.dados, E.repo, plano, { autorizo: true });
    assert.strictEqual(rd(E.repo, 'estudio-2d/estudio.js'), 'var e="novo";\n'); assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="velho";\n');
    assert.strictEqual(V.estado(E.dados, E.repo).componentes.estudios.versao, '1.1.0'); assert.strictEqual(V.estado(E.dados, E.repo).componentes.nucleo.versao, '1.0.0');
    await rec(() => V.preparar(E.dados, E.repo, { origem: o, teste: true, componentes: ['nada'], permitirIgualOuMenor: true }), /nenhum componente/);
  });
  await t('job em segundo plano (mesmo fluxo da interface): verificar e atualizar com progresso e erro legivel', async () => {
    const E = ambiente(), o = origem('1.1.0', modOk);
    V.iniciarJob(E.dados, E.repo, { tipo: 'verificar' }, { emProcesso: true }); await V.rodarJob(E.dados, E.repo, { origem: o, teste: true });
    let j = V.lerJob(E.dados); assert.strictEqual(j.estado, 'concluido'); assert(/1\.1\.0/.test(j.mensagem));
    V.iniciarJob(E.dados, E.repo, { tipo: 'atualizar', autorizo: true }, { emProcesso: true }); await rec(() => V.rodarJob(E.dados, E.repo, { origem: o, teste: true }), /impressao digital/);
    j = V.lerJob(E.dados); assert.strictEqual(j.estado, 'erro'); assert(/impressao digital/.test(j.erro)); assert.strictEqual(j.extra.precisa, 'confiar_chave');
    V.iniciarJob(E.dados, E.repo, { tipo: 'atualizar', autorizo: true, confiarChave: imp }, { emProcesso: true }); await V.rodarJob(E.dados, E.repo, { origem: o, teste: true });
    j = V.lerJob(E.dados); assert.strictEqual(j.estado, 'concluido'); assert.strictEqual(j.pct, 100); assert.strictEqual(rd(E.repo, 'astra-nucleo/app.js'), 'var v="novo";\n'); preservado(E);
  });
  await t('Windows: lancador mudou + autorizado → roda o criar-exe.ps1 existente; falha dele mantem o .exe atual', async () => {
    for (const status of [0, 1]) {
      const E = ambiente(), o = origem('1.1.0', d => { modOk(d); put(d, 'astra-nucleo/lancador/L.cs', 'class L{}'); }), chamadas = [];
      V.iniciarJob(E.dados, E.repo, { tipo: 'atualizar', autorizo: true, confiarChave: imp, recompilar: true }, { emProcesso: true });
      await V.rodarJob(E.dados, E.repo, { origem: o, teste: true, executarPs: p => (chamadas.push(p), { status }) });
      assert(/criar-exe\.ps1$/.test(chamadas[0])); const j = V.lerJob(E.dados); assert.strictEqual(j.estado, 'concluido'); assert(status ? /falhou/.test(j.mensagem) : /recompilado/.test(j.mensagem)); assert.strictEqual(V.lerHist(E.dados)[0].tipo, 'recompilar-exe');
    }
    const E = ambiente(), o = origem('1.1.0', d => { modOk(d); put(d, 'astra-nucleo/lancador/L.cs', 'class L{}'); }), chamadas = [];
    V.iniciarJob(E.dados, E.repo, { tipo: 'atualizar', autorizo: true, confiarChave: imp }, { emProcesso: true }); await V.rodarJob(E.dados, E.repo, { origem: o, teste: true, executarPs: p => chamadas.push(p) }); assert.strictEqual(chamadas.length, 0, 'sem autorizacao nao recompila');
  });
  await t('job travado/morto é marcado como interrompido, sem tocar na versão atual', () => {
    const E = ambiente(); V.iniciarJob(E.dados, E.repo, { tipo: 'atualizar' }, { emProcesso: true }); const f = V.dirs(E.dados).job, j = A.lerJson(f, {}); j.pid = 2 ** 22 + 7; j.atualizado = Date.now() - 60000; fs.writeFileSync(f, JSON.stringify(j));
    const e = V.estado(E.dados, E.repo); assert.strictEqual(e.job.estado, 'erro'); assert(/mantida/.test(e.job.mensagem));
  });
  await t('API: iniciar exige autorizacao; componente invalido recusado; estado devolve versao e historico', async () => {
    const E = ambiente(), ctx = { dados: E.dados, projetos: path.join(E.dados, 'p.json'), repo: E.repo };
    assert.match((await API.executar('atualiza_iniciar', {}, ctx)).erro, /autorizacao/); assert.match((await API.executar('atualiza_iniciar', { autorizo: true, componentes: ['x'] }, ctx)).erro, /componente invalido/);
    assert.match((await API.executar('atualiza_voltar', { id: '20260101000000-1.0.0' }, ctx)).erro, /autorizacao/);
    const r = await API.executar('atualiza_estado', {}, ctx); assert(r.ok && r.dados.atual === '1.0.0' && Array.isArray(r.dados.historico) && r.dados.origem === V.ORIGEM); assert(!JSON.stringify(r.dados).match(/ghp_|token/i));
    for (const op of ['atualiza_estado', 'atualiza_verificar', 'atualiza_iniciar', 'atualiza_voltar']) assert(/^[a-z_]{3,24}$/.test(op), op + ' nao passa na ponte do PowerShell');
  });
  await t('liberar-versao: chave privada nunca dentro do repositório; manifesto confere com a assinatura', () => {
    const d = path.join(tmp, 'rel'); base(d, '1.0.0'); assert.throws(() => L.gerarChave(path.join(d, 'k.pem'), d), /dentro do repositorio/); assert.throws(() => L.liberar({ repo: d, versao: '1.2.0', chave: path.join(d, 'k.pem') }), /dentro do repositorio|nao encontrada/);
    const r = L.liberar({ repo: d, versao: '1.2.0', chave: chaveA }); assert.strictEqual(r.impressao, imp); const m = V.lerManifesto(fs.readFileSync(path.join(d, 'MANIFESTO-VERSAO.json'), 'utf8')); assert(V.conferirAssinatura(m).valida);
    assert(!JSON.stringify(m).includes('PRIVATE')); assert(!('astra-nucleo/projetos.json' in m.corpo.arquivos)); assert(!Object.keys(m.corpo.arquivos).some(k => A.SENSIVEL.test(k)));
    const adulterado = { ...m, bruto: m.bruto.replace('1.2.0', '9.9.9') }; assert(!V.conferirAssinatura(adulterado).valida);
  });
  await t('Mac: o script gerado compila (montar), verifica, instala com ASTRA_SIM e nao mexe em quarentena/Gatekeeper', () => {
    const E = ambiente(), sh1 = V.planoMac(E.dados, { stage: path.join(tmp, 'stage-x') }), s = fs.readFileSync(sh1, 'utf8');
    assert(/montar-mac\.sh/.test(s) && /verificar-mac\.sh/.test(s) && /ASTRA_SIM=1 bash instalar-mac\.sh/.test(s)); assert(!/xattr|spctl|--master-disable|rm -rf/.test(s));
    assert.strictEqual(cp.spawnSync('bash', ['-n', sh1]).status, 0);
    assert(V.ehMac('/Applications/Astra.app/Contents/Resources/EclipseLink') && !V.ehMac('C:\\astra'));
  });
  await t('Mac: marca de resultado fecha job e historico (sucesso e falha)', () => {
    for (const ok of [true, false]) {
      const E = ambiente(), D = V.dirs(E.dados); V.iniciarJob(E.dados, E.repo, { tipo: 'atualizar' }, { emProcesso: true }); const j = V.lerJob(E.dados); fs.writeFileSync(D.job, JSON.stringify({ ...j, etapa: 'compilar', plano: { de: '1.0.0', para: '1.1.0' } }));
      fs.writeFileSync(D.marca, JSON.stringify({ ok, msg: ok ? 'instalado' : 'a compilacao local falhou' })); const e = V.estado(E.dados, E.repo);
      assert.strictEqual(e.job.estado, ok ? 'concluido' : 'erro'); assert.strictEqual(e.historico[0].resultado, ok ? 'ok' : 'falhou_mantida_a_anterior');
    }
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${n} ok, ${falhou} falhou`); process.exit(falhou ? 1 : 0);
})();

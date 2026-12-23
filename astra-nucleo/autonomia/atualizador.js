'use strict';
/* Atualizador integrado da Astra (Windows/Ally e macOS). Fonte: SOMENTE o repositório https://github.com/sophcs14/astra (branch main).
   - O repositório é privado: usa o `git` do sistema com as credenciais que VOCÊ já tem (Git Credential Manager / Chaves do macOS). Nenhum token é lido, guardado ou escrito aqui.
   - Integridade e assinatura: MANIFESTO-VERSAO.json (SHA-256 de cada arquivo) assinado com Ed25519. A chave pública é "fixada" (confiança na 1ª vez) só com a sua autorização e,
     depois disso, versão assinada por outra chave é recusada. Sem assinatura válida, só com autorização extra explícita.
   - Nada é aplicado sem autorização; os testes rodam em área separada ANTES de trocar; backup completo antes; falhou => restaura sozinho; histórico e "voltar".
   - Nunca toca em dados/, projetos.json, projetos, puppets-baixados, memórias, modelos de IA, configurações, node_modules, ferramentas baixadas. Nunca desliga Defender/Gatekeeper/firewall nem remove quarentena. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const A = require('./autonomia'), U = require('./atualizar');
const { Recusa } = A;

const ORIGEM = 'https://github.com/sophcs14/astra.git', RAMO = 'main';
const ORIGEM_OK = /^https:\/\/github\.com\/sophcs14\/astra(\.git)?$/i;
const COMPONENTES = {
  nucleo: { nome: 'Núcleo da Astra (servidor, app, scripts)', ehDele: r => r.startsWith('astra-nucleo/') && !r.startsWith('astra-nucleo/autonomia/') || r === 'PROJETO.md' || r === 'README.md' },
  autonomia: { nome: 'Motor de autonomia da IA', ehDele: r => r.startsWith('astra-nucleo/autonomia/') },
  estudios: { nome: 'Estúdios (2D, IA, web)', ehDele: r => /^(estudio-2d|estudio-ia|mac-web)\//.test(r) },
  ferramentas: { nome: 'Ferramentas (FFDec, pacotes Mac)', ehDele: r => /^(ffdec|pkg-mac)\//.test(r) }
};
const ETAPAS = ['verificar', 'baixar', 'conferir', 'testar', 'backup', 'aplicar', 'compilar', 'concluir'];
const HORAS_AUTO = 24;
const ehMac = repo => /\.app[\\/]Contents[\\/]Resources/.test(repo);

const dirs = dados => { const raiz = path.join(path.resolve(dados), 'atualizacao'); return { raiz, cache: path.join(raiz, 'cache.git'), stage: path.join(raiz, 'stage'), backups: path.join(raiz, 'backups'), estado: path.join(raiz, 'estado.json'), job: path.join(raiz, 'job.json'), historico: path.join(raiz, 'historico.json'), confianca: path.join(raiz, 'confianca.json'), marca: path.join(raiz, 'mac-resultado.json') }; };
const dentro = (pai, f) => { const r = path.resolve(f), p = path.resolve(pai) + path.sep; return r.startsWith(p); };
const apaga = (base, f) => { if (!dentro(base, f)) throw new Recusa('recusei apagar fora da area do atualizador: ' + f, 1); fs.rmSync(f, { recursive: true, force: true }); };

/* ---------- versão ---------- */
const semver = v => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? m.slice(1).map(Number) : null; };
function cmpVer(a, b) { const x = semver(a), y = semver(b); if (!x || !y) throw new Recusa('versao invalida: ' + (x ? b : a), 1); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; }
function versaoLocal(repo) { const j = A.lerJson(path.join(repo, 'astra-nucleo', 'versao.json'), null); return j && semver(j.versao) ? j : { versao: '1.0.0', componentes: Object.keys(COMPONENTES), testes: [] }; }

/* ---------- git (usa as credenciais do sistema; nunca pergunta nem guarda senha) ---------- */
function git(args, opt = {}) {
  const r = cp.spawnSync('git', args, { cwd: opt.cwd, encoding: 'utf8', timeout: opt.timeout || 120000, maxBuffer: 64 * 1048576, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' } });
  if (r.error) throw new Recusa('git indisponivel: ' + r.error.message + ' (instale o Git e entre na sua conta do GitHub uma vez)', 2);
  if (r.status !== 0) throw new Recusa('git falhou: ' + String(r.stderr || r.stdout || '').replace(/https?:\/\/[^@\s]*@/g, 'https://').trim().slice(0, 300), 2);
  return r.stdout;
}
function origemSegura(o) { if (!ORIGEM_OK.test(String(o))) throw new Recusa('origem recusada (so github.com/sophcs14/astra via https): ' + String(o).replace(/\/\/[^@/]*@/, '//'), 3); return o; }
/** Atualiza o cache (clone raso do main). Em testes, `origem` pode ser um repositório local — só por quem chama o módulo, nunca pela API. */
function buscar(dados, origem, teste) {
  const D = dirs(dados); A.mkdir(D.raiz);
  if (!teste) origemSegura(origem);
  if (!fs.existsSync(path.join(D.cache, 'HEAD'))) git(['init', '--bare', '-q', D.cache]);
  git(['--git-dir', D.cache, 'fetch', '-q', '--depth', '1', '--no-tags', origem, `+${RAMO}:refs/remotes/o/${RAMO}`], { timeout: 300000 });
  return git(['--git-dir', D.cache, 'rev-parse', `refs/remotes/o/${RAMO}`]).trim();
}
const mostrar = (dados, rel) => { try { return git(['--git-dir', dirs(dados).cache, 'show', `refs/remotes/o/${RAMO}:${rel}`]); } catch { return null; } };

/* ---------- manifesto e assinatura (Ed25519, módulo crypto do Node) ---------- */
const impressao = pubB64 => crypto.createHash('sha256').update(Buffer.from(pubB64, 'base64')).digest('hex').match(/.{4}/g).slice(0, 8).join(':');
function lerManifesto(txt) {
  let m; try { m = JSON.parse(txt); } catch { throw new Recusa('manifesto ilegivel', 4); }
  if (!m || typeof m.corpo !== 'string') throw new Recusa('manifesto sem corpo', 4);
  let c; try { c = JSON.parse(m.corpo); } catch { throw new Recusa('corpo do manifesto invalido', 4); }
  if (!c || !c.arquivos || typeof c.arquivos !== 'object' || !semver(c.versao)) throw new Recusa('manifesto incompleto', 4);
  for (const [r, h] of Object.entries(c.arquivos)) if (!/^[\w.@+ \-]+(\/[\w.@+ \-]+)*$/.test(r) || r.includes('..') || !/^[0-9a-f]{64}$/.test(h)) throw new Recusa('manifesto com caminho/hash invalido: ' + r, 4);
  return { corpo: c, bruto: m.corpo, assinatura: m.assinatura || null };
}
function conferirAssinatura(m) {
  if (!m.assinatura || !m.corpo.chave) return { valida: false, motivo: 'sem assinatura' };
  try { const pub = crypto.createPublicKey({ key: Buffer.from(m.corpo.chave, 'base64'), format: 'der', type: 'spki' }); return crypto.verify(null, Buffer.from(m.bruto), pub, Buffer.from(m.assinatura, 'base64')) ? { valida: true, impressao: impressao(m.corpo.chave) } : { valida: false, motivo: 'assinatura nao confere' }; }
  catch (e) { return { valida: false, motivo: 'assinatura ilegivel: ' + e.message }; }
}
const chaveFixada = dados => A.lerJson(dirs(dados).confianca, null);
function fixarChave(dados, pubB64, imp) { A.gravaJson(dirs(dados).confianca, { chave: pubB64, impressao: imp, quando: A.agora() }); A.registrar(dados, 'ATUALIZADOR: chave publica de releases fixada ' + imp); }

/** Avalia a confiança de um manifesto: assinatura + chave fixada. */
function confiancaDe(dados, m) {
  const s = conferirAssinatura(m), fx = chaveFixada(dados);
  const r = { assinada: s.valida, motivo: s.motivo || null, impressao: s.impressao || null, chaveFixada: !!fx, chaveConfere: !!(fx && s.valida && fx.chave === m.corpo.chave) };
  r.estado = !s.valida ? 'sem_assinatura' : fx ? (r.chaveConfere ? 'confiavel' : 'chave_diferente') : 'chave_nova';
  return r;
}

/* ---------- estado / histórico / job ---------- */
const lerHist = dados => A.lerJson(dirs(dados).historico, []);
function hist(dados, e) { const h = lerHist(dados); h.unshift({ quando: A.agora(), ...e }); A.gravaJson(dirs(dados).historico, h.slice(0, 60)); A.registrar(dados, `ATUALIZADOR: ${e.tipo} ${e.de || ''}->${e.para || ''} ${e.resultado || ''} ${e.erro ? '(' + e.erro.slice(0, 120) + ')' : ''}`); }
const lerJob = dados => A.lerJson(dirs(dados).job, null);
function pidVivo(p) { try { process.kill(p, 0); return true; } catch { return false; } }
function gravaJob(dados, j) { A.gravaJson(dirs(dados).job, { ...j, atualizado: Date.now() }); }
function etapa(dados, nome, pct, msg, extra = {}) { const j = lerJob(dados) || {}; gravaJob(dados, { ...j, etapa: nome, etapas: ETAPAS, pct, mensagem: msg, ...extra }); }

/* ---------- 1) verificar ---------- */
function mudancasDe(manifestoC, repo) {
  const por = {}; for (const k of Object.keys(COMPONENTES)) por[k] = { nome: COMPONENTES[k].nome, arquivos: 0, novos: 0 };
  for (const [rel, h] of Object.entries(manifestoC.arquivos)) {
    const k = Object.keys(COMPONENTES).find(c => COMPONENTES[c].ehDele(rel)); if (!k || U.FORA_REL(rel) || A.SENSIVEL.test(rel)) continue;
    const f = path.join(repo, rel);
    if (!fs.existsSync(f)) { por[k].arquivos++; por[k].novos++; } else if (A.sha(fs.readFileSync(f)) !== h) por[k].arquivos++;
  }
  return por;
}
function verificar(dados, repo, o = {}) {
  const D = dirs(dados), atual = versaoLocal(repo), est = A.lerJson(D.estado, {});
  if (!o.forcar && est.verificadoEm && Date.now() - est.verificadoEm < HORAS_AUTO * 3600e3 && !est.erro) return { ...est, doCache: true, atual: atual.versao };
  A.checaParadaPublica(dados);
  const rel = { atual: atual.versao, verificadoEm: Date.now(), mac: ehMac(repo) };
  try {
    const commit = buscar(dados, o.origem || ORIGEM, o.teste), vj = mostrar(dados, 'astra-nucleo/versao.json'), mf = mostrar(dados, 'MANIFESTO-VERSAO.json');
    if (!vj) throw new Recusa('o repositorio ainda nao publicou astra-nucleo/versao.json', 5);
    const nova = JSON.parse(vj); if (!semver(nova.versao)) throw new Recusa('versao remota invalida', 5);
    Object.assign(rel, { nova: nova.versao, commit, data: nova.data || null, novidades: (nova.novidades || []).slice(0, 30).map(String), haNova: cmpVer(nova.versao, atual.versao) > 0, testes: nova.testes || [] });
    if (mf) { const m = lerManifesto(mf); rel.confianca = confiancaDe(dados, m); rel.componentes = mudancasDe(m.corpo, repo); if (m.corpo.versao !== nova.versao) { rel.confianca.estado = 'incoerente'; rel.confianca.motivo = 'versao do manifesto difere de versao.json'; } }
    else rel.confianca = { estado: 'sem_assinatura', assinada: false, motivo: 'repositorio sem MANIFESTO-VERSAO.json' };
    A.registrar(dados, `ATUALIZADOR: verificou ${atual.versao} -> ${nova.versao} (${rel.confianca.estado})`);
  } catch (e) { rel.erro = e.message; rel.codigo = e.codigo || 1; A.registrar(dados, 'ATUALIZADOR: verificacao falhou: ' + e.message.slice(0, 160)); }
  A.gravaJson(D.estado, rel); return rel;
}

/* ---------- 2) preparar: baixar para área separada, conferir e testar ---------- */
function extrair(dados) { const D = dirs(dados); if (fs.existsSync(D.stage)) apaga(D.raiz, D.stage); A.mkdir(D.stage); git(['--git-dir', D.cache, '--work-tree', D.stage, 'checkout', '-f', `refs/remotes/o/${RAMO}`, '--', '.'], { timeout: 300000 }); return D.stage; }
function sintaxe(stage, rels) {
  const erros = [];
  for (const r of rels) { const f = path.join(stage, r); try {
    if (/\.json$/.test(r)) JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
    else if (/\.m?js$/.test(r) && !/\.html?$/.test(r)) { const s = fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''); if (/\.mjs$/.test(r)) continue; new (require('vm').Script)(s, { filename: r }); }
  } catch (e) { erros.push(r + ': ' + String(e.message).split('\n')[0]); } }
  return erros;
}
function rodarTestes(stage, testes, onTeste) {
  const falhas = [];
  for (const t of testes) {
    if (!/^astra-nucleo\/(autonomia\/)?teste[\w.-]*\.js$/.test(t) || !fs.existsSync(path.join(stage, t))) { falhas.push(t + ': teste invalido ou ausente'); continue; }
    if (onTeste) onTeste(t);
    const r = cp.spawnSync(process.execPath, [path.basename(t)], { cwd: path.join(stage, path.dirname(t)), encoding: 'utf8', timeout: 240000, windowsHide: true, env: { ...process.env, ASTRA_ATUALIZACAO_TESTE: '1' } });
    if (r.status !== 0) falhas.push(`${t}: ${r.error ? r.error.message : 'saiu com ' + r.status}\n${(r.stdout || '').trim().split('\n').slice(-6).join('\n')}${(r.stderr || '').trim().split('\n').slice(-4).join('\n')}`);
  }
  return falhas;
}
function preparar(dados, repo, o = {}, prog = () => { }) {
  A.checaParadaPublica(dados);
  const D = dirs(dados); prog('verificar', 8, 'Consultando o repositório…');
  const commit = buscar(dados, o.origem || ORIGEM, o.teste); prog('baixar', 25, 'Baixando a versão nova para uma área separada…');
  const stage = extrair(dados), mf = mostrar(dados, 'MANIFESTO-VERSAO.json');
  prog('conferir', 40, 'Conferindo integridade, origem e assinatura…');
  const vloc = versaoLocal(repo), vj = A.lerJson(path.join(stage, 'astra-nucleo', 'versao.json'), null);
  if (!vj || !semver(vj.versao)) throw new Recusa('versao.json ausente ou invalido na versao nova', 5);
  if (!o.permitirIgualOuMenor && cmpVer(vj.versao, vloc.versao) <= 0) throw new Recusa(`a versao do repositorio (${vj.versao}) nao e mais nova que a instalada (${vloc.versao})`, 5);
  let conf, manifesto = null;
  if (mf) { manifesto = lerManifesto(mf); conf = confiancaDe(dados, manifesto); if (manifesto.corpo.versao !== vj.versao) throw new Recusa('versao do manifesto difere de versao.json', 4); }
  else conf = { estado: 'sem_assinatura', assinada: false, motivo: 'repositorio sem MANIFESTO-VERSAO.json' };
  if (conf.estado === 'chave_diferente') throw new Recusa('A ASSINATURA E DE OUTRA CHAVE que a fixada neste computador. Recusado (pode ser adulteracao). Se voce trocou a chave de proposito, apague dados/atualizacao/confianca.json sabendo o risco.', 4);
  if (conf.estado === 'incoerente') throw new Recusa(conf.motivo, 4);
  if (conf.estado === 'chave_nova') { if (o.confiarChave !== conf.impressao) throw new Recusa('Primeira vez: confira a impressao digital da chave de release (' + conf.impressao + ') e autorize fixá-la.', 6, { precisa: 'confiar_chave', impressao: conf.impressao }); }
  if (conf.estado === 'sem_assinatura' && o.aceitoSemAssinatura !== true) throw new Recusa('Versao SEM assinatura valida (' + conf.motivo + '). Para aplicar assim e preciso autorizar explicitamente "aceitar sem assinatura".', 6, { precisa: 'aceitar_sem_assinatura' });
  // integridade: cada arquivo do manifesto confere e nada fora do manifesto entra
  const lis = U.listaTudo(stage), mudar = [], comps = (o.componentes && o.componentes.length ? o.componentes : Object.keys(COMPONENTES)).filter(c => COMPONENTES[c]);
  if (!comps.length) throw new Recusa('nenhum componente valido escolhido', 1);
  if (manifesto) {
    for (const r of lis) { const h = manifesto.corpo.arquivos[r]; if (!h) throw new Recusa('arquivo fora do manifesto (possivel adulteracao): ' + r, 4); if (A.sha(fs.readFileSync(path.join(stage, r))) !== h) throw new Recusa('integridade: SHA-256 nao confere em ' + r, 4); }
    for (const r of Object.keys(manifesto.corpo.arquivos)) if (!fs.existsSync(path.join(stage, r))) throw new Recusa('arquivo do manifesto faltando: ' + r, 4);
  }
  if (conf.estado === 'chave_nova') fixarChave(dados, manifesto.corpo.chave, conf.impressao);
  for (const r of lis) { const k = Object.keys(COMPONENTES).find(c => COMPONENTES[c].ehDele(r)); if (!k || !comps.includes(k)) continue; const l = path.join(repo, r); const novo = fs.readFileSync(path.join(stage, r)); if (!fs.existsSync(l)) mudar.push({ rel: r, tipo: 'novo', comp: k }); else if (A.sha(novo) !== A.sha(fs.readFileSync(l))) mudar.push({ rel: r, tipo: 'mudou', comp: k }); }
  prog('testar', 55, 'Testando a versão nova antes de trocar…');
  const erros = sintaxe(stage, mudar.map(m => m.rel)); if (erros.length) throw new Recusa('erro de sintaxe na versao nova, nada foi alterado:\n' + erros.join('\n'), 4);
  const falhas = o.pularTestes ? [] : rodarTestes(stage, vj.testes || [], t => prog('testar', 60, 'Teste: ' + t));
  if (falhas.length) throw new Recusa('os testes da versao nova falharam; a versao atual foi mantida:\n' + falhas.join('\n'), 7);
  return { de: vloc.versao, para: vj.versao, commit, confianca: conf, componentes: comps, mudancas: mudar, novidades: vj.novidades || [], stage, lancador: mudar.some(m => /^astra-nucleo\/lancador\//.test(m.rel)), testes: (vj.testes || []).length };
}

/* ---------- 3) aplicar (backup → trocar → testar → restaurar se falhar) ---------- */
function backupDe(dados, repo, rels, meta) {
  const D = dirs(dados), id = A.stamp() + '-' + meta.de, dir = path.join(D.backups, id); A.mkdir(dir);
  const itens = []; for (const rel of rels) { const f = path.join(repo, rel); if (fs.existsSync(f)) { const b = path.join(dir, 'antes', rel); A.mkdir(path.dirname(b)); fs.copyFileSync(f, b); itens.push({ rel, existia: true }); } else itens.push({ rel, existia: false }); }
  A.gravaJson(path.join(dir, 'info.json'), { ...meta, id, itens, quando: A.agora() }); return { id, dir, itens };
}
function restaurar(dados, repo, dir) {
  const info = A.lerJson(path.join(dir, 'info.json'), null); if (!info) throw new Recusa('backup sem info.json', 1);
  const q = path.join(dir, 'novos-removidos'); let n = 0;
  for (const it of info.itens) {
    const dst = path.join(repo, it.rel); if (!dentro(repo, dst)) continue;
    if (it.existia) { A.mkdir(path.dirname(dst)); fs.copyFileSync(path.join(dir, 'antes', it.rel), dst); n++; }
    else if (fs.existsSync(dst)) { A.mkdir(path.dirname(path.join(q, it.rel))); fs.renameSync(dst, path.join(q, it.rel)); n++; }   // arquivo que a atualizacao criou: guardado, nao apagado
  }
  return n;
}
function fumaca(repo, dados) {
  const cli = path.join(repo, 'astra-nucleo', 'autonomia', 'astra-auto.js');
  const r = cp.spawnSync(process.execPath, [cli, 'status', '--dados', dados], { encoding: 'utf8', timeout: 60000, windowsHide: true, cwd: repo });
  if (r.status !== 0) throw new Error('teste pos-troca falhou: ' + ((r.stderr || r.stdout || r.error?.message || '') + '').trim().split('\n').slice(-3).join(' | '));
}
function copiarAtomico(origem, dst) { A.mkdir(path.dirname(dst)); const t = dst + '.novo-' + process.pid; fs.copyFileSync(origem, t); fs.renameSync(t, dst); }
function aplicar(dados, repo, plano, o = {}, prog = () => { }) {
  if (o.autorizo !== true) throw new Recusa('aplicar a atualizacao exige a sua autorizacao (botao "Atualizar Astra")', 1);
  A.checaParadaPublica(dados);
  const rels = plano.mudancas.map(m => m.rel); prog('backup', 70, `Salvando a versão ${plano.de} (backup de ${rels.length} arquivo(s))…`);
  const bk = backupDe(dados, repo, rels, { tipo: 'atualizar', de: plano.de, para: plano.para, componentes: plano.componentes, commit: plano.commit });
  try {
    prog('aplicar', 80, 'Instalando os arquivos novos…');
    for (const m of plano.mudancas) copiarAtomico(path.join(plano.stage, m.rel), path.join(repo, m.rel));
    if (o.falharDepois) throw new Error('falha simulada (teste)');
    for (const m of plano.mudancas) if (A.sha(fs.readFileSync(path.join(repo, m.rel))) !== A.sha(fs.readFileSync(path.join(plano.stage, m.rel)))) throw new Error('arquivo gravado difere do baixado: ' + m.rel);
    prog('aplicar', 90, 'Testando a versão instalada…'); (o.fumaca || fumaca)(repo, dados);
  } catch (e) {
    const n = restaurar(dados, repo, bk.dir);
    hist(dados, { tipo: 'atualizar', de: plano.de, para: plano.para, resultado: 'falhou_restaurado', erro: e.message, backup: bk.id });
    throw new Recusa(`A atualizacao falhou e a versao anterior foi RESTAURADA automaticamente (${n} arquivo(s)). Motivo: ${e.message}`, 8);
  }
  const inst = A.lerJson(path.join(dirs(dados).raiz, 'instalado.json'), { componentes: {} }); for (const c of plano.componentes) inst.componentes[c] = { versao: plano.para, quando: A.agora() }; inst.versao = plano.para; A.gravaJson(path.join(dirs(dados).raiz, 'instalado.json'), inst);
  hist(dados, { tipo: 'atualizar', de: plano.de, para: plano.para, resultado: 'ok', backup: bk.id, arquivos: rels.length, componentes: plano.componentes });
  return { backup: bk.id, arquivos: rels.length };
}

/* ---------- Mac: reaproveita o sistema de compilação local já validado (montar → verificar → instalar) ---------- */
function planoMac(dados, plano) {
  const D = dirs(dados), mac = path.join(plano.stage, 'astra-nucleo', 'mac'), q = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const sh = path.join(D.raiz, 'instalar-mac-atualizacao.sh');
  const corpo = `#!/bin/bash
# Gerado pelo atualizador da Astra. Compila LOCALMENTE (montar-mac.sh), confere (verificar-mac.sh) e instala (instalar-mac.sh).
# Nao remove quarentena, nao desliga o Gatekeeper. O Astra.app antigo fica como Astra.app.anterior-<data>. Seus dados em ~/Library/Application Support/Astra nao sao tocados.
set -u; R=${q(D.marca)}; L=${q(path.join(D.raiz, 'mac-atualizacao.log'))}
fim() { printf '{"ok":%s,"msg":"%s","quando":"%s"}\\n' "$1" "$2" "$(date '+%Y-%m-%d %H:%M:%S')" > "$R"; exit "$3"; }
cd ${q(mac)} || fim false "pasta de montagem ausente" 1
{ bash montar-mac.sh && echo MONTADO; } >>"$L" 2>&1 || fim false "a compilacao local falhou (veja mac-atualizacao.log); a Astra atual nao foi alterada" 1
APP="$(ls -dt saida/*/Astra.app 2>/dev/null | head -1)"; [ -d "$APP" ] || fim false "Astra.app nao foi gerado" 1
bash verificar-mac.sh "$APP" >>"$L" 2>&1 || fim false "a verificacao do app novo falhou; a Astra atual nao foi alterada" 1
for i in $(seq 1 120); do pgrep -f AstraJanela >/dev/null 2>&1 || break; sleep 1; done
pgrep -f AstraJanela >/dev/null 2>&1 && fim false "feche a Astra para concluir a instalacao (nada foi trocado)" 1
ASTRA_SIM=1 bash instalar-mac.sh "$APP" >>"$L" 2>&1 || fim false "a instalacao falhou; o app anterior foi mantido (veja o log)" 1
fim true "instalado" 0
`;
  A.mkdir(D.raiz); fs.writeFileSync(sh, corpo, { mode: 0o700 }); return sh;
}
function iniciarMac(dados, plano) {
  const D = dirs(dados); try { fs.unlinkSync(D.marca); } catch { }
  const sh = planoMac(dados, plano); const f = cp.spawn('/bin/bash', [sh], { detached: true, stdio: 'ignore' }); f.unref(); return sh;
}
/** Se o instalador Mac terminou (a Astra nova abriu), fecha o job e o histórico. */
function fecharMac(dados) {
  const D = dirs(dados), r = A.lerJson(D.marca, null), j = lerJob(dados); if (!r || !j || j.tipo !== 'atualizar' || j.etapa !== 'compilar') return;
  try { fs.unlinkSync(D.marca); } catch { }
  const p = j.plano || {};
  hist(dados, { tipo: 'atualizar-mac', de: p.de, para: p.para, resultado: r.ok ? 'ok' : 'falhou_mantida_a_anterior', erro: r.ok ? undefined : r.msg });
  gravaJob(dados, { ...j, estado: r.ok ? 'concluido' : 'erro', etapa: 'concluir', pct: r.ok ? 100 : j.pct, mensagem: r.ok ? 'Astra atualizada. Abra a versão nova.' : r.msg, erro: r.ok ? null : r.msg });
}

/* ---------- 4) voltar à versão anterior ---------- */
function backups(dados) { return lerHist(dados).filter(h => h.tipo === 'atualizar' && h.resultado === 'ok' && h.backup).map(h => ({ id: h.backup, de: h.de, para: h.para, quando: h.quando })); }
function voltar(dados, repo, o = {}) {
  if (o.autorizo !== true) throw new Recusa('voltar exige a sua autorizacao', 1); A.checaParadaPublica(dados);
  const id = String(o.id || ''); if (!/^\d{14}-\d+\.\d+\.\d+$/.test(id)) throw new Recusa('backup invalido', 1);
  const dir = path.join(dirs(dados).backups, id); if (!fs.existsSync(path.join(dir, 'info.json'))) throw new Recusa('backup nao encontrado', 1);
  if (ehMac(repo)) {
    const app = repo.replace(/(\.app)[\\/]Contents[\\/]Resources.*$/, '$1'), pai = path.dirname(app), ant = fs.existsSync(pai) ? fs.readdirSync(pai).filter(n => /^Astra\.app\.anterior-/.test(n)).sort().pop() : null;
    if (!ant) throw new Recusa('nao achei o Astra.app.anterior-* ao lado do app atual; abra-o manualmente', 1);
    const rev = `${path.basename(app)}.revertida-${A.stamp()}`; fs.renameSync(app, path.join(pai, rev)); fs.renameSync(path.join(pai, ant), app);
    hist(dados, { tipo: 'voltar-mac', de: versaoLocal(repo).versao, para: A.lerJson(path.join(dir, 'info.json'), {}).de, resultado: 'ok', backup: id }); return { mac: true, aviso: 'Feche e abra a Astra. A versao que saiu ficou como ' + rev };
  }
  const info = A.lerJson(path.join(dir, 'info.json'), {}), de = versaoLocal(repo).versao;
  const atual = backupDe(dados, repo, info.itens.map(i => i.rel), { tipo: 'voltar', de, para: info.de });       // guarda o estado de agora antes de voltar
  try { const n = restaurar(dados, repo, dir); hist(dados, { tipo: 'voltar', de, para: info.de, resultado: 'ok', backup: id, desfazer: atual.id, arquivos: n }); return { arquivos: n, aviso: 'Feche e abra a Astra para valer.' }; }
  catch (e) { restaurar(dados, repo, atual.dir); throw new Recusa('voltar falhou e o estado anterior foi restaurado: ' + e.message, 8); }
}

/* ---------- job em segundo plano (o servidor nunca espera a rede) ---------- */
const CLI = path.join(__dirname, 'astra-auto.js');
function iniciarJob(dados, repo, pedido, extra = {}) {
  const D = dirs(dados), j = lerJob(dados);
  if (j && j.estado === 'rodando' && j.pid && pidVivo(j.pid) && Date.now() - (j.atualizado || 0) < 20 * 60000) throw new Recusa('ja existe uma atualizacao/verificacao em andamento', 1);
  A.mkdir(D.raiz); gravaJob(dados, { estado: 'rodando', tipo: pedido.tipo, etapa: 'verificar', etapas: ETAPAS, pct: 2, mensagem: 'Iniciando…', pedido, inicio: Date.now() });
  if (extra.emProcesso) return null;
  const fd = fs.openSync(path.join(D.raiz, 'saida.log'), 'a');
  const f = cp.spawn(process.execPath, [CLI, 'atualiza-rodar', '--dados', dados, '--repo', repo], { detached: true, stdio: ['ignore', fd, fd], windowsHide: true }); f.unref(); fs.closeSync(fd);
  gravaJob(dados, { ...lerJob(dados), pid: f.pid }); return f.pid;
}
async function rodarJob(dados, repo, opc = {}) {
  const j = lerJob(dados); if (!j || !j.pedido) throw new Recusa('nenhum pedido pendente', 1); const p = j.pedido, prog = (e, pct, m) => etapa(dados, e, pct, m, { estado: 'rodando' });
  try {
    if (p.tipo === 'verificar') { const r = verificar(dados, repo, { forcar: true, ...opc }); if (r.erro) throw new Recusa(r.erro, r.codigo); gravaJob(dados, { ...lerJob(dados), estado: 'concluido', etapa: 'verificar', pct: 100, mensagem: r.haNova ? `Nova versão ${r.nova} disponível.` : 'A Astra já está na versão mais recente.' }); return r; }
    const plano = preparar(dados, repo, { ...opc, componentes: p.componentes, confiarChave: p.confiarChave, aceitoSemAssinatura: p.aceitoSemAssinatura }, prog);
    if (ehMac(repo) && !opc.simularMac) {
      etapa(dados, 'compilar', 75, 'Compilando a Astra localmente (pode levar alguns minutos)…', { plano: { de: plano.de, para: plano.para } }); iniciarMac(dados, plano);
      hist(dados, { tipo: 'atualizar-mac', de: plano.de, para: plano.para, resultado: 'compilando' }); return plano;
    }
    const r = aplicar(dados, repo, plano, { autorizo: p.autorizo === true, ...opc }, prog);
    let aviso = 'Pronto. Feche e abra a Astra para usar a versão ' + plano.para + '.';
    if (plano.lancador) {
      if (p.recompilar === true && (process.platform === 'win32' || opc.executarPs)) {      // Ally: reaproveita o criar-exe.ps1 existente (ele mesmo guarda o .exe antigo em backup)
        etapa(dados, 'compilar', 95, 'Recompilando o Astra.exe com o criar-exe.ps1 (autorizado)…', { estado: 'rodando' });
        const r = (opc.executarPs || ((ps1) => cp.spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1], { encoding: 'utf8', timeout: 300000, windowsHide: true })))(path.join(repo, 'astra-nucleo', 'criar-exe.ps1'));
        aviso += r.status === 0 ? ' Astra.exe recompilado.' : ' A recompilação do Astra.exe falhou (o .exe atual foi mantido e continua funcionando): rode criar-exe.ps1 depois.';
        hist(dados, { tipo: 'recompilar-exe', de: plano.de, para: plano.para, resultado: r.status === 0 ? 'ok' : 'falhou_mantido_o_atual' });
      } else aviso += ' O lançador (Astra.exe) mudou: rode "criar-exe.ps1" (ou reinstale) quando quiser; o atual continua funcionando.';
    }
    gravaJob(dados, { ...lerJob(dados), estado: 'concluido', etapa: 'concluir', pct: 100, mensagem: aviso, plano: { de: plano.de, para: plano.para }, backup: r.backup }); return plano;
  } catch (e) { gravaJob(dados, { ...lerJob(dados), estado: 'erro', mensagem: e.message, erro: e.message, codigo: e.codigo || 1, extra: e.extra || null }); throw e; }
}

/* ---------- visão para a interface ---------- */
function estado(dados, repo) {
  fecharMac(dados);
  const j = lerJob(dados); if (j && j.estado === 'rodando' && j.etapa !== 'compilar' && (!j.pid || !pidVivo(j.pid)) && Date.now() - (j.atualizado || 0) > 15000) { gravaJob(dados, { ...j, estado: 'erro', erro: 'o processo da atualizacao terminou sem concluir; a versao atual foi mantida', mensagem: 'A atualização foi interrompida; a versão atual foi mantida.' }); }
  const v = versaoLocal(repo), inst = A.lerJson(path.join(dirs(dados).raiz, 'instalado.json'), { componentes: {} });
  return { atual: v.versao, plataforma: ehMac(repo) ? 'mac' : process.platform === 'win32' ? 'windows' : 'pasta', componentes: Object.fromEntries(Object.entries(COMPONENTES).map(([k, c]) => [k, { nome: c.nome, versao: inst.componentes[k]?.versao || v.versao }])), ultimaVerificacao: A.lerJson(dirs(dados).estado, null), job: lerJob(dados), historico: lerHist(dados).slice(0, 15), backups: backups(dados).slice(0, 8), chaveFixada: chaveFixada(dados)?.impressao || null, origem: ORIGEM };
}
const devidaAuto = dados => { const e = A.lerJson(dirs(dados).estado, {}); return !e.verificadoEm || Date.now() - e.verificadoEm >= HORAS_AUTO * 3600e3; };

module.exports = { ORIGEM, COMPONENTES, ETAPAS, ehMac, semver, cmpVer, versaoLocal, buscar, impressao, lerManifesto, conferirAssinatura, confiancaDe, verificar, preparar, aplicar, voltar, restaurar, backups, estado, devidaAuto, iniciarJob, rodarJob, fecharMac, planoMac, dirs, lerHist, lerJob, origemSegura, sintaxe };

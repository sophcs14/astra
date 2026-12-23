'use strict';
/* Motor de autonomia da Astra (Node puro, sem dependências; roda igual no Windows e no Mac).
   Faz o ciclo testar → achar o erro → pedir a correção ao modelo LOCAL (Ollama em 127.0.0.1) → conferir → gravar → testar de novo,
   só em CÓPIAS, com limites (tentativas, minutos, tokens), parada de emergência, registro e desfazer.
   Também mantém uma fila que sobrevive a reinício e o fluxo "melhorar a própria Astra" (copia o código, corrige na cópia,
   confere e só aplica ao original com confirmação, backup e checagem de que o original não mudou).
   Regras do dono respeitadas aqui: nada de rede além do Ollama local; nunca mexe no original sem confirmação; nunca grava
   .ps1/.cs/.cmd/.sh; recusa código com recursos perigosos; para na hora com o arquivo PARAR. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), vm = require('vm');

const PERIGO = /OS\.(execute|create_process|shell_open|kill|move_to_trash)\b|\b(HTTPRequest|HTTPClient|StreamPeerTCP|TCPServer|UDPServer|WebSocketPeer|JavaScriptBridge)\b|DirAccess\.remove|\b(HttpService|loadstring|MarketplaceService)\b|Runtime\.getRuntime\(\)\.exec|\bProcessBuilder\b|\bnew\s+(URL|Socket)\b|Files\.delete|\bchild_process\b|\beval\s*\(|\bnew\s+Function\s*\(|\bXMLHttpRequest\b|\bimportScripts\b|\bdocument\.cookie\b|\bWebSocket\b/;
const EXT_CODIGO = /\.(gd|java|luau|py)$/i;            // o que a IA pode mudar em projetos comuns (igual ao servidor)
const EXT_ASTRA = /\.(js|html|css|md|json|txt)$/i;     // o que a IA pode mudar na cópia da própria Astra (nunca .ps1/.cs/.cmd/.sh)
const FORA = /(^|[\\/])(\.git|\.gradle|\.godot|\.astra|build|run|dist|tools|libs|node_modules|backup|dados|puppets-baixados|ferramentas|autonomia|controle|lancador|mac|pkg-mac|central)([\\/]|$)/;
const SENSIVEL = /(^|[\\/])(\.env|id_rsa|id_ed25519|.*\.(pem|key|pfx|p12|jks|keystore)|credentials.*|secrets?\..*)$/i;

/** Arquivos que a IA nunca grava: regras do dono, testes (o portão usa os do original), scripts e executáveis, servidor. */
const PROTEGIDOS = /(^|\/)(REGRAS-SEGURANCA|REVISAO-SEGURANCA|PROJETO)[^/]*\.md$|(^|\/)teste[\w.-]*\.(js|html|py)$|(^|\/)(tests?|testes)\/|\.(ps1|cs|cmd|sh|exe|bat|swift|dll)$|(^|\/)servidor[\w.-]*(?<!\.(java|luau|gd|py))$/i;   // servidor da Astra; uma classe Servidor de jogo (java/luau/gd/py) e codigo normal
/** Mudança em linhas que tratam de aprovação, parada, chave, autorização ou das regras do motor: só uma pessoa faz. */
const SEG = /X-Astra|\bPARAR\b|\/api\/(aplicar|controle|auto)|\bapi\(\s*['"`](aplicar|controle|auto|parar)|\b(ehCopia|resolveSeguro|PERIGO|PROTEGIDOS|tocaSeguranca|checaParada|conferirResposta)\b|\bconfirmo\b|autoriza[cç]/i;
function tocaSeguranca(orig, novo) {
  const a = new Set(orig.split(/\r?\n/)), b = new Set(novo.split(/\r?\n/));
  for (const l of novo.split(/\r?\n/)) if (!a.has(l) && SEG.test(l)) return l.trim().slice(0, 80);
  for (const l of orig.split(/\r?\n/)) if (!b.has(l) && SEG.test(l)) return l.trim().slice(0, 80);
  return null;
}

const agora = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const mkdir = d => fs.mkdirSync(d, { recursive: true });
const lerJson = (f, pad) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return pad; } };
const gravaJson = (f, o) => { mkdir(path.dirname(f)); const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o, null, 1)); fs.renameSync(t, f); };
const barra = p => p.split(path.sep).join('/');

class Recusa extends Error { constructor(m, codigo = 3, extra = null) { super(m); this.recusa = true; this.codigo = codigo; this.extra = extra; } }

/* ---------- pastas, registro e parada ---------- */
const DADOS_PADRAO = path.resolve(__dirname, '..', 'dados');
const pastas = dados => ({
  registro: path.join(dados, 'registro.txt'), parar: path.join(dados, 'controle', 'PARAR'),
  exec: path.join(dados, 'autonomia', 'execucoes'), backup: path.join(dados, 'autonomia', 'backup'),
  fila: path.join(dados, 'autonomia', 'fila.json'), areas: path.join(dados, 'areas'), aplic: path.join(dados, 'aplicacoes')
});
function registrar(dados, msg) { const p = pastas(dados).registro; mkdir(path.dirname(p)); fs.appendFileSync(p, agora() + ' [autonomia] ' + String(msg).replace(/[\r\n]+/g, ' ') + '\n'); }
const paradaPedida = dados => fs.existsSync(pastas(dados).parar);
function parar(dados) { const p = pastas(dados).parar; mkdir(path.dirname(p)); fs.writeFileSync(p, 'PARAR ' + agora() + '\n'); registrar(dados, 'PARADA DE EMERGENCIA pedida'); }
function liberar(dados) { try { fs.unlinkSync(pastas(dados).parar); } catch { } registrar(dados, 'parada de emergencia liberada'); }
function checaParada(dados) { if (paradaPedida(dados)) throw new Recusa('PARADA DE EMERGENCIA: nada foi feito depois dela.', 9); }

/* ---------- segurança de caminhos ---------- */
/** Só vale cópia: dentro de dados/areas ou numa pasta chamada teste-xxx ou copia-xxx (nunca "testes", nunca o original). */
function ehCopia(raiz) {
  let real; try { real = fs.realpathSync(raiz); } catch { return false; }
  const seg = barra(real).split('/');
  const i = seg.lastIndexOf('dados'); if (i >= 0 && seg[i + 1] === 'areas' && seg.length > i + 2) return true;
  return seg.some(s => /^(teste|copia)([-_.].+)?$/i.test(s));
}
/** Resolve rel dentro de raiz recusando saída da pasta, atalhos, pastas protegidas e arquivos sensíveis. */
function resolveSeguro(raiz, rel) {
  rel = String(rel || '').replace(/\\/g, '/');
  if (!rel || rel.length > 400 || /[:*?"<>|\x00-\x1f]/.test(rel) || /(^|\/)\.\.?(\/|$)/.test(rel) || rel.startsWith('/')) throw new Recusa('caminho recusado: ' + rel);
  if (FORA.test(rel)) throw new Recusa('pasta protegida: ' + rel);
  if (SENSIVEL.test(rel)) throw new Recusa('arquivo sensivel: ' + rel);
  if (PROTEGIDOS.test(rel)) throw new Recusa('arquivo protegido (regras, testes ou script): ' + rel);
  const r = fs.realpathSync(raiz), f = path.resolve(r, rel);
  if (!f.startsWith(r + path.sep)) throw new Recusa('fora do projeto: ' + rel);
  let d = f; while (d.length > r.length) { if (fs.existsSync(d) && fs.lstatSync(d).isSymbolicLink()) throw new Recusa('atalhos nao sao permitidos: ' + rel); d = path.dirname(d); }
  return f;
}
function listar(raiz, max = 6000) {
  const r = fs.realpathSync(raiz), out = [], fila = [r];
  while (fila.length && out.length < max) {
    const d = fila.shift();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const p = path.join(d, e.name), rel = barra(path.relative(r, p));
      if (FORA.test(rel) || SENSIVEL.test(rel)) continue;
      if (e.isDirectory()) fila.push(p); else out.push(rel);
    }
  }
  return out.sort();
}

/* ---------- modelo local (só 127.0.0.1) ---------- */
function baseOllama(base) {
  base = base || 'http://127.0.0.1:11434';
  let u; try { u = new URL(base); } catch { throw new Recusa('endereco do modelo invalido'); }
  if (u.protocol !== 'http:' || !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname)) throw new Recusa('a IA so pode ser local (127.0.0.1); recusado: ' + u.hostname);
  return u.origin;
}
async function ollamaChat({ base, modelo, pedido, numCtx = 8192, temperatura = 0.1, numPredict = 4096, timeoutMs = 900000 }) {
  const o = baseOllama(base);
  const r = await fetch(o + '/api/chat', {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ model: modelo, stream: false, keep_alive: '2m', options: { num_ctx: numCtx, temperature: temperatura, num_predict: numPredict }, messages: [{ role: 'user', content: pedido }] })
  });
  if (!r.ok) throw new Recusa('o modelo local respondeu ' + r.status, 1);
  const j = await r.json();
  return { texto: String(j?.message?.content ?? ''), tokens: (j.prompt_eval_count | 0) + (j.eval_count | 0) };
}
async function ollamaLigado(base) {
  try { const r = await fetch(baseOllama(base) + '/api/tags', { signal: AbortSignal.timeout(3000) }); return r.ok; } catch (e) { if (e.recusa) throw e; return false; }
}
/** A IA local não roda junto com o Minecraft (memória). Janela de Java aberta = recusa. */
function javaAberto() {
  try {
    if (process.platform === 'win32') {
      const o = cp.spawnSync('powershell', ['-NoProfile', '-Command', "@(Get-Process java,javaw -ErrorAction SilentlyContinue|Where-Object{$_.MainWindowHandle -ne 0}).Count"], { encoding: 'utf8', timeout: 15000 });
      return parseInt(o.stdout, 10) > 0;
    }
    const o = cp.spawnSync('ps', ['-A', '-o', 'command='], { encoding: 'utf8', timeout: 10000 });
    return /net\.minecraft|minecraft\.jar|Minecraft\.app|modrinth/i.test(o.stdout || '') && /java/i.test(o.stdout || '');
  } catch { return false; }
}

/* ---------- testes (só ações fixas; "comando" é um argv explícito dado por quem chamou e vai para o registro) ---------- */
const PULA_SINTAXE = /(^|\/)(node_modules|\.git|\.astra|backup|dados|puppets-baixados)(\/|$)/;
function conferirSintaxe(raiz, extras = {}) {
  const linhas = []; let n = 0;
  for (const rel of listar(raiz)) {
    if (!/\.(js)$/i.test(rel) || PULA_SINTAXE.test(rel)) continue; n++;
    const f = path.join(fs.realpathSync(raiz), rel);
    try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f }); }
    catch (e) {
      const m = /:(\d+)$/.exec(String(e.stack || '').split('\n')[0]);
      linhas.push(`${rel}:${m ? m[1] : 1}: ${e.name}: ${e.message}`);
    }
  }
  return { codigo: linhas.length ? 1 : 0, saida: linhas.length ? linhas.join('\n') : `sintaxe ok em ${n} arquivos .js` };
}
function rodarComando(argv, cwd, timeoutS = 600) {
  return new Promise(res => {
    if (!Array.isArray(argv) || !argv.length) return res({ codigo: 2, saida: 'comando de teste vazio' });
    const t0 = Date.now(); let out = '';
    const p = cp.spawn(argv[0], argv.slice(1), { cwd, shell: false, windowsHide: true });
    const fim = (c, extra = '') => { clearTimeout(tm); res({ codigo: c, saida: (out + extra).slice(-60000), ms: Date.now() - t0 }); };
    const tm = setTimeout(() => { try { p.kill('SIGKILL'); } catch { } fim(124, '\n[tempo esgotado]'); }, timeoutS * 1000);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('error', e => fim(127, '\n' + e.message)); p.on('close', c => fim(c ?? 1));
  });
}
async function executarTeste(spec, raiz) {
  const t0 = Date.now(); spec = spec || { tipo: 'node-check' };
  const r = spec.tipo === 'comando' ? await rodarComando(spec.argv, raiz, spec.timeoutS) : conferirSintaxe(raiz);
  return { ...r, ms: Date.now() - t0 };
}

/* ---------- achar o arquivo e a linha do erro ---------- */
function acharAlvo(saida, raiz) {
  const R = fs.realpathSync(raiz); let e = String(saida).replace(/\r/g, '');
  e = e.split(R + path.sep).join('').split(R.replace(/\\/g, '/') + '/').join('');
  const tenta = [[/res:\/\/([\w/.-]+\.gd):(\d+)/, 'gdscript'], [/(src[\\/][\w\\/.-]+\.java):(\d+): error/, 'java'], [/((?:src|testes)[\\/][\w\\/.-]+\.luau)(?::(\d+))?/, 'luau'], [/(?:^|[\s"'(])((?:\.\/)?[\w@][\w./\\-]*\.(?:js|html|css|json)):(\d+)/m, 'javascript']];
  for (const [re, ling] of tenta) { const m = re.exec(e); if (m) return { rel: m[1].replace(/\\/g, '/').replace(/^\.\//, ''), linha: m[2] ? +m[2] : null, ling, erros: e }; }
  return e.trim() ? { rel: null, linha: null, ling: 'text', erros: e } : null;
}
const LING = { '.gd': 'gdscript', '.java': 'java', '.luau': 'luau', '.py': 'python', '.js': 'javascript', '.html': 'html', '.css': 'css', '.json': 'json', '.md': 'markdown', '.txt': 'text' };
const SIGN = /^\s*(func|var|const|signal|class_name|extends|local function|function|public|private|protected|class|static|def|export|let)\b/;

/* ---------- pedido ao modelo e conferência da resposta ---------- */
function montarPedido({ rel, ling, erros, orig, linha, objetivo }) {
  const eol = /\r\n/.test(orig) ? '\r\n' : '\n', fimNL = /\r?\n$/.test(orig), L = orig.split(/\r?\n/); if (fimNL) L.pop();
  const errs = [...new Set(erros.split('\n').map(s => s.trim()).filter(Boolean))].slice(0, 15).join('\n');
  const dica = ling === 'gdscript' ? ', Godot 4.8' : ling === 'java' ? ', Forge 1.20.1 e Java 17' : '';
  const alvo = objetivo ? `Faça esta mudança em ${rel} (${ling}${dica}) e mude o mínimo necessário: ${objetivo}` : `Corrija o arquivo ${rel} (${ling}${dica}) para eliminar estes erros. Mude o mínimo necessário e mantenha todo o resto igual.\nERROS:\n${errs}`;
  const fim = 'Responda só com o trecho/arquivo inteiro corrigido dentro de um bloco de código, sem explicações.';
  if (linha && L.length > 80) {
    const ini = Math.max(0, linha - (objetivo ? 31 : 21)), fimT = Math.min(L.length - 1, linha + (objetivo ? 29 : 19));
    const assin = [...new Set(L.filter(l => SIGN.test(l)).map(l => l.trim().slice(0, 120)))].slice(0, 40).join('\n');
    const q = `${alvo}\n(O ponto de interesse é a linha ${linha} do arquivo, que é a linha ${linha - ini} do trecho abaixo.)\n\nNOMES DECLARADOS NO ARQUIVO (use os nomes certos):\n${assin}\n\nTRECHO (linhas ${ini + 1} a ${fimT + 1}):\n\`\`\`${ling}\n${L.slice(ini, fimT + 1).join('\n')}\n\`\`\`\n${fim}`;
    return { q, ini, fimT, L, eol, fimNL, janela: true };
  }
  return { q: `${alvo}\n\nARQUIVO:\n\`\`\`${ling}\n${orig}\n\`\`\`\n${fim}`, L, eol, fimNL, janela: false };
}
/** Aplica as conferências da Astra à resposta; devolve o arquivo novo ou lança Recusa (nada é gravado antes disso). */
function conferirResposta({ texto, orig, ped, linha, objetivo, modo }) {
  const b = /```[a-zA-Z]*\r?\n([\s\S]*?)```/.exec(texto);
  if (!b) throw new Recusa('O modelo nao devolveu um bloco de codigo; nada foi gravado.', 1);
  let novo = b[1].replace(/[\r\n]+$/, '');
  let corpo;
  if (ped.janela) {
    const ot = ped.L.slice(ped.ini, ped.fimT + 1), tl = novo.split(/\r?\n/);
    if (tl.length === ot.length) for (let k = 0; k < tl.length; k++) {   // mudança mínima: linha igual volta à original; linha mudada mantém o recuo original
      const oo = ot[k].replace(/\r$/, '');
      tl[k] = tl[k].trim() === oo.trim() ? oo : (oo.match(/^\s*/)[0] + tl[k].trimStart());
    }
    corpo = [...ped.L.slice(0, ped.ini), ...tl, ...ped.L.slice(ped.fimT + 1)].join(ped.eol) + (ped.fimNL ? ped.eol : '');
    if (!objetivo && linha && tl.length === ot.length && ped.L[linha - 1] === corpo.split(ped.eol)[linha - 1]) throw new Recusa(`O modelo nao mudou a linha ${linha} do erro; nada foi gravado.`, 1);
  } else corpo = novo.split(/\r?\n/).join(ped.eol) + (/\r?\n$/.test(orig) ? ped.eol : '');   // mantém a quebra de linha final do original
  if (PERIGO.test(corpo) && !PERIGO.test(orig)) throw new Recusa(`RECUSADO: a correcao usa recurso perigoso (${PERIGO.exec(corpo)[0]}); nada foi gravado.`);
  if (modo === 'astra') { const t = tocaSeguranca(orig, corpo); if (t) throw new Recusa(`RECUSADO: a mudanca toca em regras de seguranca/aprovacao ("${t}"); so uma pessoa muda isso.`); }
  if (corpo.length < orig.length * 0.6) throw new Recusa('RECUSADO: a correcao apagou parte grande do arquivo; nada foi gravado.');
  if (corpo === orig) throw new Recusa('O modelo devolveu o arquivo sem mudancas.', 1);
  return corpo;
}
const linhasDiferentes = (a, b) => { const x = a.split(/\r?\n/), y = b.split(/\r?\n/); let d = 0; for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) d++; return d; };

/* ---------- backup e desfazer ---------- */
function guardarBackup(dados, id, raiz, rel) {
  const dir = path.join(pastas(dados).backup, id), man = path.join(dir, 'manifesto.json'), m = lerJson(man, { raiz: fs.realpathSync(raiz), arquivos: {} });
  if (m.arquivos[rel]) return;                                   // só o estado de antes da primeira mudança
  const f = resolveSeguro(raiz, rel), dst = path.join(dir, 'arquivos', rel); mkdir(path.dirname(dst)); fs.copyFileSync(f, dst);
  m.arquivos[rel] = sha(fs.readFileSync(f)); gravaJson(man, m);
}
function desfazer(dados, id) {
  const dir = path.join(pastas(dados).backup, id), m = lerJson(path.join(dir, 'manifesto.json'), null);
  if (!m) throw new Recusa('nao ha backup para ' + id, 1);
  if (!ehCopia(m.raiz)) throw new Recusa('o backup nao e de uma copia de trabalho');
  const feitos = [];
  for (const rel of Object.keys(m.arquivos)) { fs.copyFileSync(path.join(dir, 'arquivos', rel), resolveSeguro(m.raiz, rel)); feitos.push(rel); }
  registrar(dados, `DESFEZ ${id}: ${feitos.join(', ')}`); return feitos;
}

/* ---------- o ciclo ---------- */
/** job: {id?, raiz, teste?, modelo?, modo?: 'codigo'|'astra', maxTentativas?, maxMinutos?, maxTokens?}
    ctx: {dados, base?, chat?, javaAberto?} — chat/javaAberto existem para os testes substituírem o modelo e o Java. */
async function ciclo(job, ctx = {}) {
  const dados = ctx.dados || DADOS_PADRAO, id = job.id || ('ciclo-' + stamp() + '-' + crypto.randomBytes(2).toString('hex'));
  const chat = ctx.chat || ollamaChat, rel = { id, ok: false, motivo: '', tentativas: [], arquivos: [], tokens: 0, inicio: agora() };
  const maxT = job.maxTentativas ?? 4, maxMs = (job.maxMinutos ?? 20) * 60000, maxTok = job.maxTokens ?? 60000, t0 = Date.now();
  const ext = job.modo === 'astra' ? EXT_ASTRA : EXT_CODIGO, modelo = job.modelo || 'qwen2.5-coder:7b';
  const salvar = () => { rel.fim = agora(); gravaJson(path.join(pastas(dados).exec, id + '.json'), rel); return rel; };
  const parou = (m, c) => { rel.motivo = m; registrar(dados, `${id}: ${m}`); rel.codigo = c; return salvar(); };
  try {
    if (!job.raiz || !fs.existsSync(job.raiz)) throw new Recusa('pasta do projeto nao existe', 1);
    if (!ehCopia(job.raiz)) throw new Recusa('RECUSADO: so trabalho em copias (dados/areas, teste-*, copia-*). Nunca no original.');
    baseOllama(ctx.base);
    registrar(dados, `${id}: inicio em ${job.raiz} (modelo ${modelo}, ate ${maxT} tentativas, ${job.maxMinutos ?? 20} min)`);
    let ultimaAssinatura = null, repete = 0;
    for (let n = 1; n <= maxT + 1; n++) {
      checaParada(dados);
      const teste = await executarTeste(job.teste, job.raiz);
      if (teste.codigo === 0) { rel.ok = true; rel.motivo = n === 1 ? 'ja passava nos testes' : `passou nos testes apos ${n - 1} correcao(oes)`; registrar(dados, `${id}: ${rel.motivo}`); rel.codigo = 0; return salvar(); }
      if (n > maxT) return parou(`acabaram as ${maxT} tentativas; os testes ainda falham`, 4);
      if (Date.now() - t0 > maxMs) return parou('acabou o tempo limite', 4);
      if (rel.tokens > maxTok) return parou('acabou o limite de tokens locais', 4);
      const alvo = acharAlvo(teste.saida, job.raiz);
      if (!alvo || !alvo.rel) return parou('nao achei nos erros qual arquivo corrigir; precisa de uma pessoa', 1);
      const assinatura = sha(alvo.erros.split('\n').slice(0, 6).join('\n'));
      repete = assinatura === ultimaAssinatura ? repete + 1 : 0; ultimaAssinatura = assinatura;
      if (repete >= 2) return parou('o mesmo erro voltou 3 vezes; parei para nao girar em falso', 1);
      if (!ext.test(alvo.rel)) return parou(`o arquivo ${alvo.rel} nao e de um tipo que a IA pode mudar neste modo`, 3);
      const f = resolveSeguro(job.raiz, alvo.rel); if (!fs.existsSync(f)) return parou('arquivo citado nao existe: ' + alvo.rel, 1);
      const orig = fs.readFileSync(f, 'utf8'); if (orig.length > 40000) return parou('arquivo grande demais para o modelo local: ' + alvo.rel, 1);
      if ((ctx.javaAberto || javaAberto)()) return parou('RECUSADO: ha um Java aberto (Minecraft); a IA local nao roda junto.', 7);
      if (!ctx.chat && !(await ollamaLigado(ctx.base))) return parou('RECUSADO: o Ollama local nao esta ligado (ligar-modelo.ps1).', 7);
      checaParada(dados);
      const ling = alvo.ling !== 'text' && alvo.ling !== 'javascript' ? alvo.ling : (LING[path.extname(alvo.rel).toLowerCase()] || alvo.ling);
      const ped = montarPedido({ rel: alvo.rel, ling, erros: alvo.erros, orig, linha: alvo.linha }), tA = Date.now();
      const tent = { n, alvo: alvo.rel, linha: alvo.linha }; rel.tentativas.push(tent);
      let resp; try { resp = await chat({ base: ctx.base, modelo, pedido: ped.q }); } catch (e) { tent.resultado = 'falha do modelo: ' + e.message; return parou(tent.resultado, 1); }
      rel.tokens += resp.tokens || 0; tent.ms = Date.now() - tA;
      checaParada(dados);                                           // se pediram parada enquanto o modelo pensava, a resposta é descartada
      let novo; try { novo = conferirResposta({ texto: resp.texto, orig, ped, linha: alvo.linha, modo: job.modo }); } catch (e) { if (!e.recusa) throw e; tent.resultado = e.message; registrar(dados, `${id}: tentativa ${n}: ${e.message}`); if (e.codigo === 3) return parou(e.message, 3); continue; }
      guardarBackup(dados, id, job.raiz, alvo.rel); fs.writeFileSync(f, novo);
      if (!rel.arquivos.includes(alvo.rel)) rel.arquivos.push(alvo.rel);
      tent.resultado = `corrigido (${linhasDiferentes(orig, novo)} linhas diferentes, ${resp.tokens || 0} tokens locais)`;
      registrar(dados, `${id}: tentativa ${n}: ${alvo.rel} ${tent.resultado}`);
    }
    return parou('fim sem resultado', 1);
  } catch (e) {
    if (!e.recusa) { rel.motivo = 'erro inesperado: ' + e.message; registrar(dados, `${id}: ${rel.motivo}`); rel.codigo = 1; salvar(); throw e; }
    return parou(e.message, e.codigo);
  }
}

/** Mudança pedida por texto (um trecho de um arquivo). Se os testes falharem depois, volta tudo sozinha. */
async function editarTrecho({ raiz, rel, linha, objetivo, teste, modelo, modo = 'astra' }, ctx = {}) {
  const dados = ctx.dados || DADOS_PADRAO, id = 'edicao-' + stamp() + '-' + crypto.randomBytes(2).toString('hex'), chat = ctx.chat || ollamaChat;
  const r = { id, ok: false, motivo: '' };
  try {
    if (!ehCopia(raiz)) throw new Recusa('RECUSADO: so trabalho em copias. Nunca no original.');
    baseOllama(ctx.base); checaParada(dados);
    if (!(modo === 'astra' ? EXT_ASTRA : EXT_CODIGO).test(rel)) throw new Recusa('tipo de arquivo nao permitido: ' + rel);
    const f = resolveSeguro(raiz, rel), orig = fs.readFileSync(f, 'utf8'); if (orig.length > 40000) throw new Recusa('arquivo grande demais para o modelo local', 1);
    const antes = await executarTeste(teste, raiz); if (antes.codigo !== 0) throw new Recusa('os testes ja falham antes da mudanca; conserte isso primeiro (ciclo).', 1);
    if ((ctx.javaAberto || javaAberto)()) throw new Recusa('RECUSADO: ha um Java aberto.', 7);
    const ling = LING[path.extname(rel).toLowerCase()] || 'text', ped = montarPedido({ rel, ling, erros: '', orig, linha, objetivo });
    const resp = await chat({ base: ctx.base, modelo: modelo || 'qwen2.5-coder:7b', pedido: ped.q }); checaParada(dados);
    const novo = conferirResposta({ texto: resp.texto, orig, ped, linha, objetivo, modo });
    guardarBackup(dados, id, raiz, rel); fs.writeFileSync(f, novo); r.arquivos = [rel]; r.tokens = resp.tokens || 0;
    const depois = await executarTeste(teste, raiz);
    if (depois.codigo !== 0) { desfazer(dados, id); r.motivo = 'a mudanca quebrou os testes; voltei ao que era. ' + depois.saida.split('\n').slice(0, 3).join(' | '); r.codigo = 4; }
    else { r.ok = true; r.motivo = `mudanca feita em ${rel} e os testes continuam passando`; r.codigo = 0; }
  } catch (e) { if (!e.recusa) throw e; r.motivo = e.message; r.codigo = e.codigo; }
  registrar(dados, `${id}: ${r.motivo}`); gravaJson(path.join(pastas(dados).exec, id + '.json'), r); return r;
}

/* ---------- fila que sobrevive a reinício ---------- */
const lerFila = dados => lerJson(pastas(dados).fila, []);
function enfileirar(dados, job) {
  const f = lerFila(dados), it = { id: job.id || ('fila-' + stamp() + '-' + crypto.randomBytes(2).toString('hex')), criado: agora(), estado: 'pendente', job: { ...job } };
  it.job.id = it.id; f.push(it); gravaJson(pastas(dados).fila, f); registrar(dados, `enfileirou ${it.id}`); return it;
}
/** Processa a fila até acabar ou até a parada de emergência. Trabalho que ficou "rodando" por queda volta a pendente. */
async function trabalhar(ctx = {}) {
  const dados = ctx.dados || DADOS_PADRAO, fila = lerFila(dados), salvar = () => gravaJson(pastas(dados).fila, fila), feitos = [];
  for (const it of fila) if (it.estado === 'rodando') it.estado = 'pendente'; salvar();
  for (const it of fila) {
    if (it.estado !== 'pendente') continue;
    if (paradaPedida(dados)) { registrar(dados, 'fila parada pela parada de emergencia'); break; }
    it.estado = 'rodando'; salvar();
    let r; try { r = await (it.tipo === 'edicao' ? editarTrecho(it.job, ctx) : ciclo(it.job, ctx)); } catch (e) { r = { ok: false, motivo: 'erro: ' + e.message, codigo: 1 }; }
    it.estado = r.ok ? 'ok' : (r.codigo === 9 ? 'parado' : 'falhou'); it.resultado = { ok: r.ok, motivo: r.motivo }; salvar(); feitos.push({ id: it.id, ...it.resultado });
    if (r.codigo === 9) break;
  }
  return feitos;
}

/* ---------- melhorar a própria Astra (cópia → conferir → aplicar com confirmação) ---------- */
const PASTAS_ASTRA = ['astra-nucleo', 'estudio-2d'];
const NAO_COPIAR = /(^|\/)(projetos\.json|dados|node_modules|puppets-baixados|backup|autonomia)(\/|$)|\.antes-/;
function copiarAstra({ repo, dados = DADOS_PADRAO }) {
  const origem = fs.realpathSync(repo), dest = path.join(pastas(dados).areas, 'astra-cli');
  const base = {}, n = { copiados: 0 };
  mkdir(dest);
  for (const pasta of PASTAS_ASTRA) {
    const p = path.join(origem, pasta); if (!fs.existsSync(p)) continue;
    for (const rel0 of listar(p)) {
      const rel = pasta + '/' + rel0; if (NAO_COPIAR.test(rel) || !EXT_ASTRA.test(rel)) continue;
      const src = path.join(origem, rel), dst = path.join(dest, rel); mkdir(path.dirname(dst));
      const b = fs.readFileSync(src); fs.writeFileSync(dst, b); base[rel] = sha(b); n.copiados++;
    }
  }
  gravaJson(path.join(dest, '.astra', 'base.json'), { origem, base });
  registrar(dados, `copiou a Astra para ${dest} (${n.copiados} arquivos)`); return { copia: dest, ...n };
}
function diferencas({ copia }) {
  const b = lerJson(path.join(copia, '.astra', 'base.json'), null); if (!b) throw new Recusa('essa copia nao tem base.json', 1);
  const mudou = [], novos = [];
  for (const rel of Object.keys(b.base)) { const f = path.join(copia, rel); if (!fs.existsSync(f)) mudou.push({ rel, tipo: 'removido' }); else if (sha(fs.readFileSync(f)) !== b.base[rel]) mudou.push({ rel, tipo: 'mudou' }); }
  for (const pasta of PASTAS_ASTRA) { const p = path.join(copia, pasta); if (!fs.existsSync(p)) continue; for (const r0 of listar(p)) { const rel = pasta + '/' + r0; if (!(rel in b.base) && EXT_ASTRA.test(rel) && !NAO_COPIAR.test(rel)) novos.push({ rel, tipo: 'novo' }); } }
  return { origem: b.origem, mudancas: [...mudou, ...novos] };
}
/** Aplica a cópia ao original. Exige confirmo:true (o "clique" da pessoa), sintaxe ok na cópia e original igual ao que foi copiado. */
function aplicar({ copia, dados = DADOS_PADRAO, confirmo = false, aceitoSeguranca = false }) {
  if (confirmo !== true) throw new Recusa('Aplicar ao original exige confirmacao explicita (--confirmo) depois de revisar as diferencas.');
  checaParada(dados);
  const d = diferencas({ copia }), b = lerJson(path.join(copia, '.astra', 'base.json'), null);
  const gate = conferirSintaxe(copia); if (gate.codigo !== 0) throw new Recusa('a copia nao passa na conferencia, nada foi aplicado:\n' + gate.saida, 4);
  const lote = path.join(pastas(dados).aplic, 'astra', stamp()), info = { origem: d.origem, itens: [] };
  const alvos = d.mudancas.filter(m => m.tipo !== 'removido');       // remoção nunca é automática
  for (const m of alvos) {
    const dst = path.join(d.origem, m.rel); if (!EXT_ASTRA.test(m.rel) || SENSIVEL.test(m.rel) || FORA.test(m.rel.split('/').slice(1).join('/'))) throw new Recusa('tipo recusado: ' + m.rel);
    const real = fs.existsSync(dst) ? sha(fs.readFileSync(dst)) : null;
    if (!aceitoSeguranca) {   // defesa em profundidade: mesmo revisada, mudanca em arquivo/linha de seguranca so passa com aceite explicito
      if (PROTEGIDOS.test(m.rel.split('/').slice(1).join('/')) || PROTEGIDOS.test(m.rel)) throw new Recusa(`${m.rel} e arquivo protegido; nada foi aplicado (use --aceito-seguranca so se voce mesmo revisou).`, 6);
      if (m.tipo === 'mudou' && real) { const ts = tocaSeguranca(fs.readFileSync(dst, 'utf8'), fs.readFileSync(path.join(copia, m.rel), 'utf8')); if (ts) throw new Recusa(`${m.rel} mexe em linha de seguranca (${ts}); nada foi aplicado (use --aceito-seguranca so se voce mesmo revisou).`, 6); }
    }
    if (m.tipo === 'mudou' && real !== b.base[m.rel]) throw new Recusa(`o original mudou depois da copia (${m.rel}); nada foi aplicado. Refaca a copia.`, 5);
    if (m.tipo === 'novo' && real) throw new Recusa(`ja existe no original: ${m.rel}; nada foi aplicado.`, 5);
  }
  for (const m of alvos) {
    const dst = path.join(d.origem, m.rel), bk = path.join(lote, 'antes', m.rel);
    if (fs.existsSync(dst)) { mkdir(path.dirname(bk)); fs.copyFileSync(dst, bk); }
    mkdir(path.dirname(dst)); fs.copyFileSync(path.join(copia, m.rel), dst); info.itens.push(m);
    b.base[m.rel] = sha(fs.readFileSync(dst));
  }
  gravaJson(path.join(lote, 'info.json'), info); gravaJson(path.join(copia, '.astra', 'base.json'), b);
  registrar(dados, `APLICOU ${info.itens.length} arquivo(s) da copia da Astra ao original (backup em ${lote})`); return { lote, aplicados: info.itens.map(i => i.rel) };
}
function desfazerAplicacao({ dados = DADOS_PADRAO, lote }) {
  const info = lerJson(path.join(lote, 'info.json'), null); if (!info) throw new Recusa('lote invalido', 1);
  for (const m of info.itens) { const dst = path.join(info.origem, m.rel), bk = path.join(lote, 'antes', m.rel); if (m.tipo === 'novo') { try { fs.unlinkSync(dst); } catch { } } else fs.copyFileSync(bk, dst); }
  registrar(dados, `DESFEZ aplicacao ${lote}`); return info.itens.map(i => i.rel);
}
/** Fluxo completo seguro: copia (se preciso) → conferência → ciclo de correção na cópia → relatório de diferenças. Não aplica. */
async function melhorarAstra({ repo, dados = DADOS_PADRAO, modelo, maxTentativas }, ctx = {}) {
  ctx = { ...ctx, dados };
  const copia = path.join(pastas(dados).areas, 'astra-cli'), c = fs.existsSync(path.join(copia, '.astra', 'base.json')) ? { copia, copiados: 0, reaproveitada: true } : copiarAstra({ repo, dados });
  const r = await ciclo({ raiz: copia, modo: 'astra', teste: { tipo: 'node-check' }, modelo, maxTentativas }, ctx);
  return { ciclo: r, copia: c.copia, diferencas: diferencas({ copia }).mudancas };
}

module.exports = { ciclo, editarTrecho, enfileirar, trabalhar, lerFila, copiarAstra, diferencas, aplicar, desfazerAplicacao, melhorarAstra, desfazer, parar, liberar, paradaPedida, registrar,
  ehCopia, resolveSeguro, conferirSintaxe, checaParadaPublica: checaParada, tocaSeguranca, PROTEGIDOS, EXT_ASTRA, EXT_CODIGO, FORA, SENSIVEL, lerJson, gravaJson, guardarBackup, mkdir, sha, stamp, agora, listar, LING, SIGN, executarTeste, acharAlvo, montarPedido, conferirResposta, baseOllama, ollamaChat, ollamaLigado, javaAberto, Recusa, PERIGO, DADOS_PADRAO, pastas };

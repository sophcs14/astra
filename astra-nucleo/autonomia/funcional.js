'use strict';
/* Portão de testes da autonomia: o que a IA precisa passar antes de qualquer mudança contar.
   Os TESTES vêm sempre do original (somente leitura para a IA); só o código testado vem da cópia.
   Assim a IA não consegue "passar" editando o teste. Tudo roda em vm, sem navegador e sem rede. */
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const A = require('./autonomia');

/** Contexto mínimo de navegador: suficiente para os núcleos (sem desenho, sem rede). */
function contexto(saida) {
  const el = () => ({ set textContent(v) { saida.r = String(v); }, get textContent() { return saida.r || ''; }, style: {}, dataset: {}, classList: { add() { }, remove() { }, toggle() { } }, addEventListener() { }, appendChild() { }, setAttribute() { }, getContext() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; } });
  const c = { console: { log() { }, warn() { }, error() { }, info() { } }, Math, JSON, Date, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() { }, performance: { now: () => Date.now() }, TextEncoder, TextDecoder, URL, Uint8Array, Uint16Array, Uint32Array, Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, ArrayBuffer, DataView, Promise, Map, Set, WeakMap, WeakSet, Symbol, Object, Array, String, Number, Error, TypeError, RangeError, RegExp, Boolean, parseFloat, parseInt, isNaN, isFinite, encodeURIComponent, decodeURIComponent, atob: s => Buffer.from(s, 'base64').toString('binary'), btoa: s => Buffer.from(s, 'binary').toString('base64'), requestAnimationFrame() { return 0; }, cancelAnimationFrame() { }, localStorage: { getItem() { return null; }, setItem() { }, removeItem() { } }, navigator: { userAgent: 'astra-gate' }, location: { href: 'http://localhost/', search: '' } };
  c.window = c; c.self = c; c.globalThis = c;
  c.document = { getElementById: () => el(), createElement: () => el(), body: el(), documentElement: el(), addEventListener() { }, querySelector: () => null, querySelectorAll: () => [] };
  return vm.createContext(c);
}
function carregar(ctx, dir, arquivos, falhas) {
  for (const f of arquivos) {
    const p = path.join(dir, f); if (!fs.existsSync(p)) { falhas.push(`carga:${f}: arquivo ausente`); continue; }
    try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f, timeout: 20000 }); }
    catch (e) { const m = /:(\d+)/.exec(String(e.stack || '').split('\n').find(l => l.includes(f)) || ''); falhas.push(`carga:${f}${m ? ':' + m[1] : ''}: ${e.name}: ${e.message}`); }
  }
}
const SCRIPTS_ESTUDIO = ['nucleo2d.js', 'magia2d.js', 'fla2d.js', 'fla-ext.js'];
const TESTES_ESTUDIO = ['testes2d.js', 'testes-magia.js'];

function perfilEstudio(raiz, original) {
  const falhas = [], saida = { r: '' }, ctx = contexto(saida);
  carregar(ctx, raiz, SCRIPTS_ESTUDIO, falhas);
  if (falhas.length) return { falhas, texto: falhas.join('\n') };
  carregar(ctx, original, TESTES_ESTUDIO, falhas);                              // testes do ORIGINAL
  const txt = saida.r || '', nome = l => l.replace(/^FALHOU\s+/, '').split(/:\s/)[0].slice(0, 120);
  const AMBIENTE = /DOMParser is not defined|Cannot set properties of null \(setting '(fillStyle|strokeStyle|font|lineWidth|globalAlpha|textAlign)'\)|getContext|document\.createElement|ImageData is not defined|Image is not defined|createImageBitmap/;
  const todas = txt.split('\n').filter(l => /^FALHOU /.test(l)), linhas = todas.filter(l => !AMBIENTE.test(l)), puladas = todas.length - linhas.length;   // testes que só rodam no navegador não contam aqui
  for (const l of linhas) falhas.push('teste:' + nome(l));
  if (!/TODOS PASSARAM|FALHARAM/.test(txt) && !falhas.length) falhas.push('teste: os testes do estudio nao terminaram');
  return { falhas, texto: linhas.length ? linhas.join('\n') : ((txt.split('\n')[0] || '') + (puladas ? ` (${puladas} teste(s) so de navegador foram pulados)` : '')) };
}
function perfilAstra(raiz, original) {
  const falhas = [], saida = { r: '' }, ctx = contexto(saida), mods = ['nucleo.js', 'forja.js', 'executor.js'].filter(f => fs.existsSync(path.join(raiz, f)));
  carregar(ctx, raiz, mods, falhas);
  if (!falhas.length && mods.includes('nucleo.js')) {
    const N = ctx.AstraNucleo;
    if (!N || typeof N.simbolosJava !== 'function' || typeof N.Indice !== 'function') falhas.push('nucleo:AstraNucleo perdeu simbolosJava/Indice');
    else try { const r = N.simbolosJava('class A { void f() { int x = 1; } }'); if (!r.ok || r.simbolos.length < 2) falhas.push('nucleo:simbolosJava nao le uma classe simples'); } catch (e) { falhas.push('nucleo:simbolosJava lancou ' + e.message); }
  }
  return { falhas, texto: falhas.join('\n') };
}
function procurarGodot(ferramentas) {
  /* prefere Godot*_console.exe (o unico que escreve no terminal no Windows); aceita o normal como reserva */
  let normal = null;
  try { for (const d of fs.readdirSync(ferramentas)) { if (!/^godot/i.test(d)) continue; const p = path.join(ferramentas, d); for (const f of fs.readdirSync(p)) { if (!/^Godot.*\.exe$/i.test(f)) continue; if (/_console/i.test(f)) return path.join(p, f); normal = normal || path.join(p, f); } } } catch { }
  return normal;
}
function procurarLuau(ferramentas) {
  try { for (const d of fs.readdirSync(ferramentas).sort().reverse()) { if (!/^luau/i.test(d)) continue; const b = path.join(ferramentas, d, 'bin'), ex = process.platform === 'win32' ? '.exe' : ''; const run = path.join(b, 'luau' + ex), an = path.join(b, 'luau-analyze' + ex); if (fs.existsSync(run)) return { run, analisar: fs.existsSync(an) ? an : null }; } } catch { }
  return null;
}
function procurarJavac(ferramentas, javaHome) {
  const ex = process.platform === 'win32' ? '.exe' : '', cand = [];
  if (javaHome) cand.push(path.join(javaHome, 'bin'));
  try { for (const d of fs.readdirSync(ferramentas)) if (/jdk|java/i.test(d)) cand.push(path.join(ferramentas, d, 'bin'), path.join(ferramentas, d, 'jdk', 'bin')); } catch { }
  if (process.env.JAVA_HOME) cand.push(path.join(process.env.JAVA_HOME, 'bin'));
  for (const b of cand) if (fs.existsSync(path.join(b, 'javac' + ex))) return { javac: path.join(b, 'javac' + ex), java: path.join(b, 'java' + ex) };
  return { javac: 'javac', java: 'java' };     // PATH
}
/** Protocolo dos testes de comportamento (igual em Java, Luau e GDScript): ASTRA_OK nome | ASTRA_FALHA nome: motivo | ASTRA_RESUMO ok=N falha=M */
function lerProtocolo(saida) {
  const falhas = [], ok = []; for (const l of String(saida).split(/\r?\n/)) { let m; if ((m = /^ASTRA_FALHA\s+([^:]+?)(?::\s*(.*))?$/.exec(l.trim()))) falhas.push('teste:' + m[1].trim() + (m[2] ? ' (' + m[2].slice(0, 90) + ')' : '')); else if ((m = /^ASTRA_OK\s+(.+)$/.exec(l.trim()))) ok.push(m[1]); }
  return { falhas, ok };
}
/** Copia as pastas de teste do ORIGINAL por cima da cópia (a IA não consegue editar teste) e devolve como desfazer. */
function sobrepor(original, raiz, pastas) {
  const feitos = [];
  for (const rel of pastas) { const o = path.join(original || '', rel); if (!original || !fs.existsSync(o)) continue; for (const f of A.listar(o)) { const dst = path.join(raiz, rel, f), ja = fs.existsSync(dst); const antes = ja ? fs.readFileSync(dst) : null; fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(o, f), dst); feitos.push([dst, antes]); } }
  return () => { for (const [dst, antes] of feitos.reverse()) { try { if (antes === null) fs.unlinkSync(dst); else fs.writeFileSync(dst, antes); } catch { } } };
}
const temTestes = (original, rels) => !!original && rels.some(r => { try { return fs.existsSync(path.join(original, r)) && A.listar(path.join(original, r)).length > 0; } catch { return false; } });
const resp = (codigo, saida, falhas, ms, extra = {}) => ({ codigo, saida, falhas, ms, ...extra });
const primeira = (s, re, d) => (String(s).split('\n').find(l => re.test(l)) || d).trim().slice(0, 110);

async function perfilJava(raiz, original, ferramentas, projeto) {
  const t0 = Date.now(), J = procurarJavac(ferramentas || '', projeto?.compilar?.java), src = path.join(raiz, 'src');
  const fonte = fs.existsSync(src) ? A.listar(src).filter(f => f.endsWith('.java')).map(f => path.join(src, f)) : [], tdir = original ? path.join(original, 'testes') : '';
  const testes = tdir && fs.existsSync(tdir) ? A.listar(tdir).filter(f => f.endsWith('.java')).map(f => path.join(tdir, f)) : [];
  const out = fs.mkdtempSync(path.join(require('os').tmpdir(), 'astra-j-'));
  try {
    const c = await A.executarTeste({ tipo: 'comando', argv: [J.javac, '-Xlint:all', '-encoding', 'UTF-8', '-d', out, ...fonte, ...testes], timeoutS: 120 }, raiz);
    if (c.codigo) { const erros = [...new Set(String(c.saida).split('\n').filter(l => /error:/.test(l)).map(l => 'compila:' + l.replace(/^.*[\\/]/, '').slice(0, 100)))].slice(0, 8); return resp(1, c.saida, erros.length ? erros : ['compila:falhou'], Date.now() - t0, { comportamento: false }); }
    if (!testes.length) return resp(0, 'compilou (sem testes de comportamento)', [], Date.now() - t0, { comportamento: false, avisos: (String(c.saida).match(/warning:/g) || []).length });
    const x = await A.executarTeste({ tipo: 'comando', argv: [J.java, '-cp', out, 'Testes'], timeoutS: 90 }, raiz), P = lerProtocolo(x.saida);
    const falhas = P.falhas.length ? P.falhas : (x.codigo ? ['exec:' + primeira(x.saida, /./, 'falhou')] : []);
    return resp(falhas.length ? 1 : 0, x.saida, falhas, Date.now() - t0, { comportamento: true, testes: { ok: P.ok.length, falha: P.falhas.length }, avisos: (String(c.saida).match(/warning:/g) || []).length });
  } finally { try { fs.rmSync(out, { recursive: true, force: true }); } catch { } }
}
async function perfilLuau(raiz, original, ferramentas) {
  const t0 = Date.now(), L = procurarLuau(ferramentas || ''); if (!L) return resp(2, 'Luau nao encontrado em ferramentas', ['ambiente:luau'], 0);
  const desfaz = sobrepor(original, raiz, ['testes']);
  try {
    if (L.analisar && fs.existsSync(path.join(raiz, 'src'))) { const a = await A.executarTeste({ tipo: 'comando', argv: [L.analisar, 'src'], timeoutS: 120 }, raiz); if (a.codigo) return resp(1, a.saida, ['luau-analyze:' + primeira(a.saida, /\(\d+,\d+\)|Error|error/, 'erro')], Date.now() - t0, { comportamento: false }); }
    if (!fs.existsSync(path.join(raiz, 'testes', 'rodar.luau'))) return resp(0, 'analise ok (sem testes de comportamento)', [], Date.now() - t0, { comportamento: false });
    const x = await A.executarTeste({ tipo: 'comando', argv: [L.run, 'testes/rodar.luau'], timeoutS: 90 }, raiz), P = lerProtocolo(x.saida);
    const falhas = P.falhas.length ? P.falhas : (x.codigo ? ['exec:' + primeira(x.saida, /./, 'falhou')] : []);
    return resp(falhas.length ? 1 : 0, x.saida, falhas, Date.now() - t0, { comportamento: true, testes: { ok: P.ok.length, falha: P.falhas.length } });
  } finally { desfaz(); }
}
async function perfilGodot(raiz, original, ferramentas) {
  const t0 = Date.now(), g = procurarGodot(ferramentas || ''); if (!g) return resp(2, 'Godot nao encontrado em ferramentas', ['ambiente:godot'], 0);
  const comTestes = temTestes(original, ['tests']), desfaz = sobrepor(original, raiz, ['tests']);
  try {
    const argv = [g, '--headless', '--path', raiz, ...(comTestes ? ['--script', 'res://tests/run_all.gd'] : ['--quit-after', '60'])];
    const x = await A.executarTeste({ tipo: 'comando', argv, timeoutS: 180 }, raiz), P = lerProtocolo(x.saida);
    const erroScript = /SCRIPT ERROR|Parse Error/i.test(x.saida) ? ['godot:' + primeira(x.saida, /SCRIPT ERROR|Parse Error/i, 'erro de script')] : [];
    const falhas = [...erroScript, ...P.falhas]; if (!falhas.length && x.codigo) falhas.push('godot:' + primeira(x.saida, /./, 'falhou'));
    return resp(falhas.length ? 1 : 0, x.saida, falhas, Date.now() - t0, { comportamento: comTestes, testes: comTestes ? { ok: P.ok.length, falha: P.falhas.length } : undefined });
  } finally { desfaz(); }
}
async function perfilGradle(raiz, original, ferramentas, projeto) {
  const t0 = Date.now(), c = projeto?.compilar; if (!c) return resp(2, 'projeto sem compilar', ['ambiente:gradle'], 0);
  const base = process.platform === 'win32' ? ['cmd.exe', '/c', c.programa] : ['./' + c.programa.replace(/\.bat$/, '')], args = String(c.args || '').split(/\s+/).filter(Boolean);
  const env = { ...process.env, JAVA_HOME: c.java || process.env.JAVA_HOME };
  const roda = (extra, seg) => new Promise(res => { let o = ''; const p = cp.spawn(base[0], [...base.slice(1), ...extra], { cwd: raiz, env, windowsHide: true }); const tm = setTimeout(() => { try { p.kill('SIGKILL'); } catch { } }, seg * 1000); p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('error', e => { clearTimeout(tm); res({ codigo: 127, saida: e.message }); }); p.on('close', k => { clearTimeout(tm); res({ codigo: k, saida: o }); }); });
  const x = await roda(args, 600);
  if (x.codigo) return resp(x.codigo, x.saida, ['gradle:' + primeira(x.saida, /error:/, 'falhou')], Date.now() - t0, { comportamento: false });
  if (!temTestes(original, ['src/test'])) return resp(0, x.saida, [], Date.now() - t0, { comportamento: false });     // compilou, mas nada prova o comportamento
  const desfaz = sobrepor(original, raiz, ['src/test']);
  try {
    const y = await roda(['--offline', '--no-daemon', '--console=plain', 'test'], 900), falhas = [...String(y.saida).matchAll(/^(\S.* > .+?) FAILED$/gm)].map(m => 'teste:' + m[1].slice(0, 100));
    if (y.codigo && !falhas.length) falhas.push('gradle-test:' + primeira(y.saida, /FAILED|error:|BUILD FAILED/, 'falhou'));
    return resp(falhas.length ? 1 : 0, y.saida, falhas, Date.now() - t0, { comportamento: true });
  } finally { desfaz(); }
}

/** perfil: 'estudio' | 'astra' | 'js' | 'godot' | 'gradle'. Devolve {codigo, saida, falhas[]}. */
async function portao({ raiz, original, perfil = 'js', projeto, ferramentas }) {
  const t0 = Date.now(), sint = A.conferirSintaxe(raiz), falhas = [];
  if (sint.codigo) { for (const l of sint.saida.split('\n')) falhas.push('sintaxe:' + l.split(': ')[0]); return { codigo: 1, saida: sint.saida, falhas, ms: Date.now() - t0 }; }
  let r = { falhas: [], texto: '' };
  if (perfil === 'estudio') r = perfilEstudio(raiz, original || raiz);
  else if (perfil === 'astra') r = perfilAstra(raiz, original || raiz);
  else if (perfil === 'godot') return perfilGodot(raiz, original, ferramentas);
  else if (perfil === 'gradle') return perfilGradle(raiz, original, ferramentas, projeto);
  else if (perfil === 'luau') return perfilLuau(raiz, original, ferramentas);
  else if (perfil === 'java') return perfilJava(raiz, original, ferramentas, projeto);
  return { codigo: r.falhas.length ? 1 : 0, saida: r.falhas.length ? r.texto : `ok (${perfil}): sintaxe, carga e testes`, falhas: r.falhas, ms: Date.now() - t0, comportamento: perfil === 'js' ? false : true };
}
module.exports = { portao, contexto, procurarGodot, procurarLuau, procurarJavac, lerProtocolo, sobrepor };

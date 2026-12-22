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
  try { for (const d of fs.readdirSync(ferramentas)) { if (!/^godot/i.test(d)) continue; const p = path.join(ferramentas, d); for (const f of fs.readdirSync(p)) if (/^Godot.*(console)?\.exe$/i.test(f) && !/_console/i.test(f)) return path.join(p, f); } } catch { }
  return null;
}

/** perfil: 'estudio' | 'astra' | 'js' | 'godot' | 'gradle'. Devolve {codigo, saida, falhas[]}. */
async function portao({ raiz, original, perfil = 'js', projeto, ferramentas }) {
  const t0 = Date.now(), sint = A.conferirSintaxe(raiz), falhas = [];
  if (sint.codigo) { for (const l of sint.saida.split('\n')) falhas.push('sintaxe:' + l.split(': ')[0]); return { codigo: 1, saida: sint.saida, falhas, ms: Date.now() - t0 }; }
  let r = { falhas: [], texto: '' };
  if (perfil === 'estudio') r = perfilEstudio(raiz, original || raiz);
  else if (perfil === 'astra') r = perfilAstra(raiz, original || raiz);
  else if (perfil === 'godot') {
    const g = procurarGodot(ferramentas || ''); if (!g) return { codigo: 2, saida: 'Godot nao encontrado em ferramentas', falhas: ['ambiente:godot'], ms: 0 };
    const x = await A.executarTeste({ tipo: 'comando', argv: [g, '--headless', '--path', raiz, '--quit-after', '60'], timeoutS: 180 }, raiz);
    return { codigo: x.codigo, saida: x.saida, falhas: x.codigo ? ['godot:' + (x.saida.split('\n').find(l => /ERROR|SCRIPT ERROR|Parse Error/i.test(l)) || 'falhou').slice(0, 100)] : [], ms: x.ms };
  } else if (perfil === 'gradle') {
    const c = projeto?.compilar; if (!c) return { codigo: 2, saida: 'projeto sem compilar', falhas: ['ambiente:gradle'], ms: 0 };
    const argv = process.platform === 'win32' ? ['cmd.exe', '/c', c.programa, ...String(c.args || '').split(/\s+/).filter(Boolean)] : ['./' + c.programa.replace(/\.bat$/, ''), ...String(c.args || '').split(/\s+/).filter(Boolean)];
    const env = { ...process.env, JAVA_HOME: c.java || process.env.JAVA_HOME };
    const x = await new Promise(res => { let o = ''; const p = cp.spawn(argv[0], argv.slice(1), { cwd: raiz, env, windowsHide: true }); const tm = setTimeout(() => { try { p.kill('SIGKILL'); } catch { } }, 600000); p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('error', e => { clearTimeout(tm); res({ codigo: 127, saida: e.message }); }); p.on('close', k => { clearTimeout(tm); res({ codigo: k ?? 1, saida: o.slice(-30000) }); }); });
    return { codigo: x.codigo, saida: x.saida, falhas: x.codigo ? ['gradle:' + (x.saida.split('\n').find(l => /error:/.test(l)) || 'falhou').slice(0, 120)] : [], ms: Date.now() - t0 };
  }
  return { codigo: r.falhas.length ? 1 : 0, saida: r.falhas.length ? r.texto : `ok (${perfil}): sintaxe, carga e testes`, falhas: r.falhas, ms: Date.now() - t0 };
}
module.exports = { portao, contexto };

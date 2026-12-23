#!/usr/bin/env node
// Servidor da Astra em Node.js (macOS, Linux, Windows). Sem dependências: só módulos do Node 18+.
// Padrão: só atende ESTE computador (127.0.0.1). A rede local (iPhone/iPad) fica DESLIGADA até você ativar em /rede.html.
// A versão do Windows (servidor.ps1) continua como está.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { criar, Erro } from './projetos.mjs';
import { criarRede, loopback } from './rede.mjs';
import { criarSync } from './sync.mjs';
import { createRequire } from 'node:module';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), NUCLEO = path.dirname(AQUI), RAIZ = path.dirname(NUCLEO);
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const DADOS = path.resolve(arg('dados', process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/Astra') : path.join(os.homedir(), '.astra')));
const PORTA = +arg('porta', 8737), PORTA_REDE = +arg('porta-rede', 8739), MINUTOS = +arg('minutos', 240), PAI = +arg('pai', 0);
const PROJETOS = path.resolve(arg('projetos', path.join(DADOS, 'projetos.json')));
fs.mkdirSync(DADOS, { recursive: true, mode: 0o700 });
const registro = x => fs.appendFileSync(path.join(DADOS, 'registro.txt'), `${new Date().toISOString().replace('T', ' ').slice(0, 19)} ${x}\n`);
const CHAVE = crypto.randomBytes(24).toString('hex');   // chave desta execução (como o servidor do Windows)
const P = criar({ dados: DADOS, projetos: PROJETOS, raiz: RAIZ, registro });
const SY = criarSync({ dados: DADOS, registro });
const rede = criarRede({ dados: DADOS, registro, tratar: (q, s, r) => tratar(q, s, r), porta: PORTA_REDE });
let fim = Date.now() + MINUTOS * 60000;

const TIPOS = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.fla': 'application/octet-stream' };
const ESTATICOS = new Set(['nucleo.js', 'forja.js', 'executor.js', 'painel.js', 'app.html', 'app.js', 'atualizacao-ui.js', 'testes.js', 'testes-modelo.js', 'testes.html', 'painel.html']);
const PUBLICOS_REMOTOS = /^(parear\.html|parear\.js|manifest\.webmanifest|icone-\d+\.png|icone\.svg)$/;
const SO_LOCAL_WEB = /^(rede\.html|rede\.js)$/;
const CSP = (extra = '') => `default-src 'self'; script-src 'self'${extra}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:11434; worker-src 'self'; manifest-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'`;
const lerCookie = (q, n) => { for (const c of String(q.headers.cookie ?? '').split(';')) { const [k, ...v] = c.trim().split('='); if (k === n) return v.join('='); } return null; };
const corpoDe = (q, max = 64 * 1048576) => new Promise((ok, no) => { const p = []; let n = 0; q.on('data', c => { n += c.length; if (n > max) { no(new Erro(413, 'pedido grande demais')); q.destroy(); } else p.push(c); }); q.on('end', () => ok(Buffer.concat(p).toString('utf8'))); q.on('error', no); });
const json = (s, c, o) => { s.statusCode = c; s.setHeader('Content-Type', 'application/json; charset=utf-8'); s.end(typeof o === 'string' ? o : JSON.stringify(o)); };
const arq = (s, f, tipo, subst) => { try { let b = fs.readFileSync(f); if (subst && /\.html$/.test(f)) b = Buffer.from(b.toString('utf8').replaceAll('__CHAVE__', subst)); s.setHeader('Content-Type', TIPOS[tipo ?? path.extname(f)] ?? 'application/octet-stream'); s.end(b); } catch { json(s, 404, { erro: 'nao encontrado' }); } };

async function tratar(q, s, remoto) {
  fim = Date.now() + MINUTOS * 60000;
  const ip = q.socket.remoteAddress ?? '';
  s.setHeader('X-Content-Type-Options', 'nosniff'); s.setHeader('Cache-Control', 'no-store'); s.setHeader('Referrer-Policy', 'no-referrer');
  s.setHeader('Permissions-Policy', 'display-capture=(), camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=()'); s.setHeader('Cross-Origin-Resource-Policy', 'same-origin'); s.setHeader('Content-Security-Policy', CSP());
  s.setHeader('X-Frame-Options', 'SAMEORIGIN');
  try {
    const host = String(q.headers.host ?? '');   // contra "DNS rebinding": só os nomes deste computador
    if (!remoto ? !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) || !loopback(ip) : !rede.hostOk(host)) return json(s, 421, { erro: 'host nao permitido' });
    const u = new URL(q.url, 'http://x'); let n; try { n = decodeURIComponent(u.pathname).replace(/^\/+/, ''); } catch { return json(s, 400, { erro: 'endereco invalido' }); } if (!n) n = 'app.html';
    if (/\.\.|\\|\0/.test(n)) return json(s, 400, { erro: 'caminho invalido' });
    const arg = Object.fromEntries(u.searchParams);
    // ---- públicas na rede (antes do login): pareamento e certificado da autoridade local ----
    if (remoto) {
      if (n === 'rede/parear' && q.method === 'POST') { const d = JSON.parse(await corpoDe(q, 4096) || '{}'); return json(s, 200, rede.pedirPareamento(ip, d.pin, d.nome)); }
      if (n === 'rede/parear/estado' && q.method === 'GET') {
        const r = rede.entregar(arg.id, arg.poll);
        if (r.cookie) { s.setHeader('Set-Cookie', `astra_dev=${r.cookie}; Path=/; Max-Age=${90 * 86400}; HttpOnly; Secure; SameSite=Strict`); return json(s, 200, { estado: 'aprovado' }); }
        return json(s, 200, r);
      }
      if (n === 'ca.crt') { const c = rede.caPem(); if (!c || !rede.ativa()) return json(s, 404, { erro: 'indisponivel' }); s.setHeader('Content-Type', 'application/x-x509-ca-cert'); s.setHeader('Content-Disposition', 'attachment; filename="Astra-Local-CA.crt"'); return void s.end(c); }
      if (PUBLICOS_REMOTOS.test(n)) return arq(s, path.join(AQUI, 'web', n));
    }
    const quem = remoto ? rede.autenticar(lerCookie(q, 'astra_dev'), ip) : { local: true, chave: CHAVE, nome: 'este computador' };
    if (!quem) { if (n.startsWith('api/') || q.method !== 'GET') return json(s, 401, { erro: 'aparelho nao autorizado: pareie em /parear.html' }); s.statusCode = 302; s.setHeader('Location', '/parear.html'); return void s.end(); }
    const chave = quem.chave;
    // ---- API ----
    if (n.startsWith('api/')) {
      if (q.headers['x-astra'] !== chave) return json(s, 403, { erro: 'chave ausente' });
      if (q.headers['origin'] && q.headers['origin'] !== `${remoto ? 'https' : 'http'}://${host}`) return json(s, 403, { erro: 'origem nao permitida' });
      const rota = n.slice(4), chavRota = `${q.method} ${rota}`, post = q.method === 'POST';
      let corpo = ''; if (post) corpo = await corpoDe(q); let d = null; if (post && corpo && rota !== 'estado') { try { d = JSON.parse(corpo); } catch { throw new Erro(400, 'json invalido'); } }
      if (rota.startsWith('rede/')) {                      // administração da rede: só no próprio computador
        if (remoto) throw new Erro(403, 'so no proprio computador');
        const R = { 'GET rede/estado': () => rede.estado(), 'POST rede/ativar': () => rede.ativar(d?.minutos), 'POST rede/desativar': () => rede.desativar(), 'POST rede/pareamento': () => rede.abrirPareamento(),
          'POST rede/aprovar': () => rede.resolver(d?.id, true), 'POST rede/recusar': () => rede.resolver(d?.id, false), 'POST rede/revogar': () => (rede.revogar(d?.id), rede.estado()) };
        if (!R[chavRota]) throw new Erro(404, 'rota desconhecida'); return json(s, 200, R[chavRota]());
      }
      if (rota.startsWith('sync/')) { const S = SY.rotas[chavRota]; if (!S) throw new Erro(404, 'rota desconhecida'); return json(s, 200, S(arg, d, quem)); }
      if (chavRota === 'POST encerrar') { if (remoto) throw new Erro(403, 'so no proprio computador'); json(s, 200, { ok: true }); setTimeout(() => sair(), 200); return; }
      if (rota === 'auto') {                                // atualizador (so no proprio computador; so as operacoes atualiza_*)
        if (remoto) throw new Erro(403, 'so no proprio computador');
        const op = String(d?.op ?? 'atualiza_estado'); if (!/^atualiza_[a-z]{3,12}$/.test(op)) throw new Erro(404, 'operacao desconhecida neste aparelho');
        const API = createRequire(import.meta.url)('../autonomia/api.js'); return json(s, 200, await API.executar(op, d, { dados: DADOS, projetos: PROJETOS, repo: RAIZ }));
      }
      const f = P.rotas[chavRota]; if (!f) throw new Erro(404, 'rota desconhecida'); if (remoto && P.soLocal.has(chavRota)) throw new Erro(403, 'esta acao so pode ser feita no proprio computador');
      const r = f(arg, d, corpo); return json(s, 200, r);
    }
    // ---- IA local (Ollama) para aparelhos pareados: só caminhos fixos ----
    if (n.startsWith('ollama/')) {
      if (q.headers['origin'] && q.headers['origin'] !== `${remoto ? 'https' : 'http'}://${host}`) return json(s, 403, { erro: 'origem nao permitida' });   // o aparelho ja foi autenticado (cookie) ou e este computador
      const alvo = '/' + n.slice(7); if (!/^\/api\/(chat|generate|tags|ps|show)$/.test(alvo) || !['GET', 'POST'].includes(q.method)) return json(s, 404, { erro: 'rota desconhecida' });
      const corpo = q.method === 'POST' ? await corpoDe(q, 32 * 1048576) : null;
      const pr = http.request({ host: '127.0.0.1', port: 11434, path: alvo, method: q.method, headers: corpo ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corpo) } : {} }, r => { s.statusCode = r.statusCode; s.setHeader('Content-Type', r.headers['content-type'] ?? 'application/json'); r.pipe(s); });
      pr.on('error', () => json(s, 502, { erro: 'o Ollama nao esta aberto neste computador' })); return void pr.end(corpo ?? undefined);
    }
    // ---- páginas e arquivos ----
    if (n === 'favicon.ico' || n === 'astra.ico') return arq(s, path.join(NUCLEO, 'astra.ico'), '.ico');
    if (SO_LOCAL_WEB.test(n)) { if (remoto) return json(s, 403, { erro: 'so no proprio computador' }); return arq(s, path.join(AQUI, 'web', n), null, chave); }
    if (/^(pwa\.js|sw\.js|manifest\.webmanifest|icone-\d+\.png|icone\.svg|parear\.html|parear\.js)$/.test(n)) { if (n === 'sw.js') s.setHeader('Service-Worker-Allowed', '/'); return arq(s, path.join(AQUI, 'web', n)); }
    if (ESTATICOS.has(n)) return arq(s, path.join(NUCLEO, n), null, chave);
    if (n === 'central/index.html') { s.setHeader('Content-Security-Policy', CSP(" 'unsafe-inline'")); return arq(s, path.join(NUCLEO, 'central/index.html'), null, chave); }
    if (n === 'estudio-2d/puppets-baixados/lista.json') { const pb = path.join(RAIZ, 'puppets-baixados'); let pastas = []; try { pastas = fs.readdirSync(pb, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => ({ pasta: e.name, arquivos: fs.readdirSync(path.join(pb, e.name)).filter(a => /\.(fla|png|svg)$/i.test(a)).map(a => ({ nome: a, bytes: fs.statSync(path.join(pb, e.name, a)).size })) })); } catch { } return json(s, 200, { pastas }); }
    if (n === 'estudio-2d' || n === 'estudio-2d/') return arq(s, path.join(RAIZ, 'estudio-2d', 'index.html'), null, chave);
    let m;
    if ((m = /^estudio-2d\/puppets-baixados\/([\w.-]+)\/([\w .()+-]+\.(fla|png|svg))$/.exec(n))) return arq(s, path.join(RAIZ, 'puppets-baixados', m[1], m[2]));
    if ((m = /^estudio-2d\/([\w.-]+\.(html|js|webmanifest|svg))$/.exec(n))) { return arq(s, path.join(RAIZ, 'estudio-2d', m[1]), null, chave); }
    if ((m = /^astra-copia\/([\w.-]+\.(html|js))$/.exec(n))) { s.setHeader('Content-Security-Policy', CSP(" 'unsafe-eval'")); return arq(s, path.join(DADOS, 'areas/astra', m[1]), null, chave); }
    return json(s, 404, { erro: 'nao encontrado' });
  } catch (e) {
    if (e instanceof Erro || e.c) { if (!s.headersSent) json(s, e.c, { erro: e.message }); } else { registro('erro interno: ' + e.message); if (!s.headersSent) json(s, 500, { erro: 'erro interno: ' + e.message }); }
  }
}

const local = http.createServer((q, s) => tratar(q, s, false));
local.on('clientError', (e, so) => so.destroy());
function sair() { try { rede.desativar('encerrando'); } catch { } local.close(); registro('FECHOU servidor'); setTimeout(() => process.exit(0), 100); }
export { tratar, local, rede, CHAVE, DADOS, sair };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  local.listen(PORTA, '127.0.0.1', () => { registro(`ABRIU servidor Node na porta ${PORTA} (rede desligada)`); console.log(`Astra: http://127.0.0.1:${PORTA}/   (rede local desligada; ative em /rede.html)`); });
  setInterval(() => { if (MINUTOS > 0 && Date.now() > fim) sair(); if (PAI > 0) { try { process.kill(PAI, 0); } catch { sair(); } } }, 5000).unref();
  for (const sg of ['SIGINT', 'SIGTERM']) process.on(sg, sair);
}

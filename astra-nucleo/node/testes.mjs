// Testes do servidor Node da Astra: node --test testes.mjs   (usa pasta temporária; não toca nos seus dados)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { ipsLocais, privado } from './rede.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-t-')), PL = 8771 + Math.floor(Math.random() * 100), PR = PL + 200;
process.env.ASTRA_TESTE_IPS = '127.0.0.1';
let proc, chave, ca = null; const IP = ipsLocais()[0];
const pede = (o, corpo) => new Promise((ok, no) => { const m = o.https ? https : http; const q = m.request({ host: o.host ?? '127.0.0.1', port: o.port ?? PL, path: o.path, method: o.method ?? 'GET', headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...o.headers }, ca: o.https ? ca : undefined, servername: o.https ? 'localhost' : undefined, rejectUnauthorized: !!o.https && !!ca }, r => { const b = []; r.on('data', c => b.push(c)); r.on('end', () => { const t = Buffer.concat(b).toString(); let j = null; try { j = JSON.parse(t); } catch { } ok({ s: r.statusCode, t, j, h: r.headers }); }); }); q.on('error', no); if (corpo) q.write(typeof corpo === 'string' ? corpo : JSON.stringify(corpo)); q.end(); });
const api = (rota, corpo, q = '', h = {}) => pede({ path: `/api/${rota}${q}`, method: corpo ? 'POST' : 'GET', headers: { 'X-Astra': chave, ...h } }, corpo);
const livre = p => new Promise(ok => { const s = net.connect(p, '127.0.0.1'); s.on('connect', () => { s.destroy(); ok(false); }); s.on('error', () => ok(true)); });

before(async () => {
  proc = spawn(process.execPath, [path.join(AQUI, 'servidor.mjs'), '--dados', TMP, '--porta', String(PL), '--porta-rede', String(PR)], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { const r = await pede({ path: '/app.html', headers: { Host: `127.0.0.1:${PL}` } }); chave = /name="chave" content="([0-9a-f]{48})"/.exec(r.t)?.[1]; if (chave) break; } catch { } await new Promise(r => setTimeout(r, 100)); }
  assert.ok(chave, 'servidor nao subiu');
});
after(() => { proc?.kill(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('local: chave obrigatória, host falso recusado, páginas com chave', async () => {
  assert.equal((await pede({ path: '/api/projetos' })).s, 403);
  assert.equal((await api('projetos')).s, 200);
  assert.equal((await pede({ path: '/app.html', headers: { Host: 'evil.com' } })).s, 421);
  assert.equal((await pede({ path: '/api/projetos', method: 'POST', headers: { 'X-Astra': chave, Origin: 'http://evil.com' } }, '{}')).s, 403);
  const e = await pede({ path: '/estudio-2d/index.html' }); assert.equal(e.s, 200); assert.match(e.t, new RegExp(chave)); assert.ok(e.h['content-security-policy'].includes("default-src 'self'"));
  for (const f of ['/pwa.js', '/sw.js', '/manifest.webmanifest', '/icone-192.png', '/estudio-2d/toque-ui.js', '/estudio-2d/sync-ui.js']) assert.equal((await pede({ path: f })).s, 200, f);
  assert.equal((await pede({ path: '/..%2f..%2fetc/passwd' })).s, 400);
});

test('projetos: criar, copiar, escrever, revisar, aplicar e desfazer; bloqueios de caminho', async () => {
  const c = await api('projeto', { nome: 'Teste Anim', tipo: 'animacao' }); assert.equal(c.s, 200, c.t); const id = c.j.id;
  assert.equal((await api('area', { p: id })).s, 200);
  const l = await api('listar', null, `?p=${id}&onde=area`); assert.ok(l.j.arquivos.some(a => a.path === 'DOCUMENTO.md'));
  const r = await api('ler', null, `?p=${id}&onde=area&path=DOCUMENTO.md`); const w = await api('escrever', { p: id, path: 'DOCUMENTO.md', texto: r.j.texto + '\nmais uma linha\n', sha: r.j.sha, motivo: 'teste' }); assert.equal(w.s, 200, w.t);
  assert.equal((await api('escrever', { p: id, path: 'DOCUMENTO.md', texto: 'x', sha: r.j.sha })).s, 409);   // sha velho
  for (const ruim of ['../x.md', '/etc/passwd', '.env', 'a/../../b.md', 'x.exe']) { const x = await api('escrever', { p: id, path: ruim, texto: 'x' }); assert.ok([400, 403].includes(x.s), ruim + ' -> ' + x.s); }
  const pend = await api('pendentes', null, `?p=${id}`); assert.equal(pend.j.itens.length, 1); assert.equal(pend.j.itens[0].pronto, true);
  const ap = await api('aplicar', { p: id, itens: pend.j.itens, motivo: 't' }); assert.equal(ap.s, 200, ap.t);
  const orig = fs.readFileSync(path.join(path.dirname(path.dirname(AQUI)), 'projetos', id, 'DOCUMENTO.md'), 'utf8'); assert.match(orig, /mais uma linha/);
  assert.equal((await api('desaplicar', { p: id, id: ap.j.id })).s, 200); assert.doesNotMatch(fs.readFileSync(path.join(path.dirname(path.dirname(AQUI)), 'projetos', id, 'DOCUMENTO.md'), 'utf8'), /mais uma linha/);
  const ex = await api('projeto/excluir', { p: id, confirmar: 'Teste Anim' }); assert.equal(ex.s, 200, ex.t);   // limpa a pasta criada em projetos/
  assert.equal((await api('compilar', { p: id })).s, 501);
  assert.equal((await api('jogo3d', { p: 'x' })).s, 501);
});

test('rede: desligada por padrão', async () => { assert.equal(await livre(PR), true); const e = await api('rede/estado'); assert.equal(e.j.ativa, false); assert.deepEqual(e.j.enderecos, []); });

test('privado(): só endereços de rede doméstica', () => { for (const ok of ['192.168.1.5', '10.0.0.2', '172.16.3.4', '172.31.9.9', '::ffff:192.168.0.9', '169.254.1.1', 'fe80::1', 'fd00::1']) assert.ok(privado(ok), ok); for (const no of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '200.1.1.1', '2001:db8::1']) assert.ok(!privado(no), no); });

test('rede: ativar, parear (PIN + aprovação), isolamento, revogar, desativar', { skip: !IP && 'sem rede privada neste ambiente' }, async () => {
  const at = await api('rede/ativar', { minutos: 30 }); assert.equal(at.s, 200, at.t); assert.equal(at.j.ativa, true); ca = fs.readFileSync(path.join(TMP, 'rede', 'ca.crt'));
  const R = (o, c) => pede({ https: true, host: IP, port: PR, ...o, headers: { Host: `${IP}:${PR}`, ...(o.headers ?? {}) } }, c); const cert = pede;
  // sem pareamento aberto, nada de PIN; sem login, tudo vai para /parear.html
  assert.equal((await R({ path: '/rede/parear', method: 'POST' }, { pin: '000000', nome: 'x' })).s, 403);
  const raiz = await R({ path: '/' }); assert.equal(raiz.s, 302); assert.equal(raiz.h.location, '/parear.html'); assert.equal((await R({ path: '/api/projetos' })).s, 401);
  assert.equal((await R({ path: '/ca.crt' })).s, 200);
  assert.equal((await R({ path: '/app.html', headers: { Host: 'evil.com' } })).s, 421);
  const ab = await api('rede/pareamento', {}); const pin = ab.j.pareamento.pin; assert.match(pin, /^\d{6}$/);
  const ruim = pin === '111111' ? '222222' : '111111'; assert.equal((await R({ path: '/rede/parear', method: 'POST' }, { pin: ruim, nome: 'x' })).s, 403);
  const p = await R({ path: '/rede/parear', method: 'POST' }, { pin, nome: 'iPad da Sofia' }); assert.equal(p.s, 200, p.t);
  const st0 = await R({ path: `/rede/parear/estado?id=${p.j.id}&poll=${p.j.poll}` }); assert.equal(st0.j.estado, 'aguardando'); assert.ok(!st0.h['set-cookie']);
  assert.equal((await R({ path: `/rede/parear/estado?id=${p.j.id}&poll=errado` })).s, 403);
  const es = await api('rede/estado'); assert.equal(es.j.pedidos[0].codigo, p.j.codigo); await api('rede/aprovar', { id: p.j.id });
  const st = await R({ path: `/rede/parear/estado?id=${p.j.id}&poll=${p.j.poll}` }); assert.equal(st.j.estado, 'aprovado'); const ck = /astra_dev=([^;]+)/.exec(st.h['set-cookie'][0])[1]; assert.match(st.h['set-cookie'][0], /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await R({ path: `/rede/parear/estado?id=${p.j.id}&poll=${p.j.poll}` })).s, 403);   // o token só sai uma vez
  const pag = await R({ path: '/estudio-2d/index.html', headers: { Cookie: `astra_dev=${ck}` } }); assert.equal(pag.s, 200); const ch = /name="chave" content="([0-9a-f]{48})"/.exec(pag.t)[1]; assert.notEqual(ch, chave);
  const H = { Cookie: `astra_dev=${ck}`, 'X-Astra': ch };
  assert.equal((await R({ path: '/api/projetos', headers: H })).s, 200);
  assert.equal((await R({ path: '/api/projetos', headers: { Cookie: `astra_dev=${ck}`, 'X-Astra': chave } })).s, 403);   // chave do computador não vale no aparelho
  assert.equal((await R({ path: '/api/rede/estado', headers: H })).s, 403); assert.equal((await R({ path: '/api/projeto/importar', method: 'POST', headers: H }, { pasta: os.homedir(), tipo: 'godot' })).s, 403); assert.equal((await R({ path: '/api/encerrar', method: 'POST', headers: H }, {})).s, 403); assert.equal((await R({ path: '/rede.html', headers: H })).s, 403);
  // sincronização entre aparelhos: salva no iPad, abre no Mac, conflito vira cópia
  const sv = await R({ path: '/api/sync/salvar', method: 'POST', headers: H }, { nome: 'Cena', texto: '{"a":1}' }); assert.equal(sv.s, 200, sv.t);
  const mac = await api('sync/obter', null, `?id=${sv.j.id}`); assert.equal(mac.j.texto, '{"a":1}');
  assert.equal((await api('sync/salvar', { id: sv.j.id, base: sv.j.rev, nome: 'Cena', texto: '{"a":2}' })).s, 200);
  const conf = await R({ path: '/api/sync/salvar', method: 'POST', headers: H }, { id: sv.j.id, base: sv.j.rev, nome: 'Cena', texto: '{"a":3}' }); assert.equal(conf.s, 409);
  assert.equal((await api('sync/obter', null, `?id=${sv.j.id}`)).j.texto, '{"a":2}');   // nada foi sobrescrito
  // revogar e desativar
  const did = (await api('rede/estado')).j.dispositivos[0].id; await api('rede/revogar', { id: did }); assert.equal((await R({ path: '/api/projetos', headers: H })).s, 401);
  assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(path.join(TMP, 'rede', 'dispositivos.json'), 'utf8'))).includes(ck.split('.')[1]), false);
  await api('rede/desativar', {}); await new Promise(r => setTimeout(r, 200)); assert.equal(await livre(PR), true);
});

test('rede: 5 PINs errados fecham o pareamento', { skip: !IP && 'sem rede privada neste ambiente' }, async () => {
  await api('rede/ativar', { minutos: 30 }); await api('rede/pareamento', {}); const R = (c) => pede({ https: true, host: IP, port: PR, path: '/rede/parear', method: 'POST', headers: { Host: `${IP}:${PR}` } }, c);
  for (let i = 0; i < 5; i++) await R({ pin: '12345' + i, nome: 'x' }); assert.equal((await api('rede/estado')).j.pareamento, null); await api('rede/desativar', {});
});

test('sync local: versões e conflito', async () => {
  const a = await api('sync/salvar', { nome: 'Local', texto: '{"v":1}' }); const b = await api('sync/salvar', { id: a.j.id, base: a.j.rev, nome: 'Local', texto: '{"v":2}' }); assert.equal(b.s, 200);
  assert.equal((await api('sync/salvar', { id: a.j.id, base: a.j.rev, nome: 'Local', texto: '{"v":9}' })).s, 409); assert.equal((await api('sync/versoes', null, `?id=${a.j.id}`)).j.versoes.length, 1);
  assert.equal((await api('sync/salvar', { nome: 'x', texto: 'nao-json' })).s, 400); assert.equal((await api('sync/obter', null, '?id=../../x')).s, 400);
});

test('ollama: caminhos fixos e origem', async () => {
  assert.equal((await pede({ path: '/ollama/api/pull', method: 'POST', headers: { 'Content-Type': 'application/json' } }, '{}')).s, 404);
  assert.equal((await pede({ path: '/ollama/api/tags', headers: { Origin: 'http://evil.com' } })).s, 403);
  assert.ok([200, 502].includes((await pede({ path: '/ollama/api/tags' })).s));
});

test('atualizador: rota /api/auto so com atualiza_*, so local, nunca devolve token; painel servido', async () => {
  const e = await api('auto', { op: 'atualiza_estado' }); assert.equal(e.s, 200, e.t); assert.equal(e.j.ok, true); assert.match(e.j.dados.atual, /^\d+\.\d+\.\d+$/); assert.equal(e.j.dados.origem, 'https://github.com/sophcs14/astra.git'); assert.doesNotMatch(e.t, /ghp_|token/i);
  assert.equal((await api('auto', { op: 'criar' })).s, 404); assert.equal((await api('auto', { op: 'atualiza_../x' })).s, 404);
  const i = await api('auto', { op: 'atualiza_iniciar' }); assert.equal(i.j.ok, false); assert.match(i.j.erro, /autorizacao/);
  const v = await api('auto', { op: 'atualiza_voltar', id: '20260101000000-1.0.0' }); assert.equal(v.j.ok, false); assert.match(v.j.erro, /autorizacao/);
  const u = await pede({ path: '/atualizacao-ui.js' }); assert.equal(u.s, 200); assert.equal((await pede({ path: '/autonomia-ui.js' })).s, 404);
});

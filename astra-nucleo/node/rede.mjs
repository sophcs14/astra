// Rede local da Astra (iPhone, iPad, outro Mac). TUDO DESLIGADO por padrão. Regras:
//  - só liga quando a pessoa clica em "Ativar" no próprio computador (rota só-local), por tempo limitado;
//  - só HTTPS com certificado de uma autoridade local da própria Astra (openssl do sistema); nada vai à internet;
//  - aceita só endereços de rede privada (192.168/10/172.16-31/169.254/link-local); recusa o resto;
//  - pareamento: PIN de 6 dígitos mostrado no computador + código de conferência + aprovação manual no computador;
//  - cada aparelho recebe um token próprio (só o hash fica guardado), revogável; nada de firewall/antivírus é tocado.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import https from 'node:https';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const H = (s) => crypto.createHash('sha256').update(s).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const privado = (ip = '') => {
  ip = ip.replace(/^::ffff:/, '');
  if (ip === '::1' || /^127\./.test(ip)) return true;
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^169\.254\./.test(ip)) return true;
  const m = /^172\.(\d+)\./.exec(ip); if (m && +m[1] >= 16 && +m[1] <= 31) return true;
  return /^fe[89ab][0-9a-f]:/i.test(ip) || /^f[cd][0-9a-f]{2}:/i.test(ip);
};
export const loopback = (ip = '') => { ip = ip.replace(/^::ffff:/, ''); return ip === '::1' || /^127\./.test(ip); };
export function ipsLocais() {
  if (process.env.ASTRA_TESTE_IPS) return process.env.ASTRA_TESTE_IPS.split(',');   // só para os testes automáticos (não abre nada além do que a rede já abre)
  const r = []; for (const l of Object.values(os.networkInterfaces())) for (const i of l ?? []) if (i.family === 'IPv4' && !i.internal && privado(i.address)) r.push(i.address); return r;
}

export function criarRede({ dados, registro, tratar, porta = 8739 }) {
  const dir = path.join(dados, 'rede'); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const arqDisp = path.join(dir, 'dispositivos.json');
  let disp = fs.existsSync(arqDisp) ? JSON.parse(fs.readFileSync(arqDisp, 'utf8')) : [];
  const salvar = () => fs.writeFileSync(arqDisp, JSON.stringify(disp, null, 2), { mode: 0o600 });
  const E = { servidor: null, ate: 0, timer: null, sockets: new Set(), pare: null, pedidos: new Map(), erros: new Map(), nomes: [] };
  const sh = (...a) => execFileSync('openssl', a, { stdio: 'pipe' });

  function certificados(ips, nomes) {
    const ca = path.join(dir, 'ca.crt'), caK = path.join(dir, 'ca.key');
    if (!fs.existsSync(ca)) { sh('req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-keyout', caK, '-out', ca, '-days', '3650', '-sha256', '-subj', '/CN=Astra Local CA/O=Astra', '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0', '-addext', 'keyUsage=critical,keyCertSign,cRLSign'); fs.chmodSync(caK, 0o600); }
    const san = [...ips.map(i => 'IP:' + i), ...nomes.map(n => 'DNS:' + n), 'DNS:localhost', 'IP:127.0.0.1'].join(','), marca = path.join(dir, 'servidor.san');
    if (!fs.existsSync(path.join(dir, 'servidor.crt')) || !fs.existsSync(marca) || fs.readFileSync(marca, 'utf8') !== san) {
      const ext = path.join(dir, 'servidor.ext'); fs.writeFileSync(ext, `subjectAltName=${san}\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n`);
      sh('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'servidor.key'), '-out', path.join(dir, 'servidor.csr'), '-subj', '/CN=Astra');
      sh('x509', '-req', '-in', path.join(dir, 'servidor.csr'), '-CA', ca, '-CAkey', caK, '-CAcreateserial', '-out', path.join(dir, 'servidor.crt'), '-days', '397', '-sha256', '-extfile', ext);
      fs.chmodSync(path.join(dir, 'servidor.key'), 0o600); fs.writeFileSync(marca, san);
    }
    return { key: fs.readFileSync(path.join(dir, 'servidor.key')), cert: fs.readFileSync(path.join(dir, 'servidor.crt')) };
  }
  const impressao = () => { const f = path.join(dir, 'ca.crt'); return fs.existsSync(f) ? new crypto.X509Certificate(fs.readFileSync(f)).fingerprint256 : null; };

  function ativar(minutos = 120) {
    minutos = Math.max(5, Math.min(480, Math.round(minutos) || 120)); const ips = ipsLocais(); if (!ips.length) throw Object.assign(new Error('nenhuma rede privada encontrada (conecte-se ao Wi-Fi de casa)'), { c: 409 });
    const nomes = [os.hostname().replace(/\.local$/, '') + '.local', os.hostname()]; E.nomes = [...ips, ...nomes, 'localhost'];
    if (!E.servidor) {
      let opc; try { opc = certificados(ips, nomes); } catch (e) { throw Object.assign(new Error('nao consegui criar o certificado local (openssl): ' + String(e.message).slice(0, 120)), { c: 500 }); }
      E.servidor = https.createServer({ ...opc, minVersion: 'TLSv1.2' }, (q, s) => { if (!privado(q.socket.remoteAddress)) { q.socket.destroy(); return; } tratar(q, s, true); });
      E.servidor.on('secureConnection', so => { E.sockets.add(so); so.on('close', () => E.sockets.delete(so)); });
      E.servidor.on('connection', so => { if (!privado(so.remoteAddress)) so.destroy(); });
      E.servidor.on('clientError', (e, so) => so.destroy());
      E.servidor.listen(porta, '0.0.0.0'); registro(`REDE ativada por ${minutos} min em ${ips.join(',')}:${porta}`);
    }
    E.ate = Date.now() + minutos * 60000; clearTimeout(E.timer); E.timer = setTimeout(() => desativar('tempo acabou'), minutos * 60000); return estado();
  }
  function desativar(motivo = 'pedido') {
    clearTimeout(E.timer); E.timer = null; E.ate = 0; E.pare = null; E.pedidos.clear();
    if (E.servidor) { for (const s of E.sockets) s.destroy(); E.servidor.close(); E.servidor = null; registro('REDE desativada: ' + motivo); } return estado();
  }
  const ativa = () => !!E.servidor && Date.now() < E.ate;

  function abrirPareamento() {
    if (!ativa()) throw Object.assign(new Error('ative a rede antes de parear'), { c: 409 });
    E.pare = { pin: String(crypto.randomInt(0, 1000000)).padStart(6, '0'), ate: Date.now() + 120000, tentativas: 0 }; E.pedidos.clear(); registro('PAREAMENTO aberto (2 min)'); return estado();
  }
  const bloqueado = ip => { const e = E.erros.get(ip); return e && e.n >= 10 && Date.now() < e.ate; };
  const falhou = ip => { const e = E.erros.get(ip) ?? { n: 0, ate: 0 }; e.n++; e.ate = Date.now() + 600000; E.erros.set(ip, e); };
  function pedirPareamento(ip, pin, nome) {
    if (bloqueado(ip)) throw Object.assign(new Error('muitas tentativas; espere 10 minutos'), { c: 429 });
    const p = E.pare; if (!ativa() || !p || Date.now() > p.ate) throw Object.assign(new Error('o pareamento nao esta aberto no computador'), { c: 403 });
    if (!igual(String(pin), p.pin)) { p.tentativas++; falhou(ip); registro(`PAREAMENTO PIN errado de ${ip}`); if (p.tentativas >= 5) { E.pare = null; registro('PAREAMENTO fechado: 5 erros'); } throw Object.assign(new Error('PIN incorreto'), { c: 403 }); }
    if (E.pedidos.size >= 3) throw Object.assign(new Error('ha pedidos demais esperando; aprove ou recuse no computador'), { c: 429 });
    nome = String(nome ?? 'Aparelho').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 40) || 'Aparelho'; const id = crypto.randomBytes(8).toString('hex'), poll = crypto.randomBytes(16).toString('hex'), codigo = String(crypto.randomInt(0, 10000)).padStart(4, '0');
    E.pedidos.set(id, { id, nome, ip, codigo, pollHash: H(poll), estado: 'aguardando', quando: Date.now() }); E.pare = null; registro(`PAREAMENTO pedido de "${nome}" (${ip}), codigo ${codigo}`); return { id, poll, codigo };
  }
  function resolver(id, aprovar) { const p = E.pedidos.get(id); if (!p || p.estado !== 'aguardando') throw Object.assign(new Error('pedido nao encontrado'), { c: 404 }); p.estado = aprovar ? 'aprovado' : 'recusado'; registro(`PAREAMENTO ${p.estado} "${p.nome}"`); return estado(); }
  function entregar(id, poll) {   // o aparelho consulta; recebe o token UMA vez, depois de aprovado
    const p = E.pedidos.get(id); if (!p || !igual(H(String(poll)), p.pollHash)) throw Object.assign(new Error('pedido invalido'), { c: 403 });
    if (p.estado !== 'aprovado') return { estado: p.estado, codigo: p.codigo }; E.pedidos.delete(id);
    const token = crypto.randomBytes(32).toString('base64url'), did = crypto.randomBytes(6).toString('hex'); disp.push({ id: did, nome: p.nome, hash: H(token), criado: Date.now(), visto: Date.now(), ip: p.ip }); salvar(); registro(`DISPOSITIVO autorizado "${p.nome}" (${did})`); return { estado: 'aprovado', cookie: `${did}.${token}` };
  }
  function autenticar(cookieValor, ip) {
    if (!ativa() || bloqueado(ip)) return null; const [did, token] = String(cookieValor ?? '').split('.'); const d = disp.find(x => x.id === did);
    if (!d || !token || !igual(H(token), d.hash) || Date.now() - d.criado > 90 * 86400000) { if (cookieValor) falhou(ip); return null; }
    d.visto = Date.now(); return { id: d.id, nome: d.nome, chave: crypto.createHmac('sha256', token).update('astra-chave').digest('hex').slice(0, 48) };
  }
  function revogar(id) { const n = disp.length; disp = disp.filter(x => x.id !== id); salvar(); registro('DISPOSITIVO revogado ' + id); return n !== disp.length; }
  function estado() {
    return { ativa: ativa(), ate: E.ate, porta, enderecos: ativa() ? ipsLocais().map(i => `https://${i}:${porta}/`) : [], nomes: ativa() ? [`https://${os.hostname().replace(/\.local$/, '')}.local:${porta}/`] : [],
      pareamento: E.pare && Date.now() < E.pare.ate ? { pin: E.pare.pin, ate: E.pare.ate } : null, pedidos: [...E.pedidos.values()].filter(p => p.estado === 'aguardando').map(p => ({ id: p.id, nome: p.nome, ip: p.ip, codigo: p.codigo })),
      dispositivos: disp.map(({ id, nome, criado, visto, ip }) => ({ id, nome, criado, visto, ip })), impressaoCA: impressao() };
  }
  const hostOk = h => { h = String(h ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, ''); return E.nomes.includes(h) || /\.local$/.test(h) && E.nomes.some(n => n.toLowerCase() === h.toLowerCase()); };
  const caPem = () => { const f = path.join(dir, 'ca.crt'); return fs.existsSync(f) ? fs.readFileSync(f) : null; };
  return { ativar, desativar, ativa, abrirPareamento, pedirPareamento, resolver, entregar, autenticar, revogar, estado, hostOk, caPem, falhou, bloqueado };
}

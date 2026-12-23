// Rotas de projetos da Astra em Node.js (porte de servidor.ps1, sem dependências). Mesma lógica de segurança:
// a IA só escreve na cópia em dados/areas; o original só muda em "aplicar", com backup, conferência de SHA e desfazer.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export class Erro extends Error { constructor(c, m) { super(m); this.c = c; } }
const pare = (c, m) => { throw new Erro(c, m); };
const ESCREVE = /\.(java|json|mcmeta|md|txt|lang|toml|gd|tscn|tres|godot|cfg|gdshader|py|luau)$/i;
const ESCREVE_ASTRA = /\.(js|html|css|md|json|txt)$/i;
const SENSIVEL = /(^|[\\/])(\.env|id_rsa|id_ed25519|.*\.(pem|key|pfx|p12|jks|keystore)|credentials.*|secrets?\..*)$/i;
const FORA = /^(\.git|\.gradle|\.godot|\.astra|build|run|dist|tools|libs|node_modules|backup)([\\/]|$)/i;
const escreveDe = p => (p.tipo === 'astra' ? ESCREVE_ASTRA : ESCREVE);
export const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const agora = (ms = false) => { const d = new Date(), z = (n, l = 2) => String(n).padStart(l, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}${ms ? '-' + z(d.getMilliseconds(), 3) : ''}`; };
const ler = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const gravar = (f, o) => fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o));
const mk = d => fs.mkdirSync(d, { recursive: true });
const cp = (a, b) => fs.cpSync(a, b, { recursive: true, dereference: false });

export function criar({ dados, projetos, raiz, registro }) {
  mk(path.join(dados, 'areas')); mk(path.join(dados, 'estado'));
  if (!fs.existsSync(projetos)) gravar(projetos, '[]');
  let lista = ler(projetos);
  const reg = x => registro(String(x).replace(/[\r\n]+/g, ' '));
  const salvarLista = (motivo, mudar) => { fs.copyFileSync(projetos, path.join(dados, `projetos-${agora(true)}.json`)); mudar(); gravar(projetos, JSON.stringify(lista, null, 2)); reg('PROJETOS: ' + motivo); };
  const proj = id => { const p = lista.filter(x => x.id === id); if (p.length !== 1) pare(404, 'projeto desconhecido'); return p[0]; };
  const area = p => path.join(dados, 'areas', p.id);
  const raizDe = (p, onde) => { if (onde === 'area') { const a = area(p); if (!fs.existsSync(a)) pare(409, 'crie a copia de trabalho primeiro'); return a; } return path.resolve(p.pasta); };
  const nomeOk = n => { n = String(n ?? '').trim(); if (n.length < 2 || n.length > 40 || /[\\/:*?"<>|]/.test(n)) pare(400, 'nome invalido: de 2 a 40 letras, sem \\ / : * ? " < > |'); return n; };
  const idDe = nome => { const id = nome.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (!id || lista.some(x => x.id === id)) pare(409, 'ja existe um projeto com esse nome'); return id; };

  function seguro(r, rel) {
    rel = String(rel ?? '');
    if (!rel || rel.length > 400 || /[:*?"<>|\x00-\x1f]/.test(rel) || /(^|[\\/])\.\.?([\\/]|$)/.test(rel) || /^[\\/]/.test(rel) || /[ .]([\\/]|$)/.test(rel) || /(^|[\\/])(con|prn|aux|nul|com\d|lpt\d)(\.|[\\/]|$)/i.test(rel)) pare(400, 'caminho invalido');
    if (FORA.test(rel)) pare(403, 'pasta protegida'); if (SENSIVEL.test(rel)) pare(403, 'arquivo sensivel');
    r = path.resolve(r); const f = path.resolve(r, rel.replace(/\\/g, '/'));
    if (!f.startsWith(r + path.sep)) pare(403, 'fora do projeto');
    for (let d = f; d.length > r.length; d = path.dirname(d)) { try { if (fs.lstatSync(d).isSymbolicLink()) pare(403, 'atalhos nao sao permitidos'); } catch (e) { if (e instanceof Erro) throw e; } }
    return f;
  }
  function arquivos(r) {
    r = path.resolve(r); const fila = [r], out = [];
    while (fila.length && out.length < 6000) {
      const d = fila.shift(); let it; try { it = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
      for (const i of it) { if (i.isSymbolicLink()) continue; const f = path.join(d, i.name), rel = path.relative(r, f).split(path.sep).join('/'); if (FORA.test(rel) || SENSIVEL.test(rel)) continue;
        if (i.isDirectory()) fila.push(f); else if (i.isFile()) { const s = fs.statSync(f); out.push({ path: rel, s: s.size, t: Math.round(s.mtimeMs) }); } }
    }
    return out;
  }
  function base(p, r, rel) {
    const ap = path.join(dados, 'aplicacoes', p.id);
    let velho = null; // aplicacoes desfeitas: vale o "antes" da mais antiga
    if (fs.existsSync(ap)) for (const x of fs.readdirSync(ap).sort().reverse()) { const i = path.join(ap, x, 'info.json'); if (!fs.existsSync(i)) continue; const j = ler(i); for (const k of j.itens ?? []) if (k.path === rel) { if (!j.desfeita) return { tem: true, sha: k.depois ?? null }; velho = { tem: true, sha: k.antes ?? null }; } }
    if (velho) return velho;
    const h = path.join(r, '.astra');
    if (fs.existsSync(h)) for (const x of fs.readdirSync(h).sort()) { const i = path.join(h, x, 'info.json'); if (!fs.existsSync(i)) continue; const j = ler(i); if (j.path === rel) return { tem: true, sha: j.existia ? sha(path.join(h, x, 'antes')) : null }; }
    const m = path.join(r, '.astra', 'base.json'); if (fs.existsSync(m)) { const j = ler(m); return { tem: true, sha: j[rel] ?? null }; }
    return { tem: false };
  }
  const listaDir = d => (fs.existsSync(d) ? fs.readdirSync(d).sort().reverse() : []);
  const NAO_NESTA_VERSAO = 'esta funcao usa Godot, Blender, Gradle ou o controle de tela do Windows e ainda nao existe na versao Node; use a Astra do Windows';

  const R = {
    'GET projetos': () => ({ projetos: lista.map(p => ({ id: p.id, nome: p.nome, pacote: p.pacote, contexto: p.contexto, area: fs.existsSync(area(p)), compila: false, tipo: p.tipo ?? 'mod', pasta: String(p.pasta ?? '') })) }),
    'GET recursos': () => ({ ramTotal: os.totalmem(), ramLivre: os.freemem(), vramTotal: 0, vramLivre: 0, jogo: false, gpu: false }),
    'GET listar': (a) => ({ arquivos: arquivos(raizDe(proj(a.p), a.onde)) }),
    'GET ler': a => { const f = seguro(raizDe(proj(a.p), a.onde), a.path); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) pare(404, 'arquivo nao encontrado'); if (fs.statSync(f).size > 1048576) pare(413, 'arquivo grande demais'); return { texto: fs.readFileSync(f, 'utf8'), sha: sha(f) }; },
    'GET estado': a => { if (!/^(memoria|economia|indice)$/.test(a.nome)) pare(400, 'nome invalido'); const f = path.join(dados, 'estado', `${proj(a.p).id}.${a.nome}.json`); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : 'null'; },
    'POST estado': (a, d, corpo) => { if (!/^(memoria|economia|indice)$/.test(a.nome) || !corpo.startsWith('{')) pare(400, 'nome ou conteudo invalido'); const f = path.join(dados, 'estado', `${proj(a.p).id}.${a.nome}.json`); gravar(f + '.novo', corpo); fs.renameSync(f + '.novo', f); return { ok: true }; },
    'POST area': (a, d) => {
      const p = proj(d.p), ar = area(p); if (fs.existsSync(ar)) pare(409, 'a copia de trabalho ja existe'); const o = path.resolve(p.pasta), t = ar + '.novo';
      if (fs.existsSync(t)) pare(409, 'ha uma copia incompleta em dados/areas; confira antes'); mk(t);
      let itens = p.copiar ?? ['*']; if (itens.includes('*')) itens = fs.readdirSync(o).filter(n => !/^(\.godot|\.astra|\.git|backup|foto\.png)$/.test(n));
      for (const n of itens) { if (/[\\/:]|\.\./.test(n)) pare(400, 'item invalido em copiar'); const x = path.join(o, n); if (fs.existsSync(x)) cp(x, path.join(t, n)); }
      fs.renameSync(t, ar); const bs = {}; for (const x of arquivos(ar)) if (escreveDe(p).test(x.path)) bs[x.path] = sha(path.join(ar, x.path));
      mk(path.join(ar, '.astra')); gravar(path.join(ar, '.astra', 'base.json'), bs); reg('COPIA criada ' + p.id); return { ok: true };
    },
    'POST escrever': (a, d) => {
      const p = proj(d.p), r = raizDe(p, 'area'), f = seguro(r, d.path); if (!escreveDe(p).test(f)) pare(403, 'este tipo de arquivo nao pode ser alterado pela Astra'); if (String(d.texto).length > 1048576) pare(413, 'texto grande demais');
      const existe = fs.existsSync(f); if (existe) { if (sha(f) !== d.sha) pare(409, 'o arquivo mudou; leia de novo'); } else if (d.sha) pare(409, 'o arquivo nao existe mais');
      const id = agora(true), h = path.join(r, '.astra', id); mk(h); if (existe) fs.copyFileSync(f, path.join(h, 'antes'));
      mk(path.dirname(f)); const tmp = f + '.astra-novo'; gravar(tmp, d.texto); fs.renameSync(tmp, f); const s = sha(f);
      gravar(path.join(h, 'info.json'), { id, path: d.path, existia: existe, depois: s, motivo: String(d.motivo ?? ''), desfeita: false }); reg(`ALTEROU ${p.id} ${d.path} (${id}): ${d.motivo ?? ''}`); return { id, sha: s };
    },
    'GET historico': a => { const h = path.join(raizDe(proj(a.p), 'area'), '.astra'); return { itens: listaDir(h).filter(x => /^\d{8}-/.test(x)).slice(0, 60).map(x => path.join(h, x, 'info.json')).filter(i => fs.existsSync(i)).map(ler) }; },
    'POST desfazer': (a, d) => {
      if (!/^\d{8}-\d{6}-\d{3}$/.test(d.id)) pare(400, 'alteracao invalida'); const p = proj(d.p), r = raizDe(p, 'area'), h = path.join(r, '.astra', d.id), i = ler(path.join(h, 'info.json'));
      if (i.desfeita) pare(409, 'ja foi desfeita'); const f = seguro(r, i.path); if (!fs.existsSync(f) || sha(f) !== i.depois) pare(409, 'o arquivo recebeu mudancas mais novas; desfaca a mais recente primeiro');
      if (i.existia) fs.copyFileSync(path.join(h, 'antes'), f); else fs.renameSync(f, path.join(h, 'criado')); i.desfeita = true; gravar(path.join(h, 'info.json'), i); reg(`DESFEZ ${p.id} ${i.path} (${d.id})`); return { ok: true };
    },
    'GET pendentes': a => {
      const p = proj(a.p), r = raizDe(p, 'area'), o = raizDe(p, 'original'), l = [];
      for (const x of arquivos(r)) { if (!escreveDe(p).test(x.path)) continue; const fo = seguro(o, x.path), sa = sha(seguro(r, x.path)), so = fs.existsSync(fo) && fs.statSync(fo).isFile() ? sha(fo) : null; if (sa === so) continue; const b = base(p, r, x.path); l.push({ path: x.path, area: sa, original: so, pronto: b.tem && b.sha === so }); }
      return { itens: l };
    },
    'POST aplicar': (a, d) => {
      const p = proj(d.p), r = raizDe(p, 'area'), o = raizDe(p, 'original'), it = d.itens ?? []; if (it.length < 1 || it.length > 50) pare(400, 'escolha de 1 a 50 arquivos'); const plano = [];
      for (const x of it) { const rel = String(x.path), fa = seguro(r, rel), fo = seguro(o, rel); if (!escreveDe(p).test(fo)) pare(403, 'tipo de arquivo nao permitido: ' + rel); if (!fs.existsSync(fa) || !fs.statSync(fa).isFile()) pare(404, 'nao existe na copia: ' + rel);
        const sa = sha(fa), ex = fs.existsSync(fo) && fs.statSync(fo).isFile(), so = ex ? sha(fo) : null, vo = x.original ?? null; if (sa !== String(x.area) || so !== vo) pare(409, `${rel} mudou desde a revisao; revise de novo`);
        const b = base(p, r, rel); if (!(b.tem && b.sha === so)) pare(409, `o original de ${rel} mudou depois da copia; nao aplico por cima`); plano.push({ rel, fa, fo, ex, so, sa }); }
      const id = agora(true), bk = path.join(dados, 'aplicacoes', p.id, id), reg2 = []; mk(path.join(bk, 'antes'));
      for (const x of plano) { if (x.ex) { const dst = path.join(bk, 'antes', x.rel); mk(path.dirname(dst)); fs.copyFileSync(x.fo, dst); } reg2.push({ path: x.rel, existia: x.ex, antes: x.so, depois: x.sa }); }
      gravar(path.join(bk, 'info.json'), { id, itens: reg2, desfeita: false, motivo: String(d.motivo ?? '') });
      for (const x of plano) { mk(path.dirname(x.fo)); const tmp = x.fo + '.astra-novo'; fs.copyFileSync(x.fa, tmp); fs.renameSync(tmp, x.fo); reg(`APLICOU ${p.id} ${x.rel} (${id})`); }
      return { id, arquivos: plano.length, backup: bk };
    },
    'GET aplicacoes': a => { const ap = path.join(dados, 'aplicacoes', proj(a.p).id); return { itens: listaDir(ap).slice(0, 30).map(x => path.join(ap, x, 'info.json')).filter(i => fs.existsSync(i)).map(ler) }; },
    'POST desaplicar': (a, d) => {
      if (!/^\d{8}-\d{6}-\d{3}$/.test(d.id)) pare(400, 'aplicacao invalida'); const p = proj(d.p), o = raizDe(p, 'original'), bk = path.join(dados, 'aplicacoes', p.id, d.id); if (!fs.existsSync(path.join(bk, 'info.json'))) pare(404, 'aplicacao nao encontrada');
      const j = ler(path.join(bk, 'info.json')); if (j.desfeita) pare(409, 'ja foi desfeita');
      for (const i of j.itens) { const fo = seguro(o, i.path); if (!fs.existsSync(fo) || sha(fo) !== i.depois) pare(409, `${i.path} mudou depois da aplicacao; nada foi desfeito`); }
      let k = 0; for (const i of j.itens) { const fo = seguro(o, i.path); if (i.existia) fs.copyFileSync(path.join(bk, 'antes', i.path), fo); else { k++; mk(path.join(bk, 'criados')); fs.renameSync(fo, path.join(bk, 'criados', `${k}-${path.basename(fo)}`)); } }
      j.desfeita = true; gravar(path.join(bk, 'info.json'), j); reg(`DESFEZ aplicacao ${p.id} (${d.id})`); return { ok: true };
    },
    'POST projeto/renomear': (a, d) => { const p = proj(d.p), nome = nomeOk(d.nome); salvarLista(`renomeou ${p.id}: '${p.nome}' -> '${nome}'`, () => { p.nome = nome; }); return { ok: true }; },
    'POST projeto/duplicar': (a, d) => {
      const p = proj(d.p); if (['mod', 'astra'].includes(p.tipo)) pare(400, 'para mods e para a Astra use a copia de trabalho (Alteracoes)'); const nome = String(d.nome ?? '').trim() || `${p.nome} (copia)`, id = idDe(nomeOk(nome)), dest = path.join(raiz, 'projetos', id);
      if (fs.existsSync(dest)) pare(409, `a pasta projetos/${id} ja existe`); mk(path.join(raiz, 'projetos')); cp(path.resolve(p.pasta), dest); const novo = { ...structuredClone(p), id, nome, pasta: dest };
      salvarLista(`duplicou ${p.id} em ${id}`, () => { lista = [...lista, novo]; }); return { id, pasta: dest };
    },
    'POST projeto/excluir': (a, d) => {
      const p = proj(d.p); if (p.tipo === 'astra') pare(400, 'a Astra nao pode excluir a si mesma'); if (d.confirmar !== p.nome) pare(400, 'para confirmar, escreva o nome exato do projeto');
      const lx = path.join(dados, 'lixeira', `${agora()}-${p.id}`); mk(lx); const o = path.resolve(p.pasta), dentro = o.startsWith(path.join(raiz, 'projetos') + path.sep);
      if (dentro && fs.existsSync(o)) fs.renameSync(o, path.join(lx, 'pasta')); const ar = area(p); if (fs.existsSync(ar)) fs.renameSync(ar, path.join(lx, 'area'));
      gravar(path.join(lx, 'projeto.json'), { projeto: p, pastaMovida: dentro, quando: new Date().toISOString() }); salvarLista(`EXCLUIU projeto ${p.id} (lixeira ${lx})`, () => { lista = lista.filter(x => x.id !== p.id); }); return { ok: true, lixeira: lx, pastaMovida: dentro };
    },
    'GET lixeira': () => ({ itens: listaDir(path.join(dados, 'lixeira')).map(n => { try { const j = ler(path.join(dados, 'lixeira', n, 'projeto.json')); return { item: n, id: j.projeto.id, nome: j.projeto.nome, tipo: j.projeto.tipo, quando: j.quando }; } catch { return null; } }).filter(Boolean) }),
    'POST projeto/recuperar': (a, d) => {
      if (!/^\d{8}-\d{6}-[a-z0-9-]+$/.test(d.item)) pare(400, 'item invalido'); const lx = path.join(dados, 'lixeira', d.item); if (!fs.existsSync(path.join(lx, 'projeto.json'))) pare(404, 'nao esta na lixeira'); const j = ler(path.join(lx, 'projeto.json')), p = j.projeto;
      if (lista.some(x => x.id === p.id)) pare(409, 'ja existe um projeto com esse id; renomeie o outro antes'); if (j.pastaMovida) { if (fs.existsSync(p.pasta)) pare(409, `a pasta ${p.pasta} ja existe de novo`); fs.renameSync(path.join(lx, 'pasta'), p.pasta); }
      if (fs.existsSync(path.join(lx, 'area')) && !fs.existsSync(area(p))) fs.renameSync(path.join(lx, 'area'), area(p)); salvarLista(`RECUPEROU projeto ${p.id}`, () => { lista = [...lista, p]; }); fs.rmSync(lx, { recursive: true, force: true }); return { ok: true, id: p.id };
    },
    'POST projeto/importar': (a, d) => {
      const nome0 = String(d.nome ?? '').trim(), tipo = String(d.tipo); if (!['mod', 'godot', 'roblox', 'animacao'].includes(tipo)) pare(400, 'tipo invalido'); const o = path.resolve(String(d.pasta ?? ''));
      if (!fs.existsSync(o) || !fs.statSync(o).isDirectory()) pare(404, 'pasta nao encontrada'); const casa = os.homedir(); if (!(o + path.sep).startsWith(casa + path.sep) || /[\\/](Library|AppData|\.ssh|\.aws|\.gnupg|\.config)([\\/]|$)/i.test(o)) pare(403, 'so pastas dentro da sua pasta de usuario (fora de Library/AppData e pastas de chaves)');
      if (tipo === 'mod' && !fs.existsSync(path.join(o, 'build.gradle'))) pare(400, 'nao parece um mod Forge: falta build.gradle'); if (tipo === 'godot' && !fs.existsSync(path.join(o, 'project.godot'))) pare(400, 'nao parece um projeto Godot: falta project.godot');
      const nome = nome0 || path.basename(o), id = idDe(nomeOk(nome)); const novo = { id, nome, tipo, pasta: o, pacote: '', contexto: `Projeto importado (${tipo}).`, copiar: tipo === 'mod' ? ['src', 'gradle', 'build.gradle', 'settings.gradle', 'gradle.properties', 'gradlew', 'gradlew.bat'] : ['*'] };
      salvarLista(`IMPORTOU projeto ${id} (${tipo}) de ${o}`, () => { lista = [...lista, novo]; }); return { id, pasta: o };
    },
    'POST projeto/astra': () => {
      if (lista.some(x => x.tipo === 'astra')) return { id: 'astra', ja: true }; const pasta = path.join(raiz, 'astra-nucleo');
      const novo = { id: 'astra', nome: 'Melhorar a Astra', tipo: 'astra', pasta, pacote: '', contexto: 'Codigo da propria Astra (interface e nucleo). A IA muda so a copia; .ps1/.cs/.cmd/.mjs ficam fora do alcance dela.', copiar: ['app.html', 'app.js', 'nucleo.js', 'forja.js', 'executor.js', 'painel.html', 'painel.js', 'testes.html', 'testes.js', 'testes-modelo.js', 'LEIA-ME.md'] };
      salvarLista('CRIOU o projeto Melhorar a Astra', () => { lista = [...lista, novo]; }); return { id: 'astra' };
    },
    'POST projeto': (a, d) => {
      const nome = nomeOk(d.nome), tipo = String(d.tipo); if (!['godot', 'roblox', 'animacao', 'mod'].includes(tipo)) pare(400, 'tipo de projeto invalido'); const id = idDe(nome), dest = path.join(raiz, 'projetos', id); if (fs.existsSync(dest)) pare(409, `a pasta projetos/${id} ja existe`); mk(path.join(raiz, 'projetos'));
      let novo;
      if (tipo === 'animacao') { mk(dest); gravar(path.join(dest, 'DOCUMENTO.md'), `# ${nome}\n\nAnimacao 2D criada na Astra. Abra no Animation Studio 2D e salve o projeto (.json) nesta pasta.\n`); novo = { id, nome, tipo, pasta: dest, pacote: '', contexto: 'Animacao 2D do Animation Studio 2D.', copiar: ['*'] }; }
      else {
        const modelo = path.join(raiz, tipo === 'roblox' ? 'roblox/modelo-roblox' : tipo === 'mod' ? 'modelos/modelo-mod-forge' : 'jogos3d/modelo-godot'); if (!fs.existsSync(modelo)) pare(404, 'modelo nao encontrado: ' + modelo); cp(modelo, dest);
        const troca = (f, fn) => gravar(f, fn(fs.readFileSync(f, 'utf8')));
        if (tipo === 'mod') { let mid = id.replace(/[^a-z0-9]/g, ''); if (mid.length < 2 || /^\d/.test(mid)) mid = 'mod' + mid; fs.renameSync(path.join(dest, 'src/main/java/com/MODID'), path.join(dest, 'src/main/java/com', mid));
          const varre = d0 => { for (const e of fs.readdirSync(d0, { withFileTypes: true })) { const f = path.join(d0, e.name); if (e.isDirectory()) varre(f); else if (/\.(java|toml|gradle|mcmeta)$/.test(e.name)) troca(f, t => t.replaceAll('MODID', mid).replaceAll('NOME', nome.replace(/["'\\]/g, ''))); } }; varre(dest);
          novo = { id, nome, tipo, pasta: dest, pacote: 'com.' + mid, contexto: `Mod Forge 1.20.1 (Java 17), modid ${mid}.`, copiar: ['src', 'gradle', 'build.gradle', 'settings.gradle', 'gradle.properties', 'gradlew', 'gradlew.bat'] }; }
        else if (tipo === 'roblox') { troca(path.join(dest, 'default.project.json'), t => t.replace(/"name": "[^"]*"/, `"name": "${nome.replace(/["\\]/g, '')}"`)); troca(path.join(dest, 'DOCUMENTO.md'), t => t.replace(/^# [^\r\n]*/, '# ' + nome)); novo = { id, nome, tipo, pasta: dest, pacote: '', contexto: 'Jogo Roblox em Luau (Rojo). Veja DOCUMENTO.md.', copiar: ['*'] }; }
        else { troca(path.join(dest, 'project.godot'), t => t.replace(/config\/name="[^"]*"/, `config/name="${nome.replaceAll('"', '')}"`)); gravar(path.join(dest, 'DOCUMENTO.md'), `# ${nome}\n\nDocumento do jogo: ideia, personagens, regras e fases.\n`); novo = { id, nome, tipo, pasta: dest, pacote: '', contexto: 'Jogo 3D em Godot 4.8 (GDScript). Veja DOCUMENTO.md.', copiar: ['*'] }; }
      }
      salvarLista(`CRIOU projeto ${id} (${tipo}) em ${dest}`, () => { lista = [...lista, novo]; }); return { id, pasta: dest };
    },
    'GET trabalho': () => ({ estado: 'nenhum' }),
    'POST parar': () => ({ ok: true }),
  };
  for (const r of ['POST compilar', 'POST jogo3d', 'GET puppets/buscar', 'GET puppets/info', 'POST puppets/baixar', 'GET imagem', 'POST imagem/ligar', 'POST imagem/desligar', 'POST imagem/gerar', 'GET imagem/ver', 'GET imagem/abrir', 'GET controle', 'POST controle']) R[r] = () => pare(501, NAO_NESTA_VERSAO);
  // rotas que mexem em pastas do computador ou apagam projetos: só pelo próprio computador, nunca por dispositivo pareado
  const SO_LOCAL = new Set(['POST projeto/importar', 'POST projeto/excluir', 'POST projeto/recuperar', 'POST projeto/astra', 'POST projeto/duplicar', 'POST projeto/renomear']);
  return { rotas: R, soLocal: SO_LOCAL, lista: () => lista };
}

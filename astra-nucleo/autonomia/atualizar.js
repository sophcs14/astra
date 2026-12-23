'use strict';
/* Atualizar a Astra por uma versão nova do repositório (pasta baixada/clonada por você, p.ex. `git clone` ou o zip do GitHub).
   Sem --confirmo só MOSTRA o que mudaria. Com --confirmo: guarda backup dos arquivos trocados e aplica; desfaz com `desfazer-aplicacao <lote>`.
   Nunca toca em dados/, projetos.json, node_modules, backups, .git. Nunca apaga arquivo. Não baixa nada: a atualização é uma decisão sua. */
const fs = require('fs'), path = require('path'), A = require('./autonomia');
const PASTAS = ['astra-nucleo', 'estudio-2d', 'mac-web', 'ffdec', 'estudio-ia', 'pkg-mac'], PAREDE = ['PROJETO.md', 'README.md'];
const FORA = /(^|\/)(dados|node_modules|backup|puppets-baixados|ferramentas|\.git|projetos\.json)(\/|$)|\.antes-|\.(exe|dll|jar|zip)$/i;
const BINARIO = /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|mp3|wav|ogg|mp4|swf|fla|pdf)$/i;

function lista(raiz) {
  const out = [];
  for (const p of PASTAS) { const d = path.join(raiz, p); if (fs.existsSync(d)) for (const r of A.listar(d)) { const rel = p + '/' + r; if (!FORA.test(rel) && !A.SENSIVEL.test(rel)) out.push(rel); } }
  for (const f of PAREDE) if (fs.existsSync(path.join(raiz, f))) out.push(f);
  return out;
}
function comparar(de, repo) {
  const mudou = [], novos = [];
  for (const rel of lista(de)) {
    const novo = fs.readFileSync(path.join(de, rel)), local = path.join(repo, rel);
    if (!fs.existsSync(local)) novos.push({ rel, tipo: 'novo' });
    else if (A.sha(novo) !== A.sha(fs.readFileSync(local))) mudou.push({ rel, tipo: 'mudou' });
  }
  return [...mudou, ...novos];
}
function atualizar({ de, repo, dados, confirmo = false }) {
  if (!de) throw new A.Recusa('diga a pasta com a versao nova: --de <pasta>', 1);
  const nova = fs.realpathSync(de), local = fs.realpathSync(repo);
  if (nova === local) throw new A.Recusa('a pasta nova e o proprio repositorio', 1);
  if (!fs.existsSync(path.join(nova, 'astra-nucleo', 'servidor.ps1')) && !fs.existsSync(path.join(nova, 'astra-nucleo', 'app.js'))) throw new A.Recusa('essa pasta nao parece o repositorio da Astra (falta astra-nucleo)', 1);
  const mud = comparar(nova, local), seg = mud.filter(m => A.PROTEGIDOS.test(m.rel) || /\.(ps1|cs|cmd|sh|swift|bat)$/i.test(m.rel) || /(^|\/)autonomia\//.test(m.rel)).map(m => m.rel);
  const quebra = mud.filter(m => /\.js$/.test(m.rel)).map(m => { try { new (require('vm').Script)(fs.readFileSync(path.join(nova, m.rel), 'utf8'), { filename: m.rel }); return null; } catch (e) { return m.rel + ': ' + e.message; } }).filter(Boolean);
  const rel = { de: nova, mudancas: mud, tocaSegurancaOuScripts: seg, errosDeSintaxe: quebra, aplicado: false };
  if (!confirmo) { rel.aviso = 'Nada foi alterado. Revise a lista (principalmente tocaSegurancaOuScripts) e rode de novo com --confirmo.'; return rel; }
  A.checaParadaPublica(dados);
  if (quebra.length) throw new A.Recusa('a versao nova tem erro de sintaxe, nada foi aplicado:\n' + quebra.join('\n'), 4);
  const lote = path.join(A.pastas(dados).aplic, 'atualizacao', A.stamp()), info = { origem: local, itens: [] };
  for (const m of mud) {
    const dst = path.join(local, m.rel), bk = path.join(lote, 'antes', m.rel);
    if (fs.existsSync(dst)) { A.mkdir(path.dirname(bk)); fs.copyFileSync(dst, bk); }
    A.mkdir(path.dirname(dst)); fs.copyFileSync(path.join(nova, m.rel), dst); info.itens.push(m);
  }
  A.gravaJson(path.join(lote, 'info.json'), info);
  A.registrar(dados, `ATUALIZOU a Astra com ${info.itens.length} arquivo(s) de ${nova} (backup em ${lote}); mexeu em seguranca/scripts: ${seg.length}`);
  return { ...rel, aplicado: true, lote, aviso: 'Feche e abra a Astra para valer. Para voltar: node astra-auto.js desfazer-aplicacao "' + lote + '"' };
}
const FORA_REL = rel => FORA.test(rel) || /(^|\/)(saida|__pycache__)(\/|$)|\.pyc$|\.novo-\d+$/.test(rel);
/** Lista COMPLETA para releases/atualizador: inclui autonomia, mac, lancador, central (que a lista da IA esconde). Sem links simbolicos, sem dados do usuario, sem segredos. */
function listaTudo(raiz, max = 20000) {
  const out = [];
  const anda = (abs, rel) => { for (const e of fs.readdirSync(abs, { withFileTypes: true })) { if (e.isSymbolicLink() || out.length > max) continue; const r = rel + '/' + e.name; if (FORA_REL(r) || A.SENSIVEL.test(r)) continue; if (e.isDirectory()) anda(path.join(abs, e.name), r); else if (e.isFile()) out.push(r); } };
  for (const p of PASTAS) { const d = path.join(raiz, p); if (fs.existsSync(d) && fs.statSync(d).isDirectory()) anda(d, p); }
  for (const f of PAREDE) if (fs.existsSync(path.join(raiz, f))) out.push(f);
  return out;
}
module.exports = { atualizar, comparar, lista, listaTudo, FORA_REL };

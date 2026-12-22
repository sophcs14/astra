// Sincronização de projetos do Animation Studio 2D entre aparelhos (Mac, iPad, iPhone) pelo servidor da Astra.
// Cada projeto tem uma revisão (hash). Salvar com revisão antiga = conflito (409): nada é sobrescrito; as 15 últimas versões ficam guardadas.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const rev = t => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
const err = (c, m) => Object.assign(new Error(m), { c });
export function criarSync({ dados, registro }) {
  const raiz = path.join(dados, 'sync'); fs.mkdirSync(raiz, { recursive: true });
  const dir = id => { if (!/^[a-z0-9-]{3,64}$/.test(String(id ?? ''))) throw err(400, 'id invalido'); return path.join(raiz, id); };
  const meta = id => { const d = dir(id); try { return JSON.parse(fs.readFileSync(path.join(d, 'meta.json'), 'utf8')); } catch { return null; } };
  const R = {
    'GET sync/lista': () => ({ projetos: fs.readdirSync(raiz).filter(id => /^[a-z0-9-]{3,64}$/.test(id)).map(id => meta(id)).filter(Boolean).sort((a, b) => b.atualizado - a.atualizado) }),
    'GET sync/obter': a => { const m = meta(a.id); if (!m) throw err(404, 'projeto nao encontrado'); return { ...m, texto: fs.readFileSync(path.join(dir(a.id), 'atual.json'), 'utf8') }; },
    'POST sync/salvar': (a, d, quem) => {
      const texto = String(d?.texto ?? ''); if (!texto.startsWith('{')) throw err(400, 'conteudo invalido'); const nome = String(d?.nome ?? 'Animacao').slice(0, 60) || 'Animacao';
      const id = d?.id ? String(d.id) : (nome.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'animacao') + '-' + crypto.randomBytes(3).toString('hex');
      const dd = dir(id), antigo = meta(id);
      if (antigo && antigo.rev !== d?.base && antigo.rev !== rev(texto)) throw Object.assign(err(409, 'outro aparelho salvou uma versao mais nova; sua versao NAO foi sobrescrita'), { rev: antigo.rev });
      if (antigo && antigo.rev === rev(texto)) return { id, rev: antigo.rev, igual: true };
      fs.mkdirSync(path.join(dd, 'versoes'), { recursive: true });
      if (antigo) { fs.copyFileSync(path.join(dd, 'atual.json'), path.join(dd, 'versoes', `${antigo.atualizado}-${antigo.rev}.json`)); const v = fs.readdirSync(path.join(dd, 'versoes')).sort(); for (const x of v.slice(0, Math.max(0, v.length - 15))) fs.rmSync(path.join(dd, 'versoes', x)); }
      fs.writeFileSync(path.join(dd, 'atual.json') + '.novo', texto); fs.renameSync(path.join(dd, 'atual.json') + '.novo', path.join(dd, 'atual.json'));
      const m = { id, nome, rev: rev(texto), atualizado: Date.now(), bytes: Buffer.byteLength(texto), dispositivo: quem?.nome ?? '' }; fs.writeFileSync(path.join(dd, 'meta.json'), JSON.stringify(m)); registro(`SYNC salvou ${id} (${m.bytes} bytes) de ${m.dispositivo}`); return { id, rev: m.rev };
    },
    'GET sync/versoes': a => ({ versoes: fs.existsSync(path.join(dir(a.id), 'versoes')) ? fs.readdirSync(path.join(dir(a.id), 'versoes')).sort().reverse().map(n => ({ arquivo: n, quando: +n.split('-')[0] })) : [] }),
    'GET sync/versao': a => { if (!/^\d+-[0-9a-f]{16}\.json$/.test(a.arquivo ?? '')) throw err(400, 'versao invalida'); const f = path.join(dir(a.id), 'versoes', a.arquivo); if (!fs.existsSync(f)) throw err(404, 'versao nao encontrada'); return { texto: fs.readFileSync(f, 'utf8') }; },
  };
  return { rotas: R, rev };
}

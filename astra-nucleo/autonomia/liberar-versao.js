'use strict';
/* SO PARA O DONO DO REPOSITORIO: fecha uma versao (versao.json + MANIFESTO-VERSAO.json assinado com Ed25519).
   A chave PRIVADA fica num arquivo FORA do repositorio (nunca no codigo, nunca no git). A chave publica vai dentro do manifesto.
   Uso:
     node astra-auto.js liberar-versao --gerar-chave <arquivo.pem>                       (uma vez; guarde o arquivo em lugar seguro, fora do repo)
     node astra-auto.js liberar-versao --versao 1.1.0 --chave <arquivo.pem> [--repo <pasta>] [--novidade "texto"]... [--data AAAA-MM-DD]
   Depois: git add -A; git commit; git push. A Astra de cada aparelho pede para fixar a impressao digital na 1a atualizacao. */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), A = require('./autonomia'), U = require('./atualizar'), V = require('./atualizador');

function gerarChave(arq, repo) {
  const f = path.resolve(arq), r = path.resolve(repo);
  if (f.startsWith(r + path.sep)) throw new A.Recusa('a chave privada nao pode ficar dentro do repositorio: ' + f, 1);
  if (fs.existsSync(f)) throw new A.Recusa('ja existe: ' + f + ' (nao sobrescrevo chave)', 1);
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(f, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  return { arquivo: f, impressao: V.impressao(publicKey.export({ type: 'spki', format: 'der' }).toString('base64')) };
}
function liberar({ repo, versao, chave, novidades = [], data, testes }) {
  if (!V.semver(versao)) throw new A.Recusa('versao invalida (use 1.2.3)', 1);
  const r = path.resolve(repo), kf = path.resolve(chave || '');
  if (kf.startsWith(r + path.sep)) throw new A.Recusa('a chave privada nao pode estar dentro do repositorio', 1);
  if (!fs.existsSync(kf)) throw new A.Recusa('chave privada nao encontrada: ' + kf, 1);
  const priv = crypto.createPrivateKey(fs.readFileSync(kf)), pubB64 = crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).toString('base64');
  const vf = path.join(r, 'astra-nucleo', 'versao.json'), v0 = A.lerJson(vf, {});
  const v = { versao, data: data || new Date().toISOString().slice(0, 10), novidades: novidades.length ? novidades : (v0.novidades || []), testes: testes || v0.testes || [] };
  fs.writeFileSync(vf, JSON.stringify(v, null, 1) + '\n');
  const arquivos = {}; for (const rel of U.listaTudo(r).sort()) arquivos[rel] = A.sha(fs.readFileSync(path.join(r, rel)));
  const bruto = JSON.stringify({ versao, data: v.data, chave: pubB64, arquivos });
  const assinatura = crypto.sign(null, Buffer.from(bruto), priv).toString('base64');
  fs.writeFileSync(path.join(r, 'MANIFESTO-VERSAO.json'), JSON.stringify({ corpo: bruto, assinatura }, null, 1) + '\n');
  return { versao, arquivos: Object.keys(arquivos).length, impressao: V.impressao(pubB64) };
}
function cli(o, repoPadrao) {
  const repo = o.repo || repoPadrao;
  if (o['gerar-chave']) return gerarChave(o['gerar-chave'], repo);
  const nov = [].concat(o.novidade || []).filter(x => typeof x === 'string').flatMap(x => x.split('|'));
  return liberar({ repo, versao: o.versao, chave: o.chave || process.env.ASTRA_CHAVE_PRIVADA, novidades: nov, data: o.data });
}
module.exports = { gerarChave, liberar, cli };

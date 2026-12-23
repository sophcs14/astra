#!/usr/bin/env node
'use strict';
/* Linha de comando do motor de autonomia da Astra (Windows e Mac). Ver LEIA-ME.md. */
const path = require('path'), fs = require('fs'), A = require('./autonomia'), T = require('./tarefas'), API = require('./api');

const AJUDA = `Astra autonomia (so em copias, so IA local, parada de emergencia sempre valida)
  node astra-auto.js status
  node astra-auto.js parar | liberar
  node astra-auto.js ciclo --projeto <copia> [--teste node-check | --cmd <programa> [args...]] [--modelo m] [--tentativas 4] [--minutos 20] [--astra]
  node astra-auto.js editar --projeto <copia> --arquivo <rel> --linha N --objetivo "texto" [--cmd ... | --teste node-check] [--astra]
  node astra-auto.js enfileirar --projeto <copia> [mesmas opcoes do ciclo]   |   node astra-auto.js trabalhar
  node astra-auto.js desfazer <id>
  node astra-auto.js api <op> --json '{...}' [--projetos <projetos.json>] [--ferramentas <pasta>]     (usado pelo servidor)
  node astra-auto.js tarefa-rodar <id> [--ate planejar|tudo]                                          (segundo plano)
  node astra-auto.js tarefas | memoria
  node astra-auto.js desafios listar|validar|rodar|aprendizado [--lang java|luau|godot] [--nivel N] [--nivel-max N] [--id x] [--modelo m] [--ferramentas <pasta>]
  node astra-auto.js copiar-astra [--repo <pasta do repositorio>]   |   melhorar [--repo ...]   |   diferencas
  node astra-auto.js aplicar --confirmo [--aceito-seguranca]   (so depois de revisar 'diferencas')
  node astra-auto.js atualizar --de <pasta com a versao nova do repositorio> [--confirmo]    (mostra o que muda; aplica so com --confirmo; backup e desfazer)
  node astra-auto.js desfazer-aplicacao <pasta do lote>
  node astra-auto.js atualiza-rodar --repo <pasta>                                                    (segundo plano; usado pelo botao Atualizar)
  node astra-auto.js liberar-versao ...                                                               (so o dono: assina a versao; ver liberar-versao.js)
Opcoes gerais: --dados <pasta> (padrao astra-nucleo/dados), --base http://127.0.0.1:11434`;

function args(av) {
  const o = { _: [] };
  for (let i = 0; i < av.length; i++) {
    const a = av[i];
    if (a === '--cmd') { o.cmd = av.slice(i + 1); break; }          // tudo depois de --cmd é o comando de teste
    if (a.startsWith('--')) { const k = a.slice(2); const v = av[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } }
    else o._.push(a);
  }
  return o;
}
const spec = o => o.cmd && o.cmd.length ? { tipo: 'comando', argv: o.cmd } : { tipo: 'node-check' };
const saida = o => console.log(typeof o === 'string' ? o : JSON.stringify(o, null, 1));

(async () => {
  const o = args(process.argv.slice(2)), cmd = o._[0], dados = path.resolve(o.dados || A.DADOS_PADRAO), repo = path.resolve(o.repo || path.join(__dirname, '..', '..'));
  const ctx = { dados, base: o.base };
  try {
    switch (cmd) {
      case 'status': saida({ dados, parada: A.paradaPedida(dados), ia: await A.ollamaLigado(o.base).catch(e => e.message), fila: A.lerFila(dados).map(i => ({ id: i.id, estado: i.estado, resultado: i.resultado })) }); break;
      case 'parar': A.parar(dados); saida('PARADA ligada. Nada roda ate "liberar".'); break;
      case 'liberar': A.liberar(dados); saida('Parada liberada.'); break;
      case 'ciclo': { const r = await A.ciclo({ raiz: path.resolve(o.projeto || ''), teste: spec(o), modelo: o.modelo, modo: o.astra ? 'astra' : 'codigo', maxTentativas: o.tentativas && +o.tentativas, maxMinutos: o.minutos && +o.minutos }, ctx); saida(r); process.exitCode = r.ok ? 0 : (r.codigo || 1); break; }
      case 'editar': { const r = await A.editarTrecho({ raiz: path.resolve(o.projeto || ''), rel: o.arquivo, linha: +o.linha, objetivo: o.objetivo, teste: spec(o), modelo: o.modelo, modo: o.astra ? 'astra' : 'codigo' }, ctx); saida(r); process.exitCode = r.ok ? 0 : (r.codigo || 1); break; }
      case 'enfileirar': saida(A.enfileirar(dados, { raiz: path.resolve(o.projeto || ''), teste: spec(o), modelo: o.modelo, modo: o.astra ? 'astra' : 'codigo', maxTentativas: o.tentativas && +o.tentativas, maxMinutos: o.minutos && +o.minutos })); break;
      case 'trabalhar': saida(await A.trabalhar(ctx)); break;
      case 'desfazer': saida(A.desfazer(dados, o._[1])); break;
      case 'copiar-astra': saida(A.copiarAstra({ repo, dados })); break;
      case 'melhorar': { const r = await A.melhorarAstra({ repo, dados, modelo: o.modelo }, ctx); saida(r); process.exitCode = r.ciclo.ok ? 0 : (r.ciclo.codigo || 1); break; }
      case 'diferencas': saida(A.diferencas({ copia: path.join(dados, 'areas', 'astra-cli') })); break;
      case 'aplicar': saida(A.aplicar({ copia: path.join(dados, 'areas', 'astra-cli'), dados, confirmo: o.confirmo === true, aceitoSeguranca: o['aceito-seguranca'] === true })); break;
      case 'atualizar': saida(require('./atualizar').atualizar({ de: o.de, repo, dados, confirmo: o.confirmo === true })); break;
      case 'desfazer-aplicacao': saida(A.desfazerAplicacao({ dados, lote: path.resolve(o._[1] || '') })); break;
      case 'api': {
        const corpo = o.entrada ? JSON.parse(fs.readFileSync(o.entrada, 'utf8').replace(/^\uFEFF/, '')) : (o.json ? JSON.parse(o.json) : {});
        const r = await API.executar(o._[1], corpo, { dados, base: o.base, ferramentas: o.ferramentas, projetos: path.resolve(o.projetos || path.join(__dirname, '..', 'projetos.json')) }); console.log(JSON.stringify(r)); process.exitCode = r.ok ? 0 : 1; break;
      }
      case 'atualiza-rodar': { try { await require('./atualizador').rodarJob(dados, path.resolve(o.repo || path.join(__dirname, '..', '..'))); saida({ ok: true }); } catch (e) { saida({ erro: e.message }); process.exitCode = 1; } break; }
      case 'liberar-versao': saida(require('./liberar-versao').cli(o, path.resolve(__dirname, '..', '..'))); break;
      case 'tarefa-rodar': { const r = await T.rodar(dados, o._[1], { dados, base: o.base, ferramentas: o.ferramentas }, o.ate === 'planejar' ? 'planejar' : 'tudo'); saida({ id: r.id, estado: r.estado, motivo: r.motivo }); process.exitCode = r.estado === 'concluida' || r.estado === 'planejada' ? 0 : 1; break; }
      case 'tarefas': saida(T.listar(dados)); break;
      case 'memoria': saida(T.lerMemoria(dados)); break;
      case 'desafios': process.exitCode = await require('./desafios').cli(o, { dados, repo }); break;
      default: saida(AJUDA);
    }
  } catch (e) { console.error((e.recusa ? '' : 'ERRO: ') + e.message); process.exitCode = e.codigo || 1; }
})();

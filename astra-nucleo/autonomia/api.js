'use strict';
/* Operações que o servidor da Astra (e a interface) chamam. Tudo validado aqui; o servidor só repassa.
   Trabalho demorado roda em processo separado em segundo plano (o servidor nunca fica esperando o modelo). */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const A = require('./autonomia'), T = require('./tarefas');
const { Recusa } = A;

const ID_PROJ = /^[\w.-]{1,40}$/, ID_TAREFA = /^t-\d{14}-[0-9a-f]{4}$/, MODELO = /^[\w.:\/-]{1,60}$/;
const CLI = path.join(__dirname, 'astra-auto.js');

function lerProjetos(arq) { try { return JSON.parse(fs.readFileSync(arq, 'utf8').replace(/^\uFEFF/, '')); } catch { return []; } }
/** Projeto → como testar e o que a IA pode mudar. Só projetos com perfil conhecido entram. */
function resolverProjeto(ctx, id) {
  if (!ID_PROJ.test(String(id || ''))) throw new Recusa('projeto invalido', 1);
  const p = [].concat(lerProjetos(ctx.projetos)).find(x => x && x.id === id); if (!p) throw new Recusa('projeto desconhecido: ' + id, 1);
  let perfil, modo = 'codigo';
  if (p.tipo === 'astra' || p.tipo === 'estudio') { perfil = p.tipo === 'estudio' ? 'estudio' : 'astra'; modo = 'astra'; }
  else if (p.tipo === 'godot') perfil = 'godot'; else if (p.tipo === 'roblox') perfil = 'luau'; else if (p.tipo === 'mod') perfil = 'gradle';
  else throw new Recusa(`projetos do tipo "${p.tipo}" ainda nao tem teste automatico para a autonomia`, 1);
  const raiz = path.join(ctx.dados, 'areas', id); if (!fs.existsSync(raiz)) throw new Recusa('crie a copia de trabalho antes (Alteracoes › Criar copia)', 1);
  return { p, raiz, perfil, modo, original: p.pasta };
}
function iniciar(ctx, id, ate) {
  if (!ID_TAREFA.test(id)) throw new Recusa('id invalido', 1);
  const dir = path.join(T.dirTarefas(ctx.dados), id); A.mkdir(dir);
  const fd = fs.openSync(path.join(dir, 'saida.log'), 'a');
  const args = [CLI, 'tarefa-rodar', id, '--ate', ate, '--dados', ctx.dados];
  for (const [k, v] of [['base', ctx.base], ['ferramentas', ctx.ferramentas]]) if (v) args.push('--' + k, v);
  const filho = cp.spawn(process.execPath, args, { detached: true, stdio: ['ignore', fd, fd], windowsHide: true }); filho.unref(); fs.closeSync(fd);
  A.registrar(ctx.dados, `${id}: segundo plano iniciado (${ate}) PID ${filho.pid}`); return filho.pid;
}
const tarefaDe = (ctx, c) => { if (!ID_TAREFA.test(String(c.id || ''))) throw new Recusa('id de tarefa invalido', 1); return T.ler(ctx.dados, c.id); };

const REPO = path.resolve(__dirname, '..', '..');
function pastaDe(x) { const v = String(x || '').trim(); if (!v || v.length > 300 || /[\u0000-\u001f]/.test(v)) throw new Recusa('informe a pasta com a versao nova', 1); const r = path.resolve(v); if (!fs.existsSync(r) || !fs.statSync(r).isDirectory()) throw new Recusa('pasta nao encontrada: ' + r, 1); return r; }
const OPS = {
  async estado(ctx) {
    const rec = T.recuperar(ctx.dados);
    return { parada: A.paradaPedida(ctx.dados), ia: await A.ollamaLigado(ctx.base).catch(() => false), java: (ctx.javaAberto || A.javaAberto)(), node: process.version, tarefas: T.listar(ctx.dados), memoria: T.lerMemoria(ctx.dados).licoes.length, recuperadas: rec, tipos: Object.keys(T.TIPOS) };
  },
  async criar(ctx, c) {
    const r = resolverProjeto(ctx, c.projeto); if (c.modelo && !MODELO.test(c.modelo)) throw new Recusa('modelo invalido', 1);
    if (A.paradaPedida(ctx.dados)) throw new Recusa('a parada de emergencia esta ligada; libere antes', 9);
    const t = T.criar(ctx.dados, { projeto: c.projeto, raiz: r.raiz, original: r.original, perfil: r.perfil, modo: r.modo, tipo: String(c.tipo), objetivo: c.objetivo, modelo: c.modelo || undefined });
    t.projetoInfo = r.p.compilar ? { compilar: r.p.compilar } : null; T.salvar(ctx.dados, t);
    return { id: t.id, pid: iniciar(ctx, t.id, c.auto ? 'tudo' : 'planejar') };
  },
  async executar(ctx, c) { const t = tarefaDe(ctx, c); if (t.estado !== 'planejada') throw new Recusa('so da para executar uma tarefa planejada (estado: ' + t.estado + ')', 1); if (T.viva(t)) throw new Recusa('ja esta rodando', 1); return { pid: iniciar(ctx, t.id, 'tudo') }; },
  async retomar(ctx, c) { const t = tarefaDe(ctx, c); if (T.viva(t)) throw new Recusa('ja esta rodando', 1); if (!['interrompida', 'falhou', 'parada'].includes(t.estado)) throw new Recusa('nada a retomar (estado: ' + t.estado + ')', 1); try { fs.unlinkSync(path.join(T.dirTarefas(ctx.dados), t.id, 'CANCELAR')); } catch { } t.plano.forEach(p => { if (p.estado === 'falhou' || p.estado === 'pulado') { p.estado = 'pendente'; p.tentativas = []; } }); t.estado = 'planejada'; T.salvar(ctx.dados, t); return { pid: iniciar(ctx, t.id, 'tudo') }; },
  async cancelar(ctx, c) { const t = tarefaDe(ctx, c); A.mkdir(path.join(T.dirTarefas(ctx.dados), t.id)); fs.writeFileSync(path.join(T.dirTarefas(ctx.dados), t.id, 'CANCELAR'), A.agora()); A.registrar(ctx.dados, `${t.id}: cancelamento pedido`); return { ok: true }; },
  async resumo(ctx, c) { tarefaDe(ctx, c); return T.resumo(ctx.dados, c.id); },
  async desfazer(ctx, c) { tarefaDe(ctx, c); return { arquivos: T.desfazer(ctx.dados, c.id) }; },
  async parar(ctx) { A.parar(ctx.dados); return { parada: true }; },
  async liberar(ctx) { A.liberar(ctx.dados); return { parada: false }; },
  async memoria(ctx) { return { licoes: T.lerMemoria(ctx.dados).licoes.slice(-40).reverse().map(l => ({ k: l.k, projeto: l.projeto, arquivo: l.arquivo, ok: l.ok, resumo: l.resumo, quando: l.quando })) }; },
  /* Atualizar a Astra por uma versão nova do repositório (pasta baixada por você). Só vira ação com confirmo:true (o botão), com backup e desfazer. */
  async atualizar_ver(ctx, c) { return require('./atualizar').atualizar({ de: pastaDe(c.de), repo: ctx.repo || REPO, dados: ctx.dados, confirmo: false }); },
  async atualizar_aplicar(ctx, c) { if (c.confirmo !== true) throw new Recusa('aplicar a atualizacao exige a confirmacao do botao', 1); return require('./atualizar').atualizar({ de: pastaDe(c.de), repo: ctx.repo || REPO, dados: ctx.dados, confirmo: true }); },
  async atualizar_desfazer(ctx, c) {
    const lote = path.resolve(String(c.lote || '')), raizLotes = path.resolve(A.pastas(ctx.dados).aplic, 'atualizacao') + path.sep;
    if (!lote.startsWith(raizLotes) || lote === raizLotes.slice(0, -1)) throw new Recusa('lote invalido', 1);
    A.checaParadaPublica(ctx.dados); return { arquivos: A.desfazerAplicacao({ dados: ctx.dados, lote }) };
  },
  async atualizar_lotes(ctx) { const d = path.join(A.pastas(ctx.dados).aplic, 'atualizacao'); try { return { lotes: fs.readdirSync(d).sort().reverse().slice(0, 5).map(n => ({ lote: path.join(d, n), quando: n })) }; } catch { return { lotes: [] }; } },
  /* Atualizador integrado (ver atualizador.js). Verificar/atualizar rodam em segundo plano; a interface consulta atualiza_estado. */
  async atualiza_estado(ctx) { return require('./atualizador').estado(ctx.dados, ctx.repo || REPO); },
  async atualiza_verificar(ctx, c) { const U = require('./atualizador'); const r = ctx.repo || REPO; if (c.auto === true && !U.devidaAuto(ctx.dados)) return { pulou: true }; return { pid: U.iniciarJob(ctx.dados, r, { tipo: 'verificar' }) }; },
  async atualiza_iniciar(ctx, c) {
    if (c.autorizo !== true) throw new Recusa('atualizar exige a sua autorizacao (botao "Atualizar Astra")', 1);
    const U = require('./atualizador'), comp = c.componentes === undefined ? undefined : [].concat(c.componentes).map(String).filter(k => Object.prototype.hasOwnProperty.call(U.COMPONENTES, k));
    if (comp && !comp.length) throw new Recusa('componente invalido', 1); A.checaParadaPublica(ctx.dados);
    return { pid: U.iniciarJob(ctx.dados, ctx.repo || REPO, { tipo: 'atualizar', autorizo: true, componentes: comp, confiarChave: typeof c.confiarChave === 'string' ? c.confiarChave.slice(0, 80) : undefined, aceitoSemAssinatura: c.aceitoSemAssinatura === true, recompilar: c.recompilar === true }) };
  },
  async atualiza_voltar(ctx, c) { return require('./atualizador').voltar(ctx.dados, ctx.repo || REPO, { autorizo: c.autorizo === true, id: c.id }); },
  async esquecer(ctx, c) { if (!/^[0-9a-f]{12}$/.test(String(c.k))) throw new Recusa('chave invalida', 1); return { removidas: T.esquecer(ctx.dados, c.k) }; }
};

/** Ponto único de entrada: devolve sempre {ok, dados|erro, codigo}; nunca lança. */
async function executar(op, corpo, ctx) {
  try {
    if (!Object.prototype.hasOwnProperty.call(OPS, op)) throw new Recusa('operacao invalida: ' + op, 1);
    const c = corpo && typeof corpo === 'object' ? corpo : {};
    return { ok: true, dados: await OPS[op]({ ...ctx, dados: path.resolve(ctx.dados) }, c) };
  } catch (e) { if (!e.recusa) A.registrar(ctx.dados, 'erro na API: ' + e.message); return { ok: false, erro: e.recusa ? e.message : 'erro interno: ' + e.message, codigo: e.codigo || 1, ...(e.extra ? { extra: e.extra } : {}) }; }
}
module.exports = { executar, resolverProjeto, OPS, CLI };

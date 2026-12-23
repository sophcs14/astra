'use strict';
/* Servidor de teste da interface: serve o app de verdade (astra-nucleo) e liga /api/auto ao motor de verdade (api.js, processos em segundo
   plano, portão funcional) com um Ollama falso. O resto de /api responde o mínimo para o app abrir. Uso: node servidor-mock.js <porta> */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const API = require('../api'), NUC = path.resolve(__dirname, '..', '..'), porta = +process.argv[2] || 8761, CHAVE = 'chave-de-teste';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-ui-')), dados = path.join(tmp, 'dados'), area = path.join(dados, 'areas', 'astra'); fs.mkdirSync(area, { recursive: true });
for (const f of ['nucleo.js', 'forja.js', 'executor.js', 'app.js', 'app.html']) fs.copyFileSync(path.join(NUC, f), path.join(area, f));
const proj = [{ id: 'astra', nome: 'Melhorar a Astra', tipo: 'astra', pasta: NUC, pacote: '', contexto: '', area: true }, { id: 'jogo', nome: 'Jogo teste', tipo: 'godot', pasta: '/x', pacote: '', contexto: '', area: false }];
const projetos = path.join(tmp, 'projetos.json'); fs.writeFileSync(projetos, JSON.stringify(proj));
let atraso = 0;
const ollama = http.createServer((q, s) => { if (q.url === '/api/tags') return s.end('{}'); let b = ''; q.on('data', d => b += d); q.on('end', () => { const p = JSON.parse(b).messages[0].content; const w = Date.now() + atraso; while (Date.now() < w); s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ message: { content: /Voce planeja/.test(p) ? JSON.stringify({ passos: [{ arquivo: 'app.js', acao: 'editar', descricao: 'enfeitar o titulo do inicio' }] }) : "<<<<<<< BUSCAR\nconst TITULOS={inicio:'Início'\n=======\nconst TITULOS={inicio:'Início ✦'\n>>>>>>> TROCAR" }, prompt_eval_count: 40, eval_count: 20 })); }); });
ollama.listen(0, '127.0.0.1', () => {
  const repoT = path.join(tmp, 'repo'); fs.mkdirSync(path.join(repoT, 'astra-nucleo'), { recursive: true }); fs.writeFileSync(path.join(repoT, 'astra-nucleo', 'versao.json'), '{"versao":"1.0.0","testes":[]}');
  const base = 'http://127.0.0.1:' + ollama.address().port, ctx = { dados, base, projetos, repo: repoT, javaAberto: () => false };
  http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x'), n = u.pathname.slice(1) || 'app.html'; let b = ''; q.on('data', d => b += d); q.on('end', async () => {
      const json = (o, c = 200) => { s.statusCode = c; s.setHeader('content-type', 'application/json; charset=utf-8'); s.end(JSON.stringify(o)); };
      if (n.startsWith('api/')) {
        if (q.headers['x-astra'] !== CHAVE) return json({ erro: 'chave ausente' }, 403); const rota = n.slice(4);
        if (rota === 'auto') { const c = q.method === 'POST' ? JSON.parse(b || '{}') : { op: 'estado' }; const r = await API.executar(c.op, c, ctx); return r.ok ? json(r) : json({ erro: r.erro }, 409); }
        if (rota === 'dados-teste') return json({ dados });
        if (rota === 'atraso') { atraso = JSON.parse(b).ms; return json({ ok: true }); }
        if (rota === 'projetos') return json({ projetos: proj });
        if (rota === 'recursos') return json({ ramTotal: 16e9, ramLivre: 8e9, vramTotal: 4e9, vramLivre: 2e9, jogo: false, gpu: false });
        if (rota === 'estado') return s.end('null');
        if (rota === 'controle') return json({ parada: false, autorizacao: null, aoVivo: null, log: [], rodando: false, tarefa: '', saida: '' });
        if (rota === 'parar') { require('../autonomia').parar(dados); return json({ ok: true }); }
        return json({});
      }
      const f = n === 'app.html' ? path.join(NUC, 'app.html') : path.join(NUC, path.basename(n));
      if (!/^[\w.-]+\.(js|html)$/.test(path.basename(f)) || !fs.existsSync(f)) { s.statusCode = 404; return s.end('nao'); }
      s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8'); s.end(fs.readFileSync(f, 'utf8').replace('__CHAVE__', CHAVE));
    });
  }).listen(porta, '127.0.0.1', () => console.log('PRONTO ' + porta + ' ' + area));
});

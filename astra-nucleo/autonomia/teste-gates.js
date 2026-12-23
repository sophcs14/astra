'use strict';
/* Portões de Godot e Gradle com executáveis FALSOS (scripts) — prova a lógica do portão e o caminho completo da tarefa. O Godot/Gradle de verdade
   só existem no Ally; aqui se testa: achar o Godot, passar o caminho certo, ler erro, aceitar/recusar, e a tarefa corrigir um .gd/.java. Uso: node teste-gates.js */
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const A = require('./autonomia'), T = require('./tarefas'), G = require('./funcional');
const R = []; let falhou = 0;
const t = async (n, f) => { try { await f(); R.push('ok     ' + n); } catch (e) { falhou++; R.push('FALHOU ' + n + ' · ' + e.message); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-gates-'));
const w = (f, c, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); if (x) fs.chmodSync(f, 0o755); };
const NODE = process.execPath;
/* Godot falso: lê --path, varre .gd e falha se achar "BROKEN" (como um Parse Error) */
const godotFalso = `#!${NODE}\nconst fs=require('fs'),p=require('path');const a=process.argv;const d=a[a.indexOf('--path')+1];let bad=null;\nfor(const f of fs.readdirSync(d))if(f.endsWith('.gd')&&/BROKEN/.test(fs.readFileSync(p.join(d,f),'utf8')))bad=f;\nif(bad){console.log('SCRIPT ERROR: Parse Error: BROKEN em '+bad);process.exit(1)}console.log('ok');process.exit(0);\n`;
const gradleFalso = `#!${NODE}\nconst fs=require('fs'),p=require('path');let bad=null;const rec=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=p.join(d,e.name);if(e.isDirectory())rec(f);else if(f.endsWith('.java')&&/BROKEN/.test(fs.readFileSync(f,'utf8')))bad=f}};rec(process.cwd());\nif(bad){console.log('Foo.java:3: error: cannot find symbol BROKEN');process.exit(1)}console.log('BUILD SUCCESSFUL');\n`;
let seq = 0; const mundo = () => { const b = path.join(tmp, 'm' + (++seq)); return { b, dados: path.join(b, 'dados'), raiz: path.join(b, 'dados', 'areas', 'p'), ferr: path.join(b, 'ferramentas') }; };
const plano = a => JSON.stringify({ passos: [{ arquivo: a, acao: 'editar', descricao: 'corrigir o erro' }] }), bloco = (b, n) => `<<<<<<< BUSCAR\n${b}\n=======\n${n}\n>>>>>>> TROCAR`;
const modelo = (...f) => { let i = 0; return async () => ({ texto: f[Math.min(i++, f.length - 1)], tokens: 50 }); };
(async () => {
  await t('Godot: não achando o executável, o portão diz "ambiente" e não aprova nada', async () => { const m = mundo(); w(path.join(m.raiz, 'p.gd'), 'x\n'); const r = await G.portao({ raiz: m.raiz, perfil: 'godot', ferramentas: m.ferr }); assert.strictEqual(r.codigo, 2); assert(r.falhas[0].startsWith('ambiente:')); });
  await t('Godot: acha Godot*.exe na pasta godot* (prefere o _console, que escreve no terminal), lê Parse Error e aprova quando corrige', async () => {
    const m = mundo(); w(path.join(m.ferr, 'godot-4.2', 'Godot_v4.2-stable_win64.exe'), '#!/bin/false\n', true); w(path.join(m.ferr, 'godot-4.2', 'Godot_v4.2-stable_win64_console.exe'), godotFalso, true);
    w(path.join(m.raiz, 'p.gd'), 'extends Node\nvar x = BROKEN\n'); let r = await G.portao({ raiz: m.raiz, perfil: 'godot', ferramentas: m.ferr }); assert.strictEqual(r.codigo, 1, r.saida); assert(/^godot:.*Parse Error/.test(r.falhas[0]), r.falhas[0]);
    w(path.join(m.raiz, 'p.gd'), 'extends Node\nvar x = 1\n'); r = await G.portao({ raiz: m.raiz, perfil: 'godot', ferramentas: m.ferr }); assert.strictEqual(r.codigo, 0, r.saida);
  });
  await t('tarefa de bug em projeto Godot: corrige o .gd na cópia e corrige e, sem teste de comportamento, fica sem_prova (nao aprovada)', async () => {
    const m = mundo(); w(path.join(m.ferr, 'godot-4.2', 'Godot_v4.2-stable_win64.exe'), godotFalso, true); w(path.join(m.raiz, 'p.gd'), 'extends Node\nvar x = BROKEN\n');
    const x = T.criar(dados0(m), { projeto: 'jogo', raiz: m.raiz, perfil: 'godot', tipo: 'bug', objetivo: 'o script nao carrega, corrija', modo: 'codigo' });
    const portao = o => G.portao({ ...o, ferramentas: m.ferr });
    const r = await T.rodar(m.dados, x.id, { dados: m.dados, chat: modelo(plano('p.gd'), bloco('var x = BROKEN', 'var x = 1')), portao, javaAberto: () => false }, 'tudo');
    assert.strictEqual(r.estado, 'sem_prova', r.motivo); assert(fs.readFileSync(path.join(m.raiz, 'p.gd'), 'utf8').includes('var x = 1'));
  });
  await t('tarefa Godot: correção que não resolve é desfeita (a cópia volta ao que estava)', async () => {
    const m = mundo(); w(path.join(m.ferr, 'godot-4.2', 'Godot_v4.2-stable_win64.exe'), godotFalso, true); const orig = 'extends Node\nvar x = BROKEN\nvar y = 2\n'; w(path.join(m.raiz, 'p.gd'), orig);
    const x = T.criar(m.dados, { projeto: 'jogo', raiz: m.raiz, perfil: 'godot', tipo: 'bug', objetivo: 'o script nao carrega, corrija', modo: 'codigo' });
    const r = await T.rodar(m.dados, x.id, { dados: m.dados, chat: modelo(plano('p.gd'), bloco('var y = 2', 'var y = 3')), portao: o => G.portao({ ...o, ferramentas: m.ferr }), javaAberto: () => false }, 'tudo');
    assert.notStrictEqual(r.estado, 'concluida'); assert.strictEqual(fs.readFileSync(path.join(m.raiz, 'p.gd'), 'utf8'), orig);
  });
  await t('Gradle: usa o programa configurado na pasta da cópia, lê "error:" e aprova quando compila', async () => {
    const m = mundo(); w(path.join(m.raiz, 'gradlew'), gradleFalso, true); w(path.join(m.raiz, 'src/main/java/Foo.java'), 'class Foo { int x = BROKEN; }\n'); const projeto = { compilar: { programa: 'gradlew.bat', args: '--offline compileJava', java: m.b } };
    let r = await G.portao({ raiz: m.raiz, perfil: 'gradle', projeto }); assert.strictEqual(r.codigo, 1, r.saida); assert(/^gradle:.*error:/.test(r.falhas[0]), r.falhas[0]);
    w(path.join(m.raiz, 'src/main/java/Foo.java'), 'class Foo { int x = 1; }\n'); r = await G.portao({ raiz: m.raiz, perfil: 'gradle', projeto }); assert.strictEqual(r.codigo, 0, r.saida);
    r = await G.portao({ raiz: m.raiz, perfil: 'gradle', projeto: {} }); assert.strictEqual(r.codigo, 2);
  });
  console.log(R.join('\n')); console.log(falhou ? `\nFALHARAM ${falhou} de ${R.length}` : `\nTODOS PASSARAM de ${R.length}`); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(falhou ? 1 : 0);
})();
function dados0(m) { return m.dados; }

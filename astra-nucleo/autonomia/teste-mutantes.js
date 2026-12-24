'use strict';
/* Teste dos TESTES: aplica erros plausiveis (mutantes) na solucao de cada desafio que tem mutantes.json e exige que o teste de comportamento os PEGUE.
   Um desafio que deixa um mutante passar aprovaria codigo errado. Usa Lua comum (shim); sem Lua, pula. */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), assert = require('assert');
const D = require('./desafios'), G = require('./funcional');
const luas = ['lua', 'lua5.4', 'lua5.3', 'texlua', 'luajit'].filter(n => { try { const r = cp.spawnSync(n, ['-e', 'x=1']); return r.error === undefined && r.status !== null; } catch { return false; } });
const lua = luas[0]; let n = 0, falhas = 0;
const copia = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const x = path.join(a, e.name), y = path.join(b, e.name); e.isDirectory() ? copia(x, y) : fs.copyFileSync(x, y); } };
function roda(dir, c) { const x = cp.spawnSync(lua, [path.join(__dirname, 'lua-shim.lua'), dir], { encoding: 'utf8', timeout: 60000 }); const p = G.lerProtocolo((x.stdout || '') + (x.stderr || '')); return p; }
if (!lua) { console.log('sem Lua neste aparelho: mutantes pulados (rode no Ally/Mac com Lua)'); process.exit(0); }
for (const c of D.listar({ lang: 'luau' })) {
  const mf = path.join(c.dir, 'mutantes.json'); if (!fs.existsSync(mf)) continue;
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-mut-')); copia(path.join(c.dir, 'solucao'), base); copia(path.join(c.dir, 'testes'), path.join(base, 'testes'));
  const ref = roda(base, c); assert(ref.falhas.length === 0 && ref.ok.length > 0, c.id + ': a solucao precisa passar sem mutantes');
  for (const m of JSON.parse(fs.readFileSync(mf, 'utf8'))) {
    const f = path.join(base, m.arquivo), orig = fs.readFileSync(f, 'utf8');
    if (!orig.includes(m.de)) { falhas++; console.log(`FALHOU ${c.id} · mutante "${m.nome}": trecho nao encontrado (mutantes.json desatualizado)`); continue; }
    fs.writeFileSync(f, orig.replace(m.de, m.para));
    const r = roda(base, c); const pegou = r.falhas.length > 0 || r.ok.length === 0; fs.writeFileSync(f, orig); n++;
    if (pegou) console.log(`ok  ${c.id} · pega: ${m.nome} (${r.falhas.length} teste(s))`); else { falhas++; console.log(`FALHOU ${c.id} · mutante SOBREVIVEU: ${m.nome}`); }
  }
  fs.rmSync(base, { recursive: true, force: true });
}
console.log(`\n${n - falhas}/${n} mutantes pegos (${lua})`); process.exit(falhas ? 1 : 0);

-- Testes de comportamento (protocolo ASTRA). A IA NAO tem acesso a este arquivo: o portao usa o do desafio original.
local passou, falhou, t0 = 0, 0, os.clock()
local function teste(nome, f)
    local ok, erro = pcall(f)
    if ok then
        passou = passou + 1
        print("ASTRA_OK " .. nome)
    else
        falhou = falhou + 1
        print("ASTRA_FALHA " .. nome .. ": " .. (tostring(erro):gsub("[\r\n]+", " ")))
    end
end
local function igual(a, b, o)
    if a ~= b then error((o or "valor") .. ": esperava " .. tostring(b) .. " mas veio " .. tostring(a), 2) end
end
local function perto(a, b, tol, o)
    if type(a) ~= "number" or math.abs(a - b) > tol then error((o or "valor") .. ": esperava ~" .. tostring(b) .. " mas veio " .. tostring(a), 2) end
end
local function verdade(c, o)
    if not c then error(o or "esperava verdadeiro", 2) end
end
local Config = require("../src/Config")
local Rng = require("../src/Rng")
local Inventario = require("../src/Inventario")
local Combate = require("../src/Combate")
local Loja = require("../src/Loja")
local Missoes = require("../src/Missoes")
local Jogo = require("../src/Jogo")

-- previsor independente (Park-Miller) para conferir o consumo de sorteios
local function previsor(seed)
    local e = seed
    return {
        prox = function() e = (e * 48271) % 2147483647; return e end,
        entre = function(self, n) return 1 + (self.prox() - 1) % n end,
        estado = function() return e end,
    }
end
local function chk(s)
    local t = 0
    for i = 1, #s do t = (t + s:byte(i) * i) % 65521 end
    return t
end
local function erro(f) local ok = pcall(f); igual(ok, false, "devia dar erro") end

teste("Rng: sequencia deterministica e seed invalida", function()
    local r = Rng.new(1)
    igual(r:proximo(), 48271)
    igual(r:proximo(), 182605794)
    local esp = 1 + (r:proximo() * 0 + 1291394886 - 1) % 100
    igual(r.estado, 1291394886, "terceiro valor")
    igual(esp, 1 + 1291394885 % 100)
    local a, b = Rng.new(99), Rng.new(99)
    for _ = 1, 5 do igual(a:entre(10), b:entre(10)) end
    erro(function() Rng.new(0) end)
    erro(function() Rng.new(2147483647) end)
    erro(function() Rng.new(1.5) end)
end)
teste("Inventario: empilha, usa slots novos e devolve a sobra", function()
    local inv = Inventario.new(2)
    igual(inv:adicionar("pocao", 7), 0)
    igual(#inv.slots, 2)
    igual(inv:contar("pocao"), 7)
    igual(inv:adicionar("pocao", 5), 2, "sobra")
    igual(inv:contar("pocao"), 10)
    igual(inv:livres(), 0)
    igual(inv:adicionar("espada", 1), 1, "sem slot livre")
end)
teste("Inventario: item desconhecido e quantidade invalida sao erro", function()
    local inv = Inventario.new(3)
    erro(function() inv:adicionar("martelo", 1) end)
    erro(function() inv:adicionar("pocao", 0) end)
    erro(function() inv:adicionar("pocao", 1.5) end)
    erro(function() inv:remover("pocao", -1) end)
end)
teste("Inventario: remover e tudo ou nada e compacta slots", function()
    local inv = Inventario.new(3)
    inv:adicionar("pocao", 8)
    igual(inv:remover("pocao", 9), false)
    igual(inv:contar("pocao"), 8, "nada mudou")
    igual(inv:remover("pocao", 4), true)
    igual(inv:contar("pocao"), 4)
    igual(#inv.slots, 1, "slot vazio some")
    igual(inv:remover("gema", 1), false)
    igual(inv:livres(), 2)
end)
teste("Inventario: serializar (ordenado) e ler (ida e volta)", function()
    local inv = Inventario.new(6)
    inv:adicionar("pocao", 7)
    inv:adicionar("couro", 3)
    inv:adicionar("espada", 1)
    igual(inv:serializar(), "inv1;couro=3,espada=1,pocao=7")
    igual(Inventario.new(2):serializar(), "inv1;")
    local q = Inventario.ler("inv1;couro=3,espada=1,pocao=7", 6)
    igual(q:contar("pocao"), 7)
    igual(q:contar("couro"), 3)
    igual(q:serializar(), inv:serializar())
    verdade(Inventario.ler("inv1;", 3) ~= nil, "vazio e valido")
end)
teste("Inventario: ler recusa texto invalido com motivo", function()
    local _, m1 = Inventario.ler("inv2;pocao=1", 6); igual(m1, "versao")
    local _, m2 = Inventario.ler("inv1;martelo=1", 6); igual(m2, "item")
    local _, m3 = Inventario.ler("inv1;pocao", 6); igual(m3, "formato")
    local _, m4 = Inventario.ler("inv1;pocao=0", 6); igual(m4, "quantidade")
    local _, m5 = Inventario.ler("inv1;espada=3", 2); igual(m5, "capacidade")
    local _, m6 = Inventario.ler(nil, 6); igual(m6, "versao")
end)
teste("Combate: dano minimo 1, critico dobra e gasta exatamente 1 sorteio", function()
    local seed = 7
    local p, r = previsor(seed), Rng.new(seed)
    local esperaCrit = p:entre(100) <= 20
    local d, c = Combate.dano({ atk = 10 }, { def = 4 }, r)
    igual(c, esperaCrit, "critico")
    igual(d, esperaCrit and 12 or 6)
    igual(r.estado, p.estado(), "um sorteio so")
    -- acha uma seed com critico e outra sem para fixar os dois caminhos
    local comCrit, semCrit
    for s = 1, 200 do
        local x = previsor(s)
        if x:entre(100) <= 20 then comCrit = comCrit or s else semCrit = semCrit or s end
    end
    local d1, c1 = Combate.dano({ atk = 1 }, { def = 50 }, Rng.new(comCrit)); igual(c1, true); igual(d1, 2, "minimo 1, dobrado")
    local d2, c2 = Combate.dano({ atk = 1 }, { def = 50 }, Rng.new(semCrit)); igual(c2, false); igual(d2, 1)
end)
teste("Combate: sorteio exatamente 20 ainda e critico (limite)", function()
    local achada
    for s = 1, 400000 do
        if previsor(s):entre(100) == 20 then achada = s; break end
    end
    verdade(achada ~= nil, "seed de teste")
    local d, c = Combate.dano({ atk = 10 }, { def = 4 }, Rng.new(achada))
    igual(c, true, "20 <= 20 e critico")
    igual(d, 12)
    local outra
    for s = 1, 400000 do
        if previsor(s):entre(100) == 21 then outra = s; break end
    end
    local _, c2 = Combate.dano({ atk = 10 }, { def = 4 }, Rng.new(outra))
    igual(c2, false, "21 nao e critico")
end)
teste("Combate: aplicar nunca deixa vida negativa", function()
    local a = { hp = 5 }
    igual(Combate.aplicar(a, 3), false); igual(a.hp, 2)
    igual(Combate.aplicar(a, 50), true); igual(a.hp, 0)
end)
teste("Loja: comprar e tudo ou nada (ouro, espaco, inexistente)", function()
    local j = { ouro = 100, inv = Inventario.new(1) }
    igual(Loja.comprar(j, "martelo", 1), "inexistente")
    igual(Loja.comprar(j, "pocao", 6), "ouro", "6*20 > 100")
    igual(Loja.comprar(j, "pocao", 6 - 1), "ok")
    igual(j.ouro, 0)
    igual(j.inv:contar("pocao"), 5)
    j.ouro = 1000
    igual(Loja.comprar(j, "pocao", 1), "espaco", "slot cheio")
    igual(j.ouro, 1000, "nada cobrado")
    igual(j.inv:contar("pocao"), 5)
end)
teste("Loja: espaco considera pilhas parciais", function()
    local j = { ouro = 1000, inv = Inventario.new(1) }
    Loja.comprar(j, "pocao", 3)
    igual(Loja.comprar(j, "pocao", 2), "ok", "cabe nos 2 que faltam")
    igual(Loja.comprar(j, "pocao", 1), "espaco")
end)
teste("Loja: vender paga metade (arredonda para baixo no total)", function()
    local j = { ouro = 0, inv = Inventario.new(3) }
    j.inv:adicionar("couro", 3)
    igual(Loja.vender(j, "couro", 4), "faltam")
    igual(j.ouro, 0)
    igual(Loja.vender(j, "couro", 3), "ok")
    igual(j.ouro, 6, "floor(4*3/2)")
    igual(j.inv:contar("couro"), 0)
    igual(Loja.vender(j, "martelo", 1), "inexistente")
end)
teste("Missoes: completa uma unica vez e ignora eventos de outro alvo", function()
    local m = Missoes.new({ { id = "a", alvo = "goblin", quantidade = 2, ouro = 10 }, { id = "b", alvo = "orc", quantidade = 1, ouro = 5 } })
    igual(#m:evento("matar:goblin"), 0)
    local p, c = m:progresso("a"); igual(p, 1); igual(c, false)
    local n = m:evento("matar:goblin"); igual(#n, 1); igual(n[1], "a")
    igual(#m:evento("matar:goblin"), 0, "nao completa de novo")
    local p2, c2 = m:progresso("a"); igual(p2, 2, "progresso nao passa da meta"); igual(c2, true)
    igual(#m:evento("coletar:ouro"), 0)
    igual(m:progresso("b"), 0)
    igual(m:progresso("zzz"), nil)
end)
teste("Jogo: gerar cria ids em sequencia com os atributos do Config", function()
    local g = Jogo.new(1)
    igual(g:gerar("goblin"), "i1")
    igual(g:gerar("orc"), "i2")
    igual(g.inimigos.i2.hp, 80)
    igual(g.inimigos.i1.atk, 6)
    erro(function() g:gerar("dragao") end)
    igual(g.jogador.hp, 100); igual(g.jogador.inv.capacidade, 6)
end)
teste("Jogo: atacar sem matar gasta 2 sorteios e aplica o contra-ataque", function()
    local seed = 11
    local g, p = Jogo.new(seed), previsor(seed)
    local id = g:gerar("orc")
    local crit1, crit2 = p:entre(100) <= 20, p:entre(100) <= 20
    local r = g:atacar(id)
    igual(r.morto, false)
    igual(r.critico, crit1)
    igual(r.dano, crit1 and 12 or 6, "10-4")
    igual(r.contra, crit2 and 20 or 10, "12-2")
    igual(g.jogador.hp, 100 - r.contra)
    igual(g.inimigos[id].hp, 80 - r.dano)
    igual(g.rng.estado, p.estado())
end)
teste("Jogo: matar gasta 1 + um sorteio por item de loot, paga ouro e xp e remove o inimigo", function()
    local seed = 23
    local g, p = Jogo.new(seed), previsor(seed)
    local id = g:gerar("goblin")
    g.inimigos[id].hp = 1
    p:entre(100)
    local drops = {}
    if p:entre(100) <= 50 then drops[#drops + 1] = "couro" end
    if p:entre(100) <= 20 then drops[#drops + 1] = "pocao" end
    local r = g:atacar(id)
    igual(r.morto, true)
    igual(r.contra, nil, "morto nao contra-ataca")
    igual(g.rng.estado, p.estado(), "sorteios")
    igual(#r.drops, #drops)
    for i, d in ipairs(drops) do igual(r.drops[i], d); igual(g.jogador.inv:contar(d), 1) end
    igual(g.jogador.ouro, 5)
    igual(g.jogador.xp, 30)
    igual(g.inimigos[id], nil)
    local r2, m2 = g:atacar(id)
    igual(r2, nil); igual(m2, "inexistente")
end)
teste("Jogo: missao da cacada paga uma vez ao matar o 2o goblin", function()
    local g = Jogo.new(5)
    local total = 0
    for i = 1, 3 do
        local id = g:gerar("goblin")
        g.inimigos[id].hp = 1
        local r = g:atacar(id)
        igual(#r.missoes, i == 2 and 1 or 0, "missoes no abate " .. i)
        if i == 2 then igual(r.missoes[1], "cacada") end
    end
    igual(g.jogador.ouro, 3 * 5 + 30, "3 goblins + 30 da missao uma vez so")
    local p, c = g.missoes:progresso("cacada"); igual(p, 2); igual(c, true)
end)
teste("Jogo: inventario cheio perde o drop (perdidos) sem travar", function()
    local achada
    for s = 1, 500 do
        local p = previsor(s)
        p:entre(100)
        if p:entre(100) <= 50 then achada = s; break end
    end
    verdade(achada ~= nil, "seed de teste")
    local g = Jogo.new(achada)
    for _ = 1, 6 do g.jogador.inv:adicionar("espada", 1) end
    local id = g:gerar("goblin")
    g.inimigos[id].hp = 1
    local r = g:atacar(id)
    igual(r.morto, true)
    verdade(#r.perdidos >= 1, "couro devia ter sido perdido")
    igual(r.perdidos[1], "couro")
    igual(g.jogador.inv:contar("couro"), 0)
    igual(g.jogador.ouro, 5, "ouro vem mesmo assim")
end)
teste("Jogo: jogador morto nao ataca mais e nao gasta sorteio", function()
    local g = Jogo.new(3)
    local id = g:gerar("orc")
    g.jogador.hp = 1
    local r = g:atacar(id)
    igual(g.jogador.hp, 0, "morreu no contra-ataque")
    igual(g:vivo(), false)
    local antes = g.rng.estado
    local r2, m = g:atacar(id)
    igual(r2, nil); igual(m, "jogador_morto")
    igual(g.rng.estado, antes, "sem sorteio")
end)
teste("Jogo: mesma seed, mesma partida", function()
    local function jogar()
        local g, log = Jogo.new(2024), {}
        for i = 1, 6 do
            local id = g:gerar(i % 2 == 0 and "orc" or "goblin")
            for _ = 1, 40 do
                local r = g:atacar(id)
                if r == nil or r.morto then break end
            end
        end
        return g:salvar()
    end
    igual(jogar(), jogar())
end)
teste("Jogo: salvar e carregar (ida e volta) e formato do checksum", function()
    local g = Jogo.new(9)
    g.jogador.hp, g.jogador.ouro, g.jogador.xp = 37, 120, 60
    g.jogador.inv:adicionar("pocao", 3)
    g.jogador.inv:adicionar("gema", 2)
    g.missoes:evento("matar:goblin")
    local s = g:salvar()
    local corpo = "jogo1|37|120|60|inv1;gema=2,pocao=3|cacada=1"
    igual(s, corpo .. "|" .. chk(corpo))
    local h = Jogo.carregar(s, 9)
    igual(h.jogador.hp, 37); igual(h.jogador.ouro, 120); igual(h.jogador.xp, 60)
    igual(h.jogador.inv:contar("gema"), 2); igual(h.jogador.inv:contar("pocao"), 3)
    local p = h.missoes:progresso("cacada"); igual(p, 1)
    igual(h:salvar(), s)
end)
teste("Jogo: carregar recusa save adulterado ou invalido (com motivo)", function()
    local g = Jogo.new(9)
    local s = g:salvar()
    local _, m1 = Jogo.carregar(s:gsub("|100|", "|999|", 1), 9); igual(m1, "checksum")
    local _, m2 = Jogo.carregar("lixo", 9); igual(m2, "formato")
    local _, m3 = Jogo.carregar(nil, 9); igual(m3, "formato")
    local v2 = "jogo2|100|0|0|inv1;|cacada=0"
    local _, m4 = Jogo.carregar(v2 .. "|" .. chk(v2), 9); igual(m4, "versao")
    local ruim = "jogo1|100|0|0|inv1;martelo=1|cacada=0"
    local x, m5 = Jogo.carregar(ruim .. "|" .. chk(ruim), 9)
    igual(x, nil); verdade(m5:find("^inventario"), "motivo: " .. tostring(m5))
    local mal = "jogo1|100|0|inv1;|cacada=0"
    local _, m6 = Jogo.carregar(mal .. "|" .. chk(mal), 9); igual(m6, "formato")
end)
teste("Integracao: comprar, lutar, vender e salvar mantem tudo consistente", function()
    local g = Jogo.new(77)
    g.jogador.ouro = 100
    igual(Loja.comprar(g.jogador, "pocao", 2), "ok")
    local id = g:gerar("goblin")
    g.inimigos[id].hp = 1
    g:atacar(id)
    igual(Loja.vender(g.jogador, "pocao", 1), "ok")
    local s = g:salvar()
    local h = Jogo.carregar(s, 77)
    igual(h.jogador.ouro, g.jogador.ouro)
    igual(h.jogador.inv:serializar(), g.jogador.inv:serializar())
    igual(h.jogador.xp, 30)
end)

print(string.format("ASTRA_RESUMO ok=%d falha=%d ms=%d", passou, falhou, math.floor((os.clock() - t0) * 1000)))
if falhou > 0 then error("testes falharam: " .. falhou) end

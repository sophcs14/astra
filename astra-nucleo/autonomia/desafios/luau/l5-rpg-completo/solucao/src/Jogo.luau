local Config = require("./Config")
local Rng = require("./Rng")
local Inventario = require("./Inventario")
local Combate = require("./Combate")
local Missoes = require("./Missoes")

local Jogo = {}
Jogo.__index = Jogo

local MISSOES = { { id = "cacada", alvo = "goblin", quantidade = 2, ouro = 30 } }

local function novoJogador()
    local c = Config.jogador
    return { hp = c.hp, hpMax = c.hp, atk = c.atk, def = c.def, ouro = 0, xp = 0, inv = Inventario.new(c.slots) }
end

function Jogo.new(seed)
    return setmetatable({
        rng = Rng.new(seed),
        jogador = novoJogador(),
        inimigos = {},
        proximoId = 1,
        missoes = Missoes.new(MISSOES),
    }, Jogo)
end

-- cria um inimigo de Config.inimigos; devolve o id ("i1", "i2", ...)
function Jogo:gerar(tipo)
    local c = Config.inimigos[tipo]
    if c == nil then error("inimigo desconhecido: " .. tostring(tipo)) end
    local id = "i" .. self.proximoId
    self.proximoId = self.proximoId + 1
    self.inimigos[id] = { tipo = tipo, hp = c.hp, hpMax = c.hp, atk = c.atk, def = c.def }
    return id
end

function Jogo:vivo()
    return self.jogador.hp > 0
end

-- Ordem dos sorteios: 1) dano do jogador; 2) se o inimigo sobreviveu, o contra-ataque; se morreu, um sorteio por item de loot (na ordem de Config).
function Jogo:atacar(id)
    local inimigo = self.inimigos[id]
    if inimigo == nil then return nil, "inexistente" end
    if not self:vivo() then return nil, "jogador_morto" end
    local j = self.jogador
    local dano, critico = Combate.dano(j, inimigo, self.rng)
    local morto = Combate.aplicar(inimigo, dano)
    local r = { dano = dano, critico = critico, morto = morto, drops = {}, perdidos = {}, missoes = {} }
    if not morto then
        r.contra = Combate.dano(inimigo, j, self.rng)
        Combate.aplicar(j, r.contra)
        return r
    end
    local cfg = Config.inimigos[inimigo.tipo]
    for _, l in ipairs(cfg.loot) do
        if self.rng:entre(100) <= l.chance then
            if j.inv:adicionar(l.item, 1) == 0 then
                r.drops[#r.drops + 1] = l.item
            else
                r.perdidos[#r.perdidos + 1] = l.item
            end
        end
    end
    j.ouro = j.ouro + cfg.ouro
    j.xp = j.xp + cfg.hp
    self.inimigos[id] = nil
    for _, mid in ipairs(self.missoes:evento("matar:" .. inimigo.tipo)) do
        j.ouro = j.ouro + self.missoes.defs[mid].ouro
        r.missoes[#r.missoes + 1] = mid
    end
    return r
end

local function checksum(s)
    local t = 0
    for i = 1, #s do t = (t + s:byte(i) * i) % 65521 end
    return t
end

-- "jogo1|hp|ouro|xp|<inventario>|cacada=N|checksum"
function Jogo:salvar()
    local j = self.jogador
    local corpo = table.concat({ "jogo1", j.hp, j.ouro, j.xp, j.inv:serializar(), "cacada=" .. self.missoes:progresso("cacada") }, "|")
    return corpo .. "|" .. checksum(corpo)
end

function Jogo.carregar(texto, seed)
    if type(texto) ~= "string" then return nil, "formato" end
    local corpo, chk = texto:match("^(.*)|(%d+)$")
    if corpo == nil then return nil, "formato" end
    if corpo:sub(1, 6) ~= "jogo1|" then return nil, "versao" end
    if checksum(corpo) ~= tonumber(chk) then return nil, "checksum" end
    local hp, ouro, xp, inv, cac = corpo:match("^jogo1|(%d+)|(%d+)|(%d+)|([^|]*)|cacada=(%d+)$")
    if hp == nil then return nil, "formato" end
    local g = Jogo.new(seed)
    local i, motivo = Inventario.ler(inv, Config.jogador.slots)
    if i == nil then return nil, "inventario: " .. motivo end
    g.jogador.hp, g.jogador.ouro, g.jogador.xp, g.jogador.inv = tonumber(hp), tonumber(ouro), tonumber(xp), i
    g.missoes.prog.cacada = tonumber(cac)
    return g
end

return Jogo

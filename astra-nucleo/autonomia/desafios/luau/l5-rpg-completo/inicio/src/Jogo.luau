local Config = require("./Config")
local Rng = require("./Rng")
local Inventario = require("./Inventario")
local Combate = require("./Combate")
local Missoes = require("./Missoes")

local Jogo = {}
Jogo.__index = Jogo

function Jogo.new(seed)
    local c = Config.jogador
    return setmetatable({
        rng = Rng.new(seed),
        jogador = { hp = c.hp, hpMax = c.hp, atk = c.atk, def = c.def, ouro = 0, xp = 0, inv = Inventario.new(c.slots) },
        inimigos = {},
        proximoId = 1,
    }, Jogo)
end

-- TODO: gerar(tipo), vivo(), atacar(id), salvar(), Jogo.carregar(texto, seed) e a missao "cacada" (self.missoes)
return Jogo

local Progressao = require("./Progressao")

local Servidor = {}
Servidor.__index = Servidor

Servidor.PASSO_MAX = 0.5
Servidor.LIMITE_VIOLACOES = 5

function Servidor.new(moedas)
    local m = {}
    for _, c in ipairs(moedas or {}) do m[c.id] = { x = c.x, y = c.y } end
    return setmetatable({ moedas = m, jogadores = {} }, Servidor)
end

function Servidor:entrar(id)
    if self.jogadores[id] == nil then
        self.jogadores[id] = { x = 0, y = 0, pontos = 0, prog = Progressao.new(), ultimo = 0, violacoes = 0, expulso = false, fila = {} }
    end
end

function Servidor:expulso(id)
    local j = self.jogadores[id]
    return j ~= nil and j.expulso
end

-- BUG: aceita qualquer passo, nao confere seq nem expulsao
function Servidor:mover(id, seq, dx, dy)
    local j = self.jogadores[id]
    if j == nil then return false end
    j.x = j.x + dx
    j.y = j.y + dy
    return true
end

-- TODO: coletar(id, seq, moedaId), eventos(id), snapshot(id)

return Servidor

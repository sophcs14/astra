local Progressao = require("./Progressao")

local Servidor = {}
Servidor.__index = Servidor

Servidor.PASSO_MAX = 0.5
Servidor.LIMITE_VIOLACOES = 5

function Servidor.new(moedas)
    local m = {}
    for _, c in ipairs(moedas or {}) do m[c.id] = { x = c.x, y = c.y } end
    return setmetatable({ moedas = m, coletadas = {}, jogadores = {} }, Servidor)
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

-- valida o numero de sequencia comum a todos os comandos; devolve o jogador ou nil (ignorado)
local function aceitar(self, id, seq)
    local j = self.jogadores[id]
    if j == nil or j.expulso or seq <= j.ultimo then return nil end
    j.ultimo = seq
    return j
end

local function violacao(j)
    j.violacoes = j.violacoes + 1
    if j.violacoes >= Servidor.LIMITE_VIOLACOES then j.expulso = true end
end

function Servidor:mover(id, seq, dx, dy)
    local j = aceitar(self, id, seq)
    if j == nil then return false end
    if math.sqrt(dx * dx + dy * dy) > Servidor.PASSO_MAX + 1e-9 then
        violacao(j)
        return false
    end
    j.x = j.x + dx
    j.y = j.y + dy
    return true
end

function Servidor:coletar(id, seq, moedaId)
    local j = aceitar(self, id, seq)
    if j == nil then return "ignorado" end
    local m = self.moedas[moedaId]
    if m == nil then
        if self.coletadas[moedaId] then return "ja_coletada" end
        return "inexistente"
    end
    if math.sqrt((m.x - j.x) ^ 2 + (m.y - j.y) ^ 2) > 1.0 then return "longe" end
    self.moedas[moedaId] = nil
    self.coletadas[moedaId] = true
    j.pontos = j.pontos + 1
    for _, n in ipairs(j.prog:ganhar(10)) do j.fila[#j.fila + 1] = "nivel:" .. n end
    return "ok"
end

function Servidor:eventos(id)
    local j = self.jogadores[id]
    if j == nil then return {} end
    local f = j.fila
    j.fila = {}
    return f
end

function Servidor:snapshot(id)
    local j = self.jogadores[id]
    if j == nil then return nil end
    return { x = j.x, y = j.y, pontos = j.pontos, nivel = j.prog:nivel(), ultimoSeq = j.ultimo }
end

return Servidor

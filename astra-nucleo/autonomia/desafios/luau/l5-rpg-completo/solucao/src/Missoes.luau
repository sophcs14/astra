local Missoes = {}
Missoes.__index = Missoes

-- lista: { {id=, alvo="goblin", quantidade=2, ouro=30}, ... }
function Missoes.new(lista)
    local m = { defs = {}, ordem = {}, prog = {} }
    for _, d in ipairs(lista) do
        m.defs[d.id] = d
        m.ordem[#m.ordem + 1] = d.id
        m.prog[d.id] = 0
    end
    return setmetatable(m, Missoes)
end

-- progresso, completa
function Missoes:progresso(id)
    local d = self.defs[id]
    if d == nil then return nil end
    return self.prog[id], self.prog[id] >= d.quantidade
end

-- Registra "matar:<tipo>". Devolve a lista de missoes que COMPLETARAM agora (cada uma so uma vez).
function Missoes:evento(tipo)
    local novas = {}
    for _, id in ipairs(self.ordem) do
        local d = self.defs[id]
        if self.prog[id] < d.quantidade and tipo == "matar:" .. d.alvo then
            self.prog[id] = self.prog[id] + 1
            if self.prog[id] >= d.quantidade then novas[#novas + 1] = id end
        end
    end
    return novas
end

return Missoes

local Inventario = {}
Inventario.__index = Inventario

local MAX_PILHA = 64

function Inventario.new(espacos)
    return setmetatable({ espacos = espacos or 9, itens = {} }, Inventario)
end

function Inventario:contar(nome)
    local total = 0
    for _, p in ipairs(self.itens) do
        if p.nome == nome then total = total + p.qtd end
    end
    return total
end

function Inventario:adicionar(nome, qtd)
    for _, p in ipairs(self.itens) do
        if qtd == 0 then break end
        if p.nome == nome and p.qtd < MAX_PILHA then
            local cabe = math.min(MAX_PILHA - p.qtd, qtd)
            p.qtd = p.qtd + cabe
            qtd = qtd - cabe
        end
    end
    while qtd > 0 and #self.itens < self.espacos do
        local n = math.min(MAX_PILHA, qtd)
        table.insert(self.itens, { nome = nome, qtd = n })
        qtd = qtd - n
    end
    return qtd
end

function Inventario:remover(nome, qtd)
    if qtd <= 0 or self:contar(nome) < qtd then return false end
    for i = #self.itens, 1, -1 do
        local p = self.itens[i]
        if p.nome == nome then
            local tira = math.min(p.qtd, qtd)
            p.qtd = p.qtd - tira
            qtd = qtd - tira
            if p.qtd == 0 then table.remove(self.itens, i) end
            if qtd == 0 then break end
        end
    end
    return true
end

return Inventario

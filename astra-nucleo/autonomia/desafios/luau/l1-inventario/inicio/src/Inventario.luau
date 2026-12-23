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
        if p.nome == nome then
            p.qtd = math.min(MAX_PILHA, p.qtd + qtd)
            return 0
        end
    end
    if #self.itens < self.espacos then
        table.insert(self.itens, { nome = nome, qtd = math.min(qtd, MAX_PILHA) })
        return 0
    end
    return qtd
end

function Inventario:remover(nome, qtd)
    for _, p in ipairs(self.itens) do
        if p.nome == nome then
            p.qtd = p.qtd - math.min(p.qtd, qtd)
            return true
        end
    end
    return true
end

return Inventario

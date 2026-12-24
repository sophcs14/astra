local Config = require("./Config")

local Inventario = {}
Inventario.__index = Inventario

function Inventario.new(capacidade)
    return setmetatable({ capacidade = capacidade, slots = {} }, Inventario)
end

function Inventario:livres()
    return self.capacidade - #self.slots
end

function Inventario:contar(id)
    local n = 0
    for _, s in ipairs(self.slots) do
        if s.id == id then n = n + s.qtd end
    end
    return n
end

-- BUG: nao empilha, nao valida item/quantidade e nao devolve a sobra
function Inventario:adicionar(id, qtd)
    self.slots[#self.slots + 1] = { id = id, qtd = qtd }
    return 0
end

-- TODO: cabe(id), remover(id, qtd), serializar(), Inventario.ler(texto, capacidade)
return Inventario

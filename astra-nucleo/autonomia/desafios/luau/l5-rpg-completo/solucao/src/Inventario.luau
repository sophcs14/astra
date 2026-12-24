local Config = require("./Config")

local Inventario = {}
Inventario.__index = Inventario

function Inventario.new(capacidade)
    return setmetatable({ capacidade = capacidade, slots = {} }, Inventario)
end

local function checa(id, qtd)
    if Config.itens[id] == nil then error("item desconhecido: " .. tostring(id)) end
    if type(qtd) ~= "number" or qtd < 1 or qtd ~= math.floor(qtd) then error("quantidade invalida: " .. tostring(qtd)) end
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

-- quanto de `id` ainda cabe (sem alterar nada)
function Inventario:cabe(id)
    local pilha = Config.itens[id].pilha
    local espaco = self:livres() * pilha
    for _, s in ipairs(self.slots) do
        if s.id == id then espaco = espaco + (pilha - s.qtd) end
    end
    return espaco
end

-- devolve a sobra (o que nao coube)
function Inventario:adicionar(id, qtd)
    checa(id, qtd)
    local pilha = Config.itens[id].pilha
    for _, s in ipairs(self.slots) do
        if qtd == 0 then break end
        if s.id == id and s.qtd < pilha then
            local x = math.min(pilha - s.qtd, qtd)
            s.qtd = s.qtd + x
            qtd = qtd - x
        end
    end
    while qtd > 0 and #self.slots < self.capacidade do
        local x = math.min(pilha, qtd)
        self.slots[#self.slots + 1] = { id = id, qtd = x }
        qtd = qtd - x
    end
    return qtd
end

-- true se removeu; false (sem mudar nada) se nao ha o bastante
function Inventario:remover(id, qtd)
    checa(id, qtd)
    if self:contar(id) < qtd then return false end
    for i = #self.slots, 1, -1 do
        local s = self.slots[i]
        if qtd == 0 then break end
        if s.id == id then
            local x = math.min(s.qtd, qtd)
            s.qtd = s.qtd - x
            qtd = qtd - x
            if s.qtd == 0 then table.remove(self.slots, i) end
        end
    end
    return true
end

function Inventario:serializar()
    local contagem, ids = {}, {}
    for _, s in ipairs(self.slots) do
        if contagem[s.id] == nil then ids[#ids + 1] = s.id; contagem[s.id] = 0 end
        contagem[s.id] = contagem[s.id] + s.qtd
    end
    table.sort(ids)
    local partes = {}
    for _, id in ipairs(ids) do partes[#partes + 1] = id .. "=" .. contagem[id] end
    return "inv1;" .. table.concat(partes, ",")
end

function Inventario.ler(texto, capacidade)
    if type(texto) ~= "string" or texto:sub(1, 5) ~= "inv1;" then return nil, "versao" end
    local inv = Inventario.new(capacidade)
    local corpo = texto:sub(6)
    if corpo == "" then return inv end
    for par in corpo:gmatch("[^,]+") do
        local id, q = par:match("^(%a+)=(%d+)$")
        if id == nil then return nil, "formato" end
        q = tonumber(q)
        if Config.itens[id] == nil then return nil, "item" end
        if q < 1 then return nil, "quantidade" end
        if inv:adicionar(id, q) > 0 then return nil, "capacidade" end
    end
    return inv
end

return Inventario

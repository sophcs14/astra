local Aldeao = {}
Aldeao.__index = Aldeao

local PRECISA = 5
local RECOMPENSA = 3
local XP = 50

function Aldeao.new(inventario)
    return setmetatable({ inv = inventario, _estado = "nova" }, Aldeao)
end

function Aldeao:estado()
    return self._estado
end

function Aldeao:falar()
    if self._estado == "nova" then
        return { fala = "Preciso de " .. PRECISA .. " madeiras para consertar o telhado.", opcoes = { "Aceitar", "Recusar" } }
    elseif self._estado == "ativa" then
        local n = self.inv:contar("madeira")
        local opcoes = { "Voltar" }
        if n >= PRECISA then opcoes = { "Entregar", "Voltar" } end
        return { fala = "Ainda preciso de madeira: voce tem " .. n .. "/" .. PRECISA .. ".", opcoes = opcoes }
    end
    return { fala = "Obrigado, o telhado esta novo!", opcoes = {} }
end

function Aldeao:escolher(i)
    local f = self:falar()
    local op = f.opcoes[i]
    if op == nil then return "invalido" end
    if op == "Aceitar" then
        self._estado = "ativa"
        return "aceita"
    elseif op == "Recusar" then
        return "recusada"
    elseif op == "Voltar" then
        return "voltou"
    end
    -- Entregar: tudo ou nada
    self.inv:remover("madeira", PRECISA)
    local resto = self.inv:adicionar("esmeralda", RECOMPENSA)
    if resto > 0 then
        self.inv:remover("esmeralda", RECOMPENSA - resto)
        self.inv:adicionar("madeira", PRECISA)
        return "sem_espaco"
    end
    self._estado = "concluida"
    return "entregue", XP
end

return Aldeao

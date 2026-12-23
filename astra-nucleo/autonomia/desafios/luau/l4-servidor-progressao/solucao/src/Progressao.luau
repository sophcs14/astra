local Progressao = {}
Progressao.__index = Progressao

Progressao.NIVEL_MAX = 20

function Progressao.xpParaNivel(n)
    return 50 * n * (n - 1)
end

function Progressao.new()
    return setmetatable({ _xp = 0 }, Progressao)
end

function Progressao:xp()
    return self._xp
end

function Progressao:nivel()
    local n = 1
    while n < Progressao.NIVEL_MAX and self._xp >= Progressao.xpParaNivel(n + 1) do
        n = n + 1
    end
    return n
end

function Progressao:ganhar(xp)
    if type(xp) ~= "number" or xp < 0 then error("xp invalido") end
    local antes = self:nivel()
    self._xp = self._xp + xp
    local novos = {}
    for n = antes + 1, self:nivel() do novos[#novos + 1] = n end
    return novos
end

function Progressao:serializar()
    return "v1;" .. self._xp
end

function Progressao.ler(texto)
    if type(texto) ~= "string" then return nil, "texto invalido" end
    local versao, xp = texto:match("^(v%d+);(.*)$")
    if versao ~= "v1" then return nil, "versao desconhecida" end
    if not xp:match("^%d+$") then return nil, "xp nao numerico" end
    local n = tonumber(xp)
    if n > 10000000 then return nil, "xp acima do limite" end
    local p = Progressao.new()
    p._xp = n
    return p
end

return Progressao

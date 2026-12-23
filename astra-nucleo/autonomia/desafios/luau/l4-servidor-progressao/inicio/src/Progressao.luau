local Progressao = {}
Progressao.__index = Progressao

Progressao.NIVEL_MAX = 20

function Progressao.xpParaNivel(n)
    return 100 * n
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
    self._xp = self._xp + xp
end

return Progressao

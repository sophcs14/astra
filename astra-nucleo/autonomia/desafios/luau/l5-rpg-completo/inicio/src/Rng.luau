-- Gerador deterministico (Park-Miller): proximo = (estado * 48271) % 2147483647.
local Rng = {}
Rng.__index = Rng

function Rng.new(seed)
    if type(seed) ~= "number" or seed ~= math.floor(seed) or seed < 1 or seed > 2147483646 then
        error("seed invalida: " .. tostring(seed))
    end
    return setmetatable({ estado = seed }, Rng)
end

function Rng:proximo()
    self.estado = (self.estado * 48271) % 2147483647
    return self.estado
end

-- inteiro de 1 a n
function Rng:entre(n)
    return 1 + (self:proximo() - 1) % n
end

return Rng

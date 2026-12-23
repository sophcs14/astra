local Grade = require("./Grade")

local Inimigo = {}
Inimigo.__index = Inimigo

function Inimigo.new(x, y, cfg)
    cfg = cfg or {}
    return setmetatable({
        x = x, y = y, estado = "patrulha",
        visao = cfg.visao or 4, alcance = cfg.alcance or 1, paciencia = cfg.paciencia or 2,
        patrulha = cfg.patrulha or {}, idx = 1, ultimoVisto = nil, espera = 0,
    }, Inimigo)
end

-- TODO: tick(grade, alvo)
function Inimigo:tick(grade, alvo)
    return self.estado
end

return Inimigo

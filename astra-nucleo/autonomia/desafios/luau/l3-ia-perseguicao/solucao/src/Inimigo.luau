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

local function passo(self, grade, x, y)
    local c = Grade.caminho(grade, self.x, self.y, x, y)
    if c and #c > 0 then
        self.x, self.y = c[1].x, c[1].y
    end
end

function Inimigo:tick(grade, alvo)
    local d = math.abs(alvo.x - self.x) + math.abs(alvo.y - self.y)
    local c = nil
    if d <= self.visao then
        c = Grade.caminho(grade, self.x, self.y, alvo.x, alvo.y)
        if c and #c > self.visao * 2 then c = nil end
    end
    if d <= self.alcance then
        self.estado = "atacar"
        self.ultimoVisto = { x = alvo.x, y = alvo.y }
        self.espera = self.paciencia
    elseif c then
        self.estado = "perseguir"
        self.ultimoVisto = { x = alvo.x, y = alvo.y }
        self.espera = self.paciencia
        if #c > 0 then self.x, self.y = c[1].x, c[1].y end
    elseif self.ultimoVisto and self.espera > 0 and not (self.ultimoVisto.x == self.x and self.ultimoVisto.y == self.y) then
        self.estado = "perseguir"
        self.espera = self.espera - 1
        passo(self, grade, self.ultimoVisto.x, self.ultimoVisto.y)
        if self.x == self.ultimoVisto.x and self.y == self.ultimoVisto.y then self.ultimoVisto = nil end
    else
        self.ultimoVisto = nil
        self.estado = "patrulha"
        local p = self.patrulha
        if #p > 0 then
            local wp = p[self.idx]
            if self.x == wp.x and self.y == wp.y then
                self.idx = self.idx % #p + 1
                wp = p[self.idx]
            end
            passo(self, grade, wp.x, wp.y)
        end
    end
    return self.estado
end

return Inimigo

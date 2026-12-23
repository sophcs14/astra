-- Testes de comportamento (protocolo ASTRA). A IA NAO tem acesso a este arquivo: o portao usa o do desafio original.
local passou, falhou, t0 = 0, 0, os.clock()
local function teste(nome, f)
    local ok, erro = pcall(f)
    if ok then
        passou = passou + 1
        print("ASTRA_OK " .. nome)
    else
        falhou = falhou + 1
        print("ASTRA_FALHA " .. nome .. ": " .. (tostring(erro):gsub("[\r\n]+", " ")))
    end
end
local function igual(a, b, o)
    if a ~= b then error((o or "valor") .. ": esperava " .. tostring(b) .. " mas veio " .. tostring(a), 2) end
end
local function perto(a, b, tol, o)
    if type(a) ~= "number" or math.abs(a - b) > tol then error((o or "valor") .. ": esperava ~" .. tostring(b) .. " mas veio " .. tostring(a), 2) end
end
local function verdade(c, o)
    if not c then error(o or "esperava verdadeiro", 2) end
end
local Grade = require("../src/Grade")
local Inimigo = require("../src/Inimigo")

local ABERTA = {
    "..........",
    "..........",
    "..........",
    "..........",
    "..........",
}
local MURO = {
    "..#.......",
    "..#.......",
    "..#.......",
    "..#.......",
    "..........",
}
local function livreEm(grade, x, y)
    local l = grade[y]
    return l ~= nil and x >= 1 and x <= #l and l:sub(x, x) ~= "#"
end
teste("caminho reto numa grade aberta", function()
    local c = Grade.caminho(ABERTA, 1, 1, 4, 1)
    igual(#c, 3, "passos")
    igual(c[1].x, 2)
    igual(c[3].x, 4)
    igual(c[3].y, 1)
end)
teste("sem diagonais: distancia de Manhattan", function()
    local c = Grade.caminho(ABERTA, 1, 1, 4, 3)
    igual(#c, 5)
end)
teste("contorna o muro pelo caminho mais curto", function()
    local c = Grade.caminho(MURO, 1, 1, 5, 1)
    igual(#c, 12, "ida pelo vao de baixo")
    for _, p in ipairs(c) do verdade(livreEm(MURO, p.x, p.y), "passou pela parede em " .. p.x .. "," .. p.y) end
end)
teste("partida igual ao destino e caminho vazio", function()
    local c = Grade.caminho(ABERTA, 3, 3, 3, 3)
    verdade(c ~= nil and #c == 0, "devia ser {}")
end)
teste("sem caminho ou ponto invalido devolve nil", function()
    local FECHADA = { ".#.", ".#.", ".#." }
    igual(Grade.caminho(FECHADA, 1, 1, 3, 1), nil)
    igual(Grade.caminho(ABERTA, 1, 1, 99, 1), nil)
    igual(Grade.caminho(MURO, 3, 1, 1, 1), nil, "partida na parede")
end)
teste("patrulha: vai e volta entre dois waypoints", function()
    local e = Inimigo.new(1, 1, { patrulha = { { x = 3, y = 1 }, { x = 1, y = 1 } } })
    local longe = { x = 10, y = 5 }
    local rota = {}
    for _ = 1, 6 do
        igual(e:tick(ABERTA, longe), "patrulha")
        rota[#rota + 1] = e.x
    end
    igual(table.concat(rota, ","), "2,3,2,1,2,3")
end)
teste("persegue quando o alvo esta na visao", function()
    local e = Inimigo.new(1, 1, { visao = 4, patrulha = { { x = 1, y = 1 } } })
    igual(e:tick(ABERTA, { x = 4, y = 1 }), "perseguir")
    igual(e.x, 2)
    igual(e:tick(ABERTA, { x = 4, y = 1 }), "perseguir")
    igual(e.x, 3)
end)
teste("ataca quando esta ao alcance e nao anda", function()
    local e = Inimigo.new(3, 1, { alcance = 1 })
    igual(e:tick(ABERTA, { x = 4, y = 1 }), "atacar")
    igual(e.x, 3)
    igual(e.y, 1)
end)
teste("o muro esconde o alvo quando o rodeio passa do dobro da visao", function()
    local e = Inimigo.new(1, 1, { visao = 4, patrulha = { { x = 1, y = 1 } } })
    igual(e:tick(MURO, { x = 4, y = 1 }), "patrulha", "alvo de outro lado do muro, 3 casas em linha reta mas 12 passos de rodeio")
end)
teste("paciencia: segue ate o ultimo ponto visto e depois volta a patrulhar", function()
    local e = Inimigo.new(1, 1, { visao = 3, paciencia = 2, patrulha = { { x = 1, y = 1 } } })
    igual(e:tick(ABERTA, { x = 3, y = 1 }), "perseguir")
    igual(e.x, 2)
    local escondido = { x = 10, y = 5 }
    igual(e:tick(ABERTA, escondido), "perseguir", "1o tick sem ver: continua ate onde viu")
    igual(e.x, 3)
    igual(e:tick(ABERTA, escondido), "patrulha", "chegou onde o viu: esquece")
end)
teste("nunca entra em parede em 60 ticks", function()
    local e = Inimigo.new(1, 1, { visao = 6, patrulha = { { x = 5, y = 1 }, { x = 1, y = 4 } } })
    for t = 1, 60 do
        e:tick(MURO, { x = 1 + (t * 3) % 10, y = 1 + t % 5 })
        verdade(livreEm(MURO, e.x, e.y), "em parede no tick " .. t .. ": " .. e.x .. "," .. e.y)
    end
end)

print(string.format("ASTRA_RESUMO ok=%d falha=%d ms=%d", passou, falhou, math.floor((os.clock() - t0) * 1000)))
if falhou > 0 then error("testes falharam: " .. falhou) end

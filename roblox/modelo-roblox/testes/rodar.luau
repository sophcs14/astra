-- Testes automáticos (rodam fora do Studio com o luau.exe). A Astra roda estes testes em "Verificar"
-- e usa os erros para se corrigir. Para um teste novo: teste("nome", function() ... end)
local Mapa = require("../src/compartilhado/Mapa")
local Regras = require("../src/compartilhado/Regras")

local passou, falhou = 0, 0
local function teste(nome: string, f: () -> ())
	local ok, erro = pcall(f)
	if ok then
		passou += 1
	else
		falhou += 1
		print("FALHOU " .. nome .. ": " .. tostring(erro))
	end
end
local function igual(a: any, b: any, o: string?)
	if a ~= b then
		error((o or "valor") .. ": esperado " .. tostring(b) .. ", veio " .. tostring(a), 2)
	end
end

teste("mapa padrão é válido", function()
	local p = Mapa.gerar()
	local problemas = Mapa.validar(p)
	igual(#problemas, 0, table.concat(problemas, "; "))
end)

teste("mesma semente gera o mesmo mapa", function()
	local a, b = Mapa.gerar(), Mapa.gerar()
	igual(#a, #b, "peças")
	for i = 1, #a do
		igual(a[i].posicao[1], b[i].posicao[1], a[i].nome)
		igual(a[i].posicao[3], b[i].posicao[3], a[i].nome)
	end
end)

teste("outras configurações também valem", function()
	for semente = 1, 20 do
		local c = table.clone(Mapa.Config)
		c.semente = semente
		c.equipes = { "Azul", "Vermelho", "Verde", "Amarelo" }
		local problemas = Mapa.validar(Mapa.gerar(c), c)
		igual(#problemas, 0, "semente " .. semente .. ": " .. table.concat(problemas, "; "))
	end
end)

teste("equipes ficam equilibradas", function()
	local p = Regras.novaPartida({ "Azul", "Vermelho" })
	for id = 1, 5 do
		Regras.entrar(p, id, "J" .. id)
	end
	local n = { Azul = 0, Vermelho = 0 }
	for _, j in p.jogadores do
		n[j.equipe] += 1
	end
	assert(math.abs(n.Azul - n.Vermelho) <= 1, "desequilibrado")
	igual(Regras.entrar(p, 1, "J1"), p.jogadores[1].equipe, "entrar de novo mantém a equipe")
end)

teste("moeda só conta uma vez e só para quem está na partida", function()
	local p = Regras.novaPartida({ "Azul", "Vermelho" })
	Regras.entrar(p, 1, "Ana")
	Regras.entrar(p, 2, "Bia")
	igual((Regras.coletar(p, 1, "Moeda1")), true, "primeira")
	igual((Regras.coletar(p, 2, "Moeda1")), false, "repetida")
	igual((Regras.coletar(p, 99, "Moeda2")), false, "intruso")
	igual(p.pontos.Azul, 1, "pontos Azul")
	igual(p.pontos.Vermelho, 0, "pontos Vermelho")
end)

teste("três jogadores: rodada termina na meta e recomeça", function()
	local p = Regras.novaPartida({ "Azul", "Vermelho" })
	for id = 1, 3 do
		Regras.entrar(p, id, "J" .. id)
	end
	local eq = p.jogadores[1].equipe
	for i = 1, Regras.META do
		Regras.coletar(p, 1, "M" .. i)
	end
	igual(p.vencedor, eq, "vencedor")
	igual((Regras.coletar(p, 2, "Mx")), false, "depois do fim")
	assert(string.find(Regras.textoPlacar(p), "venceu"), "placar mostra o vencedor")
	Regras.recomecar(p)
	igual(p.vencedor, nil, "recomeçou")
	igual(p.pontos[eq], 0, "zerou")
	igual((Regras.coletar(p, 2, "M1")), true, "moeda volta a valer")
end)

teste("jogador que sai deixa de pontuar", function()
	local p = Regras.novaPartida({ "Azul" })
	Regras.entrar(p, 7, "Caio")
	Regras.sair(p, 7)
	igual((Regras.coletar(p, 7, "M1")), false, "saiu")
end)

print(("Testes: %d passaram, %d falharam"):format(passou, falhou))
if falhou > 0 then
	error("há testes falhando", 0)
end

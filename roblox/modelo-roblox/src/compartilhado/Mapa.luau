--!strict
-- Mapa do jogo: descreve as peças a partir da Config. Não usa a API do Roblox,
-- por isso roda e é testado fora do Studio (testes/rodar.luau). O servidor transforma cada peça em Part.
local Mapa = {}

export type Peca = {
	nome: string,
	tipo: string, -- "chao" | "parede" | "plataforma" | "nascer" | "moeda"
	tamanho: { number },
	posicao: { number },
	cor: { number },
	material: string,
	equipe: string?,
}

export type Config = {
	semente: number,
	tamanhoChao: number,
	plataformas: number,
	moedas: number,
	alturaMaxima: number,
	equipes: { string },
}

-- Mude aqui para criar outro mapa (ou peça à Astra: "mapa maior, com 20 plataformas").
Mapa.Config = {
	semente = 7,
	tamanhoChao = 200,
	plataformas = 12,
	moedas = 20,
	alturaMaxima = 24,
	equipes = { "Azul", "Vermelho" },
} :: Config

Mapa.CoresEquipe = {
	Azul = { 40, 110, 230 },
	Vermelho = { 220, 50, 50 },
	Verde = { 40, 170, 80 },
	Amarelo = { 240, 200, 40 },
} :: { [string]: { number } }

-- Gerador simples e repetível: a mesma semente sempre gera o mesmo mapa.
local function sorteador(semente: number)
	local s = semente % 2147483647
	if s <= 0 then
		s += 2147483646
	end
	return function(a: number, b: number): number
		s = (s * 16807) % 2147483647
		return a + (s % (b - a + 1))
	end
end

local function sobrepoe(a: Peca, b: Peca, folga: number): boolean
	for i = 1, 3 do
		if math.abs(a.posicao[i] - b.posicao[i]) >= (a.tamanho[i] + b.tamanho[i]) / 2 + folga then
			return false
		end
	end
	return true
end

function Mapa.gerar(config: Config?): { Peca }
	local c: Config = config or Mapa.Config
	local r = sorteador(c.semente)
	local metade = c.tamanhoChao / 2
	local pecas: { Peca } = {}

	table.insert(pecas, { nome = "Chao", tipo = "chao", tamanho = { c.tamanhoChao, 2, c.tamanhoChao }, posicao = { 0, -1, 0 }, cor = { 90, 160, 80 }, material = "Grass" })
	for i, d in { { 0, metade }, { 0, -metade }, { metade, 0 }, { -metade, 0 } } do
		local largoX = d[1] == 0
		table.insert(pecas, {
			nome = "Parede" .. i,
			tipo = "parede",
			tamanho = largoX and { c.tamanhoChao, 20, 2 } or { 2, 20, c.tamanhoChao },
			posicao = { d[1], 10, d[2] },
			cor = { 120, 120, 130 },
			material = "Concrete",
		})
	end

	-- Um ponto de nascer por equipe, em volta do centro.
	local nascer: { Peca } = {}
	for i, equipe in c.equipes do
		local ang = 2 * math.pi * (i - 1) / #c.equipes
		local raio = metade - 15
		local p: Peca = {
			nome = "Nascer" .. equipe,
			tipo = "nascer",
			tamanho = { 8, 1, 8 },
			posicao = { math.floor(math.cos(ang) * raio + 0.5), 0.5, math.floor(math.sin(ang) * raio + 0.5) },
			cor = Mapa.CoresEquipe[equipe] or { 200, 200, 200 },
			material = "SmoothPlastic",
			equipe = equipe,
		}
		table.insert(nascer, p)
		table.insert(pecas, p)
	end

	-- Plataformas sem encostar umas nas outras nem nos pontos de nascer.
	local plataformas: { Peca } = {}
	local tentativas = 0
	while #plataformas < c.plataformas and tentativas < c.plataformas * 50 do
		tentativas += 1
		local p: Peca = {
			nome = "Plataforma" .. (#plataformas + 1),
			tipo = "plataforma",
			tamanho = { r(10, 20), 2, r(10, 20) },
			posicao = { r(-(metade - 20), metade - 20), r(4, c.alturaMaxima), r(-(metade - 20), metade - 20) },
			cor = { r(150, 230), r(120, 200), r(60, 140) },
			material = "Wood",
		}
		local livre = true
		for _, o in plataformas do
			if sobrepoe(p, o, 4) then
				livre = false
				break
			end
		end
		for _, o in nascer do
			if livre and sobrepoe(p, o, 12) then
				livre = false
			end
		end
		if livre then
			table.insert(plataformas, p)
			table.insert(pecas, p)
		end
	end

	-- Moedas: metade em cima das plataformas, o resto no chão.
	for i = 1, c.moedas do
		local pos: { number }
		if #plataformas > 0 and i % 2 == 0 then
			local p = plataformas[r(1, #plataformas)]
			pos = { p.posicao[1], p.posicao[2] + p.tamanho[2] / 2 + 3, p.posicao[3] }
		else
			pos = { r(-(metade - 10), metade - 10), 3, r(-(metade - 10), metade - 10) }
		end
		table.insert(pecas, { nome = "Moeda" .. i, tipo = "moeda", tamanho = { 2, 2, 2 }, posicao = pos, cor = { 255, 200, 0 }, material = "Neon" })
	end
	return pecas
end

-- Confere o mapa; devolve a lista de problemas (vazia = ok).
function Mapa.validar(pecas: { Peca }, config: Config?): { string }
	local c: Config = config or Mapa.Config
	local problemas = {}
	local nomes: { [string]: boolean } = {}
	local conta: { [string]: number } = {}
	for _, p in pecas do
		if nomes[p.nome] then
			table.insert(problemas, "nome repetido: " .. p.nome)
		end
		nomes[p.nome] = true
		conta[p.tipo] = (conta[p.tipo] or 0) + 1
		if math.abs(p.posicao[1]) > c.tamanhoChao / 2 + 1 or math.abs(p.posicao[3]) > c.tamanhoChao / 2 + 1 then
			table.insert(problemas, p.nome .. " está fora do mapa")
		end
		if p.tipo == "moeda" and p.posicao[2] > c.alturaMaxima + 6 then
			table.insert(problemas, p.nome .. " está alta demais para pegar")
		end
	end
	if (conta.nascer or 0) ~= #c.equipes then
		table.insert(problemas, "precisa de um ponto de nascer por equipe")
	end
	if (conta.moeda or 0) ~= c.moedas then
		table.insert(problemas, "número de moedas diferente da Config")
	end
	if (conta.plataforma or 0) < c.plataformas then
		table.insert(problemas, "só coube " .. (conta.plataforma or 0) .. " de " .. c.plataformas .. " plataformas; aumente tamanhoChao")
	end
	return problemas
end

return Mapa

--!strict
-- Regras do multiplayer: equipes, moedas, placar e fim da rodada.
-- Só o servidor chama estas funções (o cliente nunca decide pontos). Testadas em testes/rodar.luau.
local Regras = {}

Regras.META = 10 -- pontos para a equipe vencer a rodada
Regras.PONTOS_MOEDA = 1

export type Partida = {
	equipes: { string },
	jogadores: { [number]: { nome: string, equipe: string, pontos: number } },
	pontos: { [string]: number },
	pegas: { [string]: boolean },
	vencedor: string?,
}

function Regras.novaPartida(equipes: { string }): Partida
	assert(#equipes >= 1, "precisa de pelo menos uma equipe")
	local pontos = {}
	for _, e in equipes do
		pontos[e] = 0
	end
	return { equipes = equipes, jogadores = {}, pontos = pontos, pegas = {}, vencedor = nil }
end

local function tamanho(p: Partida, equipe: string): number
	local n = 0
	for _, j in p.jogadores do
		if j.equipe == equipe then
			n += 1
		end
	end
	return n
end

-- Coloca o jogador na equipe com menos gente (empate: a primeira da lista).
function Regras.entrar(p: Partida, id: number, nome: string): string
	local atual = p.jogadores[id]
	if atual then
		return atual.equipe
	end
	local melhor = p.equipes[1]
	for _, e in p.equipes do
		if tamanho(p, e) < tamanho(p, melhor) then
			melhor = e
		end
	end
	p.jogadores[id] = { nome = nome, equipe = melhor, pontos = 0 }
	return melhor
end

function Regras.sair(p: Partida, id: number)
	p.jogadores[id] = nil
end

-- Devolve (true, nil) se contou o ponto, ou (false, motivo).
function Regras.coletar(p: Partida, id: number, moeda: string): (boolean, string?)
	local j = p.jogadores[id]
	if not j then
		return false, "jogador fora da partida"
	end
	if p.vencedor then
		return false, "a rodada já terminou"
	end
	if p.pegas[moeda] then
		return false, "moeda já pega"
	end
	p.pegas[moeda] = true
	j.pontos += Regras.PONTOS_MOEDA
	p.pontos[j.equipe] += Regras.PONTOS_MOEDA
	if p.pontos[j.equipe] >= Regras.META then
		p.vencedor = j.equipe
	end
	return true, nil
end

-- Placar em ordem: mais pontos primeiro.
function Regras.placar(p: Partida): { { equipe: string, pontos: number } }
	local l: { { equipe: string, pontos: number } } = {}
	for _, e in p.equipes do
		table.insert(l, { equipe = e, pontos = p.pontos[e] })
	end
	table.sort(l, function(a: { equipe: string, pontos: number }, b: { equipe: string, pontos: number }): boolean
		return a.pontos > b.pontos
	end)
	return l
end

function Regras.textoPlacar(p: Partida): string
	local partes = {}
	for _, x in Regras.placar(p) do
		table.insert(partes, x.equipe .. ": " .. x.pontos)
	end
	local t = table.concat(partes, "   ")
	if p.vencedor then
		t ..= "   |   " .. p.vencedor .. " venceu!"
	end
	return t
end

-- Nova rodada com os mesmos jogadores e equipes.
function Regras.recomecar(p: Partida)
	for e in p.pontos do
		p.pontos[e] = 0
	end
	for _, j in p.jogadores do
		j.pontos = 0
	end
	p.pegas = {}
	p.vencedor = nil
end

return Regras

-- Servidor: monta o mapa, cuida das equipes e das moedas. Só o servidor decide pontos (anti-trapaça).
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Teams = game:GetService("Teams")

local Compartilhado = ReplicatedStorage:WaitForChild("Compartilhado")
local Mapa = require(Compartilhado:WaitForChild("Mapa"))
local Regras = require(Compartilhado:WaitForChild("Regras"))

local config = Mapa.Config
local pecas = Mapa.gerar(config)
local problemas = Mapa.validar(pecas, config)
for _, x in problemas do
	warn("[Mapa] " .. x)
end

-- Equipes do Roblox (cor e ponto de nascer)
for _, nome in config.equipes do
	local t = Instance.new("Team")
	t.Name = nome
	local c = Mapa.CoresEquipe[nome] or { 200, 200, 200 }
	t.TeamColor = BrickColor.new(Color3.fromRGB(c[1], c[2], c[3]))
	t.AutoAssignable = false
	t.Parent = Teams
end

local placar = Instance.new("RemoteEvent")
placar.Name = "Placar"
placar.Parent = ReplicatedStorage

local pasta = Instance.new("Folder")
pasta.Name = "Mapa"
pasta.Parent = workspace

local partida = Regras.novaPartida(config.equipes)
local moedas = {}

local function avisar()
	placar:FireAllClients(Regras.textoPlacar(partida))
end

local function criar(p)
	local parte
	if p.tipo == "nascer" then
		parte = Instance.new("SpawnLocation")
		parte.TeamColor = Teams[p.equipe].TeamColor
		parte.AllowTeamChangeOnTouch = false
		parte.Neutral = false
	else
		parte = Instance.new("Part")
	end
	parte.Name = p.nome
	parte.Size = Vector3.new(p.tamanho[1], p.tamanho[2], p.tamanho[3])
	parte.Position = Vector3.new(p.posicao[1], p.posicao[2], p.posicao[3])
	parte.Color = Color3.fromRGB(p.cor[1], p.cor[2], p.cor[3])
	parte.Material = Enum.Material[p.material]
	parte.Anchored = true
	if p.tipo == "moeda" then
		parte.Shape = Enum.PartType.Ball
		parte.CanCollide = false
		moedas[p.nome] = parte
		parte.Touched:Connect(function(outro)
			local jogador = Players:GetPlayerFromCharacter(outro.Parent)
			if not jogador or parte.Transparency > 0 then
				return
			end
			local ok = Regras.coletar(partida, jogador.UserId, p.nome)
			if ok then
				parte.Transparency = 1
				local ls = jogador:FindFirstChild("leaderstats")
				if ls then
					ls.Moedas.Value += Regras.PONTOS_MOEDA
				end
				avisar()
				if partida.vencedor then
					task.delay(5, function()
						Regras.recomecar(partida)
						for _, m in moedas do
							m.Transparency = 0
						end
						for _, j in Players:GetPlayers() do
							local l = j:FindFirstChild("leaderstats")
							if l then
								l.Moedas.Value = 0
							end
							j:LoadCharacter()
						end
						avisar()
					end)
				end
			end
		end)
	end
	parte.Parent = pasta
end

for _, p in pecas do
	criar(p)
end

Players.PlayerAdded:Connect(function(jogador)
	local equipe = Regras.entrar(partida, jogador.UserId, jogador.Name)
	jogador.Team = Teams[equipe]
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	local v = Instance.new("IntValue")
	v.Name = "Moedas"
	v.Parent = ls
	ls.Parent = jogador
	jogador:LoadCharacter()
	avisar()
end)

Players.PlayerRemoving:Connect(function(jogador)
	Regras.sair(partida, jogador.UserId)
	avisar()
end)

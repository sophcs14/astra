-- Cliente: só mostra o placar que o servidor manda. Não decide nada.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local tela = Instance.new("ScreenGui")
tela.Name = "Placar"
tela.ResetOnSpawn = false
local texto = Instance.new("TextLabel")
texto.Size = UDim2.new(0.6, 0, 0, 40)
texto.Position = UDim2.new(0.2, 0, 0, 10)
texto.BackgroundTransparency = 0.4
texto.BackgroundColor3 = Color3.fromRGB(20, 16, 38)
texto.TextColor3 = Color3.fromRGB(255, 255, 255)
texto.TextScaled = true
texto.Font = Enum.Font.GothamBold
texto.Text = "Pegue as moedas para a sua equipe!"
texto.Parent = tela
tela.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

ReplicatedStorage:WaitForChild("Placar").OnClientEvent:Connect(function(t)
	texto.Text = t
end)

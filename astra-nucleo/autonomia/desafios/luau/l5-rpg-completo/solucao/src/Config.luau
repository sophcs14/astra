-- Dados do jogo (NAO mude: os testes dependem destes valores).
local Config = {}

Config.itens = {
    pocao = { pilha = 5, preco = 20 },
    espada = { pilha = 1, preco = 100 },
    couro = { pilha = 20, preco = 4 },
    gema = { pilha = 10, preco = 50 },
}

Config.inimigos = {
    goblin = { hp = 30, atk = 6, def = 1, ouro = 5, loot = { { item = "couro", chance = 50 }, { item = "pocao", chance = 20 } } },
    orc = { hp = 80, atk = 12, def = 4, ouro = 20, loot = { { item = "gema", chance = 30 }, { item = "espada", chance = 10 } } },
}

Config.jogador = { hp = 100, atk = 10, def = 2, slots = 6 }

return Config

local Config = require("./Config")

local Loja = {}

-- jogador = { ouro = n, inv = Inventario }. Tudo ou nada: se falhar, nada muda.
function Loja.comprar(jogador, id, qtd)
    local item = Config.itens[id]
    if item == nil then return "inexistente" end
    if jogador.ouro < item.preco * qtd then return "ouro" end
    if jogador.inv:cabe(id) < qtd then return "espaco" end
    jogador.ouro = jogador.ouro - item.preco * qtd
    jogador.inv:adicionar(id, qtd)
    return "ok"
end

-- vende por metade do preco (arredondado para baixo no total)
function Loja.vender(jogador, id, qtd)
    local item = Config.itens[id]
    if item == nil then return "inexistente" end
    if not jogador.inv:remover(id, qtd) then return "faltam" end
    jogador.ouro = jogador.ouro + math.floor(item.preco * qtd / 2)
    return "ok"
end

return Loja

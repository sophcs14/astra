local Aldeao = {}
Aldeao.__index = Aldeao

function Aldeao.new(inventario)
    return setmetatable({ inv = inventario }, Aldeao)
end

-- TODO: estado, falar e escolher (veja o objetivo da tarefa)

return Aldeao

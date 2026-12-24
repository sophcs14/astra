local Combate = {}

-- TODO: dano(atacante, defensor, rng) -> dano, critico  e  aplicar(alvo, dano) -> morreu
function Combate.dano(atacante, defensor, rng)
    return atacante.atk - defensor.def, false
end

return Combate

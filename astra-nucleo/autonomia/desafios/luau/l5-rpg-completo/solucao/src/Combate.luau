local Combate = {}

-- Dano = max(1, atk - def). Sempre gasta UM sorteio do rng: 20% de chance de critico (dano dobrado).
function Combate.dano(atacante, defensor, rng)
    local base = math.max(1, atacante.atk - defensor.def)
    local critico = rng:entre(100) <= 20
    if critico then base = base * 2 end
    return base, critico
end

-- Tira vida do alvo (nunca abaixo de 0). Devolve true se morreu.
function Combate.aplicar(alvo, dano)
    alvo.hp = math.max(0, alvo.hp - dano)
    return alvo.hp == 0
end

return Combate

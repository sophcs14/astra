extends RefCounted

const RESTITUICAO: float = 0.5

var altura_chao: float = 0.0

# se o projetil atravessou o chao, poe em cima do chao e quica perdendo energia; devolve true se quicou
func colidir(p) -> bool:
	if p.y >= altura_chao:
		return false
	p.y = altura_chao
	p.vy = -p.vy * RESTITUICAO
	return true

# simula ate o primeiro contato com o chao e devolve o tempo de voo em segundos
func tempo_de_voo(p, dt: float) -> float:
	var t: float = 0.0
	while t < 60.0:
		p.passo(dt)
		t += dt
		if colidir(p):
			return t
	return t

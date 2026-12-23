extends RefCounted

const Fisica = preload("res://src/fisica.gd")

var x: float = 0.0
var y: float = 0.0
var vx: float = 0.0
var vy: float = 0.0

func iniciar(px: float, py: float, velocidade: float, angulo_graus: float) -> void:
	x = px
	y = py
	var a: float = deg_to_rad(angulo_graus)
	vx = velocidade * cos(a)
	vy = velocidade * sin(a)

# avanca dt segundos: primeiro a velocidade, depois a posicao
func passo(dt: float) -> void:
	vy += Fisica.GRAVIDADE * dt
	x += vx * dt
	y += vy * dt
